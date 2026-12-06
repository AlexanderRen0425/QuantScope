"""Factor analysis engine (IC mean, RankIC, ICIR, 5-quantile group returns, long-short spread)."""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from typing import Any, Dict, List, Tuple

import numpy as np
import pandas as pd

from ..cache import cache
from ..universe import A_SHARES
from .market_data import fetch_kline

FACTOR_DEFINITIONS: List[Dict[str, Any]] = [
    {
        "id": "mom_20",
        "name": "20 日动量因子（MOM20）",
        "formula": "Close(t) / Close(t-20) - 1",
        "direction": "正向（高动量做多）",
        "description": "衡量标的过去 20 个交易日的累计收益强弱，检验 A 股龙头池中的趋势延续效应。",
    },
    {
        "id": "rev_5",
        "name": "5 日短期反转因子（REV5）",
        "formula": "-(Close(t) / Close(t-5) - 1)",
        "direction": "反向（短期超跌做多）",
        "description": "衡量过去 5 个交易日跌幅越深未来反弹越强的短期均值回归特征，在 A 股中常有显著正 RankIC。",
    },
    {
        "id": "low_vol_20",
        "name": "20 日低波动因子（LOWVOL20）",
        "formula": "-Std(DailyReturn, 20)",
        "direction": "低波优先",
        "description": "低波动率异象因子：波动率较低的稳健标的往往具备更高的风险调整收益。",
    },
    {
        "id": "ma_bias_20",
        "name": "20 日均线乖离率（BIAS20）",
        "formula": "(Close - MA20) / MA20",
        "direction": "正向/偏离度",
        "description": "反映当前价格相对 20 日均线的偏离程度，用于区分强势趋势股与均值回归机会。",
    },
    {
        "id": "rsi_14",
        "name": "RSI14 强弱因子",
        "formula": "RSI(Close, 14)",
        "direction": "动量强弱",
        "description": "利用 14 日相对强弱指数在横截面上对成分股排序，检验超买超卖的跨股票预测能力。",
    },
    {
        "id": "vol_ratio",
        "name": "量能活跃度因子（VR5/20）",
        "formula": "Mean(Vol, 5) / Mean(Vol, 20)",
        "direction": "放量强度",
        "description": "对比近 5 日均量与近 20 日均量，捕捉资金放量介入带来的短期超额收益特征。",
    },
]

FACTOR_MAP = {f["id"]: f for f in FACTOR_DEFINITIONS}
# 24 liquid CSI300 representative stocks for fast cross-sectional factor evaluation
FACTOR_BASKET = [s["symbol"] for s in A_SHARES[:24]]


def _load_basket_panel(days: int = 240) -> Tuple[pd.DataFrame, pd.DataFrame, str]:
    cache_key = f"factor:panel:{days}"
    cached = cache.get(cache_key)
    if cached:
        return cached.value

    def _fetch_one(sym: str):
        bars, src = fetch_kline(sym, period="day", limit=days)
        return sym, bars, src

    close_dict = {}
    vol_dict = {}
    live_count = 0
    with ThreadPoolExecutor(max_workers=8) as pool:
        for sym, bars, src in pool.map(_fetch_one, FACTOR_BASKET):
            if bars and len(bars) > 40:
                df = pd.DataFrame(bars).drop_duplicates("date").set_index("date")
                close_dict[sym] = df["close"].astype(float)
                vol_dict[sym] = df["volume"].astype(float)
                if src != "fallback":
                    live_count += 1

    close_df = pd.DataFrame(close_dict).sort_index().ffill().dropna(how="all")
    vol_df = pd.DataFrame(vol_dict).reindex(close_df.index).ffill().fillna(0.0)
    source = "tencent" if live_count >= len(FACTOR_BASKET) // 2 else "mixed_fallback"
    result = (close_df, vol_df, source)
    cache.set(cache_key, result, ttl=1800, source=source)
    return result


def analyze_factor(factor_id: str, forward_days: int = 5, lookback_days: int = 220) -> Dict[str, Any]:
    if factor_id not in FACTOR_MAP:
        raise ValueError(f"Unknown factor: {factor_id}")

    forward_days = max(1, min(20, int(forward_days)))
    cache_key = f"factor:res:{factor_id}:{forward_days}:{lookback_days}"
    cached = cache.get(cache_key)
    if cached:
        return cached.value

    close_df, vol_df, source = _load_basket_panel(max(lookback_days, 240))
    ret_1d = close_df.pct_change()

    if factor_id == "mom_20":
        fac = close_df / close_df.shift(20) - 1.0
    elif factor_id == "rev_5":
        fac = -(close_df / close_df.shift(5) - 1.0)
    elif factor_id == "low_vol_20":
        fac = -ret_1d.rolling(20).std()
    elif factor_id == "ma_bias_20":
        ma20 = close_df.rolling(20).mean()
        fac = (close_df - ma20) / ma20
    elif factor_id == "rsi_14":
        delta = close_df.diff()
        gain = delta.clip(lower=0).ewm(alpha=1 / 14, adjust=False).mean()
        loss = (-delta).clip(lower=0).ewm(alpha=1 / 14, adjust=False).mean()
        fac = 100.0 - 100.0 / (1.0 + gain / loss.replace(0, np.nan))
    elif factor_id == "vol_ratio":
        fac = vol_df.rolling(5).mean() / vol_df.rolling(20).mean().replace(0, np.nan)
    else:
        fac = close_df / close_df.shift(20) - 1.0

    fwd_ret = close_df.shift(-forward_days) / close_df - 1.0

    # Cross-sectional IC & RankIC per rebalance step
    valid_dates = fac.index[25 : -forward_days]
    ic_series = []
    # Rebalance non-overlapping or every `forward_days` for clean quantile equity curves
    q_nav = {f"Q{k}": 1.0 for k in range(1, 6)}
    ls_nav = 1.0
    quantile_curves = []

    step_dates = list(valid_dates[::forward_days])
    for dt in valid_dates:
        f_row = fac.loc[dt].dropna()
        r_row = fwd_ret.loc[dt].reindex(f_row.index).dropna()
        common = f_row.index.intersection(r_row.index)
        if len(common) < 10:
            continue
        x = f_row.loc[common]
        y = r_row.loc[common]
        ic = float(x.corr(y))
        rank_ic = float(x.rank().corr(y.rank()))
        if np.isfinite(ic) and np.isfinite(rank_ic):
            ic_series.append({"date": str(dt), "ic": round(ic, 4), "rank_ic": round(rank_ic, 4)})

    for dt in step_dates:
        f_row = fac.loc[dt].dropna()
        r_row = fwd_ret.loc[dt].reindex(f_row.index).dropna()
        common = f_row.index.intersection(r_row.index)
        if len(common) < 10:
            continue
        ordered = f_row.loc[common].sort_values().index.tolist()
        chunks = np.array_split(ordered, 5)
        group_rets = []
        for idx_g, chunk in enumerate(chunks, start=1):
            g_ret = float(r_row.loc[list(chunk)].mean())
            if not np.isfinite(g_ret):
                g_ret = 0.0
            q_nav[f"Q{idx_g}"] *= 1.0 + g_ret
            group_rets.append(g_ret)
        ls_ret = (group_rets[4] - group_rets[0]) * 0.5
        ls_nav *= 1.0 + ls_ret
        quantile_curves.append({
            "date": str(dt),
            "Q1": round((q_nav["Q1"] - 1.0) * 100.0, 2),
            "Q2": round((q_nav["Q2"] - 1.0) * 100.0, 2),
            "Q3": round((q_nav["Q3"] - 1.0) * 100.0, 2),
            "Q4": round((q_nav["Q4"] - 1.0) * 100.0, 2),
            "Q5": round((q_nav["Q5"] - 1.0) * 100.0, 2),
            "LS": round((ls_nav - 1.0) * 100.0, 2),
        })

    ic_vals = np.array([p["ic"] for p in ic_series], dtype=float)
    ric_vals = np.array([p["rank_ic"] for p in ic_series], dtype=float)
    ic_mean = round(float(np.mean(ic_vals)), 4) if len(ic_vals) else 0.0
    rank_ic_mean = round(float(np.mean(ric_vals)), 4) if len(ric_vals) else 0.0
    ic_std = float(np.std(ic_vals)) if len(ic_vals) > 1 else 0.0
    icir = round(float(ic_mean / ic_std), 3) if ic_std > 1e-6 else 0.0
    ic_pos_pct = round(float(np.mean(ic_vals > 0) * 100.0), 1) if len(ic_vals) else 0.0

    # Latest cross-sectional factor ranking of stocks
    latest_dt = fac.dropna(how="all").index[-1]
    latest_fac = fac.loc[latest_dt].dropna().sort_values(ascending=False)
    from ..universe import SYMBOL_MAP
    top_stocks = [
        {"symbol": s, "name": SYMBOL_MAP.get(s, {}).get("name", s), "value": round(float(v), 4)}
        for s, v in latest_fac.head(6).items()
    ]
    bottom_stocks = [
        {"symbol": s, "name": SYMBOL_MAP.get(s, {}).get("name", s), "value": round(float(v), 4)}
        for s, v in latest_fac.tail(6).items()
    ]

    final_q = quantile_curves[-1] if quantile_curves else {"Q1": 0, "Q2": 0, "Q3": 0, "Q4": 0, "Q5": 0, "LS": 0}
    group_bar = [
        {"group": f"Q{k}（{'最低' if k == 1 else ('最高' if k == 5 else '中位')}）", "return_pct": final_q[f"Q{k}"]}
        for k in range(1, 6)
    ]

    strength_label = "显著有效" if abs(rank_ic_mean) >= 0.04 else ("温和有效" if abs(rank_ic_mean) >= 0.02 else "样本期偏弱")
    takeaway = (
        f"样本池（{len(close_df.columns)} 只沪深 300 代表股，调仓周期 {forward_days} 日）："
        f"IC 均值 {ic_mean:+.4f}，RankIC 均值 {rank_ic_mean:+.4f}（{strength_label}），ICIR {icir:+.2f}；"
        f"Q5 最高分组累计收益 {final_q['Q5']:+.2f}% vs Q1 最低分组 {final_q['Q1']:+.2f}%，多空组合净值变动 {final_q['LS']:+.2f}%。"
    )

    payload = {
        "factor": FACTOR_MAP[factor_id],
        "forward_days": forward_days,
        "sample_size": len(close_df.columns),
        "metrics": {
            "ic_mean": ic_mean,
            "rank_ic_mean": rank_ic_mean,
            "icir": icir,
            "ic_positive_pct": ic_pos_pct,
            "q5_return_pct": final_q["Q5"],
            "q1_return_pct": final_q["Q1"],
            "long_short_pct": final_q["LS"],
        },
        "ic_series": ic_series[-90:],
        "quantile_curves": quantile_curves,
        "group_bar": group_bar,
        "top_stocks": top_stocks,
        "bottom_stocks": bottom_stocks,
        "takeaway": takeaway,
        "source": source,
        "updated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
    }
    cache.set(cache_key, payload, ttl=900, source=source)
    return payload
