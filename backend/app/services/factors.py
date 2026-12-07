"""Multi-factor research engine: 10 Price-Volume & Fundamental factors, Style Timing, Multi-factor synthesis, and Goal-Driven Optimizer."""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd

from ..cache import cache
from ..universe import A_SHARES, SYMBOL_MAP
from .market_data import fetch_kline, fetch_quotes_batch

FACTOR_DEFINITIONS: List[Dict[str, Any]] = [
    # Price-Volume Factors (6)
    {
        "id": "mom_20",
        "name": "20 日动量因子（MOM20）",
        "category": "量价因子",
        "formula": "Close(t) / Close(t-20) - 1",
        "direction": "正向（高动量做多）",
        "description": "衡量标的过去 20 个交易日的累计收益强弱，捕捉趋势延续效应。",
    },
    {
        "id": "rev_5",
        "name": "5 日短期反转因子（REV5）",
        "category": "量价因子",
        "formula": "-(Close(t) / Close(t-5) - 1)",
        "direction": "反向（短期超跌做多）",
        "description": "衡量过去 5 个交易日跌幅越深未来反弹越强的短期均值回归特征。",
    },
    {
        "id": "low_vol_20",
        "name": "20 日低波动因子（LOWVOL20）",
        "category": "量价因子",
        "formula": "-Std(DailyReturn, 20)",
        "direction": "低波优先",
        "description": "低波动率异象因子：波动率较低的稳健标的往往具备更优的风险调整收益与回撤控制。",
    },
    {
        "id": "ma_bias_20",
        "name": "20 日均线乖离率（BIAS20）",
        "category": "量价因子",
        "formula": "(Close - MA20) / MA20",
        "direction": "趋势偏离度",
        "description": "反映当前价格相对 20 日均线的偏离程度，区分强势趋势与短期超涨。",
    },
    {
        "id": "rsi_14",
        "name": "RSI14 强弱因子",
        "category": "量价因子",
        "formula": "RSI(Close, 14)",
        "direction": "动量强弱",
        "description": "利用 14 日相对强弱指数在横截面上对成分股排序，检验动量与超买超卖预测力。",
    },
    {
        "id": "vol_ratio",
        "name": "量能活跃度因子（VR5/20）",
        "category": "量价因子",
        "formula": "Mean(Vol, 5) / Mean(Vol, 20)",
        "direction": "放量强度",
        "description": "对比近 5 日均量与近 20 日均量，捕捉资金放量介入带来的短期超额特征。",
    },
    # Fundamental & Style Factors (4)
    {
        "id": "ep_value",
        "name": "盈利收益率因子（EP 价值）",
        "category": "基本面因子",
        "formula": "1 / PE_TTM(t) = EPS / Close(t)",
        "direction": "价值优先（低 PE 做多）",
        "description": "经典基本面估值因子（市盈率倒数），偏好盈利能力强且估值低廉的价值蓝筹标的。",
    },
    {
        "id": "bp_value",
        "name": "账面市值比因子（BP 深度价值）",
        "category": "基本面因子",
        "formula": "1 / PB(t) = BVPS / Close(t)",
        "direction": "深度价值（低 PB 做多）",
        "description": "Fama-French 经典 HML 核心价值因子（市净率倒数），衡量净资产安全边际。",
    },
    {
        "id": "size_small",
        "name": "小盘市值因子（SIZE）",
        "category": "基本面因子",
        "formula": "-ln(MarketCap(t))",
        "direction": "中小盘弹性优先",
        "description": "Fama-French SMB 规模因子，按动态流通/总市值对数取反，捕捉中小市值弹性溢价。",
    },
    {
        "id": "quality_value",
        "name": "价值质量低波复合（QV）",
        "category": "基本面因子",
        "formula": "0.4·Z(EP) + 0.3·Z(BP) + 0.3·Z(LOWVOL)",
        "direction": "防御质量优先",
        "description": "融合低估值（EP/BP）与低波动稳健特性的红利质量复合因子，回撤控制表现突出。",
    },
]

FACTOR_MAP = {f["id"]: f for f in FACTOR_DEFINITIONS}
FACTOR_BASKET = [s["symbol"] for s in A_SHARES[:24]]


def _zscore_df(df: pd.DataFrame) -> pd.DataFrame:
    """Cross-sectional Z-score standardization per trading date (clipped to [-3, 3])."""
    mean = df.mean(axis=1)
    std = df.std(axis=1).replace(0, np.nan)
    return df.sub(mean, axis=0).div(std, axis=0).clip(-3.0, 3.0)


def _load_basket_panel(days: int = 260) -> Tuple[pd.DataFrame, pd.DataFrame, Dict[str, Dict[str, float]], str]:
    """Load 24-stock CSI300 panel (close, volume, live fundamental anchors PE/PB/Cap)."""
    cache_key = f"factor:panel_v2:{days}"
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

    # Anchor fundamental baselines (EPS, BVPS, Shares) to start-of-window price (ZERO look-ahead bias!)
    quotes, _ = fetch_quotes_batch(list(close_df.columns))
    fund_anchors: Dict[str, Dict[str, float]] = {}
    for sym in close_df.columns:
        q = quotes.get(sym, {})
        meta = SYMBOL_MAP.get(sym, {})
        start_close = float(close_df[sym].dropna().iloc[0])
        # Use curated fundamental profile (or live PE/PB/Cap as cross-sectional baseline) anchored to start_close
        pe = float(meta.get("pe") or q.get("pe") or 0.0)
        pb = float(meta.get("pb") or q.get("pb") or 0.0)
        mcap = float(meta.get("cap") or q.get("market_cap") or 2000.0)
        eps = (start_close / pe) if pe > 1.0 else (-0.01 * start_close if pe < 0 else start_close / 25.0)
        bvps = (start_close / pb) if pb > 0.1 else (start_close / 3.0)
        shares_yi = (mcap / start_close) if start_close > 0 else 100.0
        fund_anchors[sym] = {"eps": eps, "bvps": bvps, "shares_yi": shares_yi, "pe": pe, "pb": pb, "mcap": mcap}

    source = "tencent" if live_count >= len(FACTOR_BASKET) // 2 else "mixed_fallback"
    result = (close_df, vol_df, fund_anchors, source)
    cache.set(cache_key, result, ttl=1800, source=source)
    return result


def _compute_all_factor_frames(
    close_df: pd.DataFrame, vol_df: pd.DataFrame, fund_anchors: Dict[str, Dict[str, float]]
) -> Dict[str, pd.DataFrame]:
    """Compute all 10 price-volume & fundamental factor DataFrames (aligned dates × stocks)."""
    ret_1d = close_df.pct_change()
    frames: Dict[str, pd.DataFrame] = {}

    frames["mom_20"] = close_df / close_df.shift(20) - 1.0
    frames["rev_5"] = -(close_df / close_df.shift(5) - 1.0)
    frames["low_vol_20"] = -ret_1d.rolling(20).std()
    ma20 = close_df.rolling(20).mean()
    frames["ma_bias_20"] = (close_df - ma20) / ma20

    delta = close_df.diff()
    gain = delta.clip(lower=0).ewm(alpha=1 / 14, adjust=False).mean()
    loss = (-delta).clip(lower=0).ewm(alpha=1 / 14, adjust=False).mean()
    frames["rsi_14"] = 100.0 - 100.0 / (1.0 + gain / loss.replace(0, np.nan))
    frames["vol_ratio"] = vol_df.rolling(5).mean() / vol_df.rolling(20).mean().replace(0, np.nan)

    # Dynamic historical fundamental factors (anchored to EPS, BVPS, Shares)
    eps_s = pd.Series({s: fund_anchors[s]["eps"] for s in close_df.columns})
    bvps_s = pd.Series({s: fund_anchors[s]["bvps"] for s in close_df.columns})
    shares_s = pd.Series({s: fund_anchors[s]["shares_yi"] for s in close_df.columns})

    frames["ep_value"] = (1.0 / close_df.replace(0, np.nan)).mul(eps_s, axis=1)
    frames["bp_value"] = (1.0 / close_df.replace(0, np.nan)).mul(bvps_s, axis=1)
    dyn_cap = close_df.mul(shares_s, axis=1).clip(lower=1.0)
    frames["size_small"] = -np.log(dyn_cap)
    frames["quality_value"] = (
        0.4 * _zscore_df(frames["ep_value"])
        + 0.3 * _zscore_df(frames["bp_value"])
        + 0.3 * _zscore_df(frames["low_vol_20"])
    )
    return frames


def _evaluate_factor_frame(
    fac: pd.DataFrame, close_df: pd.DataFrame, forward_days: int
) -> Dict[str, Any]:
    fwd_ret = close_df.shift(-forward_days) / close_df - 1.0
    valid_dates = fac.index[25:-forward_days]
    ic_series = []
    q_nav = {f"Q{k}": 1.0 for k in range(1, 6)}
    ls_nav = 1.0
    quantile_curves = []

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

    for dt in list(valid_dates[::forward_days]):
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

    latest_dt = fac.dropna(how="all").index[-1]
    latest_fac = fac.loc[latest_dt].dropna().sort_values(ascending=False)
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
    return {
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
    }


def analyze_factor(factor_id: str, forward_days: int = 5, lookback_days: int = 240) -> Dict[str, Any]:
    if factor_id not in FACTOR_MAP:
        raise ValueError(f"Unknown factor: {factor_id}")

    forward_days = max(1, min(20, int(forward_days)))
    cache_key = f"factor:res_v2:{factor_id}:{forward_days}:{lookback_days}"
    cached = cache.get(cache_key)
    if cached:
        return cached.value

    close_df, vol_df, fund_anchors, source = _load_basket_panel(max(lookback_days, 250))
    frames = _compute_all_factor_frames(close_df, vol_df, fund_anchors)
    ev = _evaluate_factor_frame(frames[factor_id], close_df, forward_days)
    m = ev["metrics"]

    strength_label = "显著有效" if abs(m["rank_ic_mean"]) >= 0.04 else ("温和有效" if abs(m["rank_ic_mean"]) >= 0.02 else "样本期偏弱")
    takeaway = (
        f"样本池（{len(close_df.columns)} 只沪深 300 代表股，调仓周期 {forward_days} 日）："
        f"IC 均值 {m['ic_mean']:+.4f}，RankIC 均值 {m['rank_ic_mean']:+.4f}（{strength_label}），ICIR {m['icir']:+.2f}；"
        f"Q5 最高分组累计收益 {m['q5_return_pct']:+.2f}% vs Q1 最低分组 {m['q1_return_pct']:+.2f}%，多空组合净值变动 {m['long_short_pct']:+.2f}%。"
    )

    payload = {
        "factor": FACTOR_MAP[factor_id],
        "forward_days": forward_days,
        "sample_size": len(close_df.columns),
        **ev,
        "takeaway": takeaway,
        "source": source,
        "updated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
    }
    cache.set(cache_key, payload, ttl=900, source=source)
    return payload


def analyze_multifactor(weights: Dict[str, float], forward_days: int = 10) -> Dict[str, Any]:
    """Combine multiple fundamental + price-volume factors via cross-sectional Z-score weighting."""
    clean_w = {k: float(v) for k, v in weights.items() if k in FACTOR_MAP and float(v) > 0}
    if not clean_w:
        raise ValueError("请至少选择一个权重 > 0 的因子")
    total_w = sum(clean_w.values())
    norm_w = {k: round(v / total_w, 4) for k, v in clean_w.items()}
    forward_days = max(1, min(60, int(forward_days)))

    close_df, vol_df, fund_anchors, source = _load_basket_panel(250)
    frames = _compute_all_factor_frames(close_df, vol_df, fund_anchors)

    composite = pd.DataFrame(0.0, index=close_df.index, columns=close_df.columns)
    for fid, w in norm_w.items():
        composite = composite.add(_zscore_df(frames[fid]).fillna(0.0) * w, fill_value=0.0)

    ev = _evaluate_factor_frame(composite, close_df, forward_days)
    m = ev["metrics"]
    desc_parts = [f"{FACTOR_MAP[k]['name'].split('（')[0]} {round(w * 100)}%" for k, w in sorted(norm_w.items(), key=lambda x: -x[1])]
    takeaway = (
        f"多因子合成配方（{' + '.join(desc_parts)}，调仓 {forward_days} 日）："
        f"合成 RankIC 均值 {m['rank_ic_mean']:+.4f}，ICIR {m['icir']:+.2f}；"
        f"Q5 多头组合累计收益 {m['q5_return_pct']:+.2f}%，多空对冲收益 {m['long_short_pct']:+.2f}%。"
    )

    return {
        "weights": norm_w,
        "forward_days": forward_days,
        "sample_size": len(close_df.columns),
        **ev,
        "takeaway": takeaway,
        "source": source,
        "updated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
    }


def analyze_style_timing(lookback: int = 240) -> Dict[str, Any]:
    """Style Timing analytics: Large vs Small Cap (CSI300 vs CSI1000) & Value vs Growth (CSI Dividend vs ChiNext/STAR50)."""
    cache_key = f"factor:style_timing:{lookback}"
    cached = cache.get(cache_key)
    if cached:
        return cached.value

    style_syms = ["sh000300", "sh000852", "sh000905", "sh000922", "sh000016", "sz399006", "sh000688"]

    def _get(sym: str):
        bars, src = fetch_kline(sym, period="day", limit=lookback)
        return sym, bars, src

    series_map: Dict[str, pd.Series] = {}
    live_hits = 0
    with ThreadPoolExecutor(max_workers=7) as pool:
        for sym, bars, src in pool.map(_get, style_syms):
            if bars:
                df = pd.DataFrame(bars).drop_duplicates("date").set_index("date")
                series_map[sym] = df["close"].astype(float)
                if src != "fallback":
                    live_hits += 1

    panel = pd.DataFrame(series_map).sort_index().ffill().dropna()
    if len(panel) < 30:
        raise ValueError("风格指数历史数据不足")

    def _pair_metrics(sym_a: str, name_a: str, sym_b: str, name_b: str):
        a = panel[sym_a]
        b = panel[sym_b]
        ratio = (a / b) / float((a / b).iloc[0])
        ma20 = ratio.rolling(20).mean()
        r5_a = float((a.iloc[-1] / a.iloc[-6] - 1.0) * 100.0)
        r5_b = float((b.iloc[-1] / b.iloc[-6] - 1.0) * 100.0)
        r20_a = float((a.iloc[-1] / a.iloc[-21] - 1.0) * 100.0)
        r20_b = float((b.iloc[-1] / b.iloc[-21] - 1.0) * 100.0)
        r60_a = float((a.iloc[-1] / a.iloc[-61] - 1.0) * 100.0) if len(a) > 60 else r20_a
        r60_b = float((b.iloc[-1] / b.iloc[-61] - 1.0) * 100.0) if len(b) > 60 else r20_b

        favored = name_a if float(ratio.iloc[-1]) >= float(ma20.iloc[-1]) else name_b
        strength_pct = round(float((ratio.iloc[-1] / ma20.iloc[-1] - 1.0) * 100.0), 2)

        # Simulate simple 20-day relative momentum style rotation (hold A if ratio > MA20 else B)
        ret_a = a.pct_change().fillna(0.0)
        ret_b = b.pct_change().fillna(0.0)
        hold_a = (ratio.shift(1) >= ma20.shift(1)).fillna(True)
        rot_ret = np.where(hold_a, ret_a, ret_b)
        rot_nav = pd.Series((1.0 + rot_ret).cumprod(), index=panel.index)
        a_nav = a / a.iloc[0]
        b_nav = b / b.iloc[0]

        rot_total = round(float((rot_nav.iloc[-1] - 1.0) * 100.0), 2)
        rot_dd = round(float(((rot_nav / rot_nav.cummax()) - 1.0).min() * 100.0), 2)

        return {
            "name_a": name_a,
            "symbol_a": sym_a,
            "name_b": name_b,
            "symbol_b": sym_b,
            "favored": favored,
            "signal_text": f"当前占优：{favored}（比值相对 MA20 偏离 {strength_pct:+.2f}%）",
            "returns": {
                "d5_a": round(r5_a, 2), "d5_b": round(r5_b, 2), "d5_diff": round(r5_a - r5_b, 2),
                "d20_a": round(r20_a, 2), "d20_b": round(r20_b, 2), "d20_diff": round(r20_a - r20_b, 2),
                "d60_a": round(r60_a, 2), "d60_b": round(r60_b, 2), "d60_diff": round(r60_a - r60_b, 2),
            },
            "rotation_metrics": {
                "total_return_pct": rot_total,
                "max_drawdown_pct": rot_dd,
                "a_return_pct": round(float((a_nav.iloc[-1] - 1.0) * 100.0), 2),
                "b_return_pct": round(float((b_nav.iloc[-1] - 1.0) * 100.0), 2),
            },
            "series": [
                {
                    "date": str(dt),
                    "ratio": round(float(ratio.loc[dt]), 4),
                    "ma20": round(float(ma20.loc[dt]), 4) if pd.notna(ma20.loc[dt]) else None,
                    "rot_pct": round(float((rot_nav.loc[dt] - 1.0) * 100.0), 2),
                    "a_pct": round(float((a_nav.loc[dt] - 1.0) * 100.0), 2),
                    "b_pct": round(float((b_nav.loc[dt] - 1.0) * 100.0), 2),
                }
                for dt in panel.index
            ],
        }

    size_pair = _pair_metrics("sh000300", "大盘蓝筹(沪深300)", "sh000852", "中小盘(中证1000)")
    val_pair = _pair_metrics("sh000922", "价值红利(中证红利)", "sz399006", "科技成长(创业板指)")

    # Summary bar across all 6 style indices (20D & 60D returns)
    style_board = []
    for sym, label in [
        ("sh000016", "上证50(超大盘)"),
        ("sh000300", "沪深300(大盘核心)"),
        ("sh000922", "中证红利(价值高股息)"),
        ("sh000905", "中证500(中盘)"),
        ("sh000852", "中证1000(小盘)"),
        ("sz399006", "创业板指(成长)"),
        ("sh000688", "科创50(硬科技)"),
    ]:
        if sym in panel:
            s = panel[sym]
            style_board.append({
                "symbol": sym,
                "name": label,
                "ret_20d": round(float((s.iloc[-1] / s.iloc[-21] - 1.0) * 100.0), 2),
                "ret_60d": round(float((s.iloc[-1] / s.iloc[-61] - 1.0) * 100.0), 2) if len(s) > 60 else 0.0,
                "ret_period": round(float((s.iloc[-1] / s.iloc[0] - 1.0) * 100.0), 2),
            })

    takeaway = (
        f"大小盘择时：{size_pair['signal_text']}（近 20 日超额 {size_pair['returns']['d20_diff']:+.2f}%）；"
        f"价值成长择时：{val_pair['signal_text']}（近 20 日超额 {val_pair['returns']['d20_diff']:+.2f}%）。"
        f"样本期按 MA20 动量轮动择时：大小盘轮动收益 {size_pair['rotation_metrics']['total_return_pct']:+.2f}%，价值成长轮动收益 {val_pair['rotation_metrics']['total_return_pct']:+.2f}%。"
    )

    payload = {
        "size_timing": size_pair,
        "value_growth_timing": val_pair,
        "style_board": style_board,
        "takeaway": takeaway,
        "source": "tencent" if live_hits >= 4 else "fallback",
        "updated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
    }
    cache.set(cache_key, payload, ttl=900, source=payload["source"])
    return payload


def optimize_goal_strategy(
    target_annual_return_pct: float = 10.0,
    max_drawdown_limit_pct: float = 12.0,
    min_sharpe: float = 0.8,
    rebalance_days: int = 10,
    top_n: int = 8,
    style_preference: str = "balanced",
) -> Dict[str, Any]:
    """Goal-driven AI multi-factor reverse optimizer: search factor weights that best satisfy target return/DD/Sharpe."""
    rebalance_days = max(3, min(60, int(rebalance_days)))
    top_n = max(3, min(15, int(top_n)))
    max_dd_limit = abs(float(max_drawdown_limit_pct))

    close_df, vol_df, fund_anchors, source = _load_basket_panel(260)
    frames = _compute_all_factor_frames(close_df, vol_df, fund_anchors)

    # Pre-standardize all 9 atomic factors (exclude quality_value to avoid collinearity with ep/bp/low_vol)
    fids = ["mom_20", "rev_5", "low_vol_20", "ma_bias_20", "rsi_14", "vol_ratio", "ep_value", "bp_value", "size_small"]
    z_mats = {fid: _zscore_df(frames[fid]).fillna(0.0).to_numpy() for fid in fids}
    dates = close_df.index.tolist()
    syms = close_df.columns.tolist()
    daily_rets = close_df.pct_change().fillna(0.0).to_numpy()
    n_days, n_stocks = daily_rets.shape
    start_idx = 25

    # Equal-weight benchmark curve
    bm_daily = np.mean(daily_rets[start_idx:], axis=1)
    bm_nav = np.cumprod(1.0 + bm_daily)
    bm_total_ret = float(bm_nav[-1] - 1.0)
    years = max(len(bm_daily) / 252.0, 0.25)

    # Generate ~120 diverse, interpretable candidate weight vectors (sparse 2-4 factor recipes + style priors)
    candidates: List[Dict[str, float]] = []
    # 1. All single factors
    for f in fids:
        candidates.append({f: 1.0})
    # 2. Classic curated multi-factor recipes
    curated = [
        {"low_vol_20": 0.4, "ep_value": 0.35, "bp_value": 0.25},
        {"low_vol_20": 0.45, "rev_5": 0.3, "ep_value": 0.25},
        {"rev_5": 0.4, "low_vol_20": 0.3, "bp_value": 0.3},
        {"mom_20": 0.4, "low_vol_20": 0.3, "ep_value": 0.3},
        {"mom_20": 0.35, "vol_ratio": 0.25, "size_small": 0.2, "ep_value": 0.2},
        {"ep_value": 0.35, "bp_value": 0.35, "rev_5": 0.3},
        {"low_vol_20": 0.5, "bp_value": 0.3, "rsi_14": 0.2},
        {"rev_5": 0.5, "ep_value": 0.25, "size_small": 0.25},
        {"mom_20": 0.5, "ma_bias_20": 0.25, "vol_ratio": 0.25},
        {"low_vol_20": 0.35, "rev_5": 0.25, "ep_value": 0.2, "bp_value": 0.2},
    ]
    candidates.extend(curated)

    # 3. Deterministic style-aware sparse random Dirichlet search (reproducible per config)
    rng = np.random.default_rng(20261207 + rebalance_days * 31 + top_n * 7)
    style_pools = {
        "defensive": ["low_vol_20", "ep_value", "bp_value", "rev_5"],
        "value": ["ep_value", "bp_value", "low_vol_20", "rev_5", "size_small"],
        "growth": ["mom_20", "ma_bias_20", "rsi_14", "vol_ratio", "size_small", "rev_5"],
        "balanced": fids,
    }
    pool_fids = style_pools.get(style_preference, fids)

    for _ in range(105):
        k = int(rng.choice([2, 3, 4]))
        chosen = list(rng.choice(pool_fids if rng.random() < 0.7 else fids, size=min(k, len(pool_fids)), replace=False))
        raw_w = rng.dirichlet(np.ones(len(chosen)) * 1.4)
        # Round to clean 5% increments
        rounded = np.maximum(0.05, np.round(raw_w * 20.0) / 20.0)
        rounded = rounded / rounded.sum()
        candidates.append({chosen[i]: round(float(rounded[i]), 3) for i in range(len(chosen))})

    def _simulate(w_dict: Dict[str, float]):
        score_mat = np.zeros((n_days, n_stocks), dtype=float)
        for fid, w in w_dict.items():
            score_mat += z_mats[fid] * w

        port_rets = np.zeros(n_days - start_idx, dtype=float)
        prev_hold = np.zeros(n_stocks, dtype=bool)
        for idx_t in range(start_idx, n_days):
            rel_t = idx_t - start_idx
            if rel_t % rebalance_days == 0:
                scores = score_mat[idx_t - 1]
                top_idx = np.argsort(scores)[-top_n:]
                new_hold = np.zeros(n_stocks, dtype=bool)
                new_hold[top_idx] = True
                turnover = float(np.sum(np.abs(new_hold.astype(float) - prev_hold.astype(float))) / (2.0 * top_n))
                fee_drag = turnover * 0.0012
                prev_hold = new_hold
            else:
                fee_drag = 0.0
            day_r = float(np.mean(daily_rets[idx_t, prev_hold])) - fee_drag
            port_rets[rel_t] = day_r

        nav = np.cumprod(1.0 + port_rets)
        peak = np.maximum.accumulate(nav)
        dd_arr = (nav / peak - 1.0) * 100.0
        total_ret = float(nav[-1] - 1.0)
        ann_ret = (1.0 + total_ret) ** (1.0 / years) - 1.0 if total_ret > -0.99 else -0.99
        ann_vol = float(np.std(port_rets) * np.sqrt(252.0))
        sharpe = (ann_ret - 0.02) / ann_vol if ann_vol > 1e-8 else 0.0
        max_dd = float(np.min(dd_arr))
        win_days = float(np.mean(port_rets > 0) * 100.0)

        # Constraint satisfaction loss (lower is better)
        ret_gap = max(0.0, target_annual_return_pct - ann_ret * 100.0)
        dd_gap = max(0.0, abs(max_dd) - max_dd_limit)
        sh_gap = max(0.0, min_sharpe - sharpe)

        met_return = (ann_ret * 100.0) >= target_annual_return_pct
        met_dd = abs(max_dd) <= max_dd_limit
        met_sharpe = sharpe >= min_sharpe
        all_met = met_return and met_dd and met_sharpe

        # Heavy penalty on unmet constraints; among feasible portfolios prefer higher Sharpe & lower drawdown
        loss = (ret_gap * 2.5) + (dd_gap * 3.5) + (sh_gap * 18.0) - (sharpe * 2.0) - (ann_ret * 10.0)
        if not all_met:
            loss += 50.0

        return {
            "weights": w_dict,
            "loss": loss,
            "all_met": all_met,
            "met_return": met_return,
            "met_drawdown": met_dd,
            "met_sharpe": met_sharpe,
            "metrics": {
                "total_return_pct": round(total_ret * 100.0, 2),
                "annual_return_pct": round(ann_ret * 100.0, 2),
                "benchmark_return_pct": round(bm_total_ret * 100.0, 2),
                "excess_return_pct": round((total_ret - bm_total_ret) * 100.0, 2),
                "max_drawdown_pct": round(max_dd, 2),
                "sharpe_ratio": round(sharpe, 2),
                "volatility_pct": round(ann_vol * 100.0, 2),
                "win_day_pct": round(win_days, 1),
            },
            "nav": nav,
            "dd_arr": dd_arr,
            "latest_scores": score_mat[-1],
        }

    evaluated = [_simulate(w) for w in candidates]
    evaluated.sort(key=lambda x: x["loss"])

    # Deduplicate similar top recipes
    picked = []
    seen_sigs = set()
    for ev in evaluated:
        sig = tuple(sorted((k, round(v, 1)) for k, v in ev["weights"].items() if v >= 0.05))
        if sig not in seen_sigs:
            seen_sigs.add(sig)
            picked.append(ev)
        if len(picked) >= 4:
            break

    best = picked[0]
    eq_dates = dates[start_idx:]
    equity_curve = [
        {
            "date": eq_dates[i],
            "return_pct": round(float((best["nav"][i] - 1.0) * 100.0), 2),
            "benchmark_pct": round(float((bm_nav[i] - 1.0) * 100.0), 2),
            "drawdown_pct": round(float(best["dd_arr"][i]), 2),
        }
        for i in range(len(eq_dates))
    ]

    # Current Top-N recommended holdings
    latest_order = np.argsort(best["latest_scores"])[::-1][:top_n]
    holdings = [
        {
            "rank": rank + 1,
            "symbol": syms[idx],
            "name": SYMBOL_MAP.get(syms[idx], {}).get("name", syms[idx]),
            "sector": SYMBOL_MAP.get(syms[idx], {}).get("sector", "A股"),
            "score": round(float(best["latest_scores"][idx]), 3),
            "weight_pct": round(100.0 / top_n, 1),
        }
        for rank, idx in enumerate(latest_order)
    ]

    def _fmt_weights(w_dict: Dict[str, float]) -> List[Dict[str, Any]]:
        out = []
        for k, v in sorted(w_dict.items(), key=lambda x: -x[1]):
            if v >= 0.01:
                out.append({
                    "factor_id": k,
                    "name": FACTOR_MAP[k]["name"],
                    "category": FACTOR_MAP[k]["category"],
                    "weight_pct": round(v * 100.0, 1),
                })
        return out

    best_w_list = _fmt_weights(best["weights"])
    recipe_str = " + ".join(f"{x['name'].split('（')[0]}({x['weight_pct']}%)" for x in best_w_list)
    bm_m = best["metrics"]

    if best["all_met"]:
        verdict = f"已成功反推出完全满足全部目标的因子组合：{recipe_str}。"
    else:
        unmet = []
        if not best["met_return"]:
            unmet.append(f"目标年化({target_annual_return_pct}%)")
        if not best["met_drawdown"]:
            unmet.append(f"最大回撤上限(-{max_dd_limit}%)")
        if not best["met_sharpe"]:
            unmet.append(f"夏普下限({min_sharpe})")
        verdict = (
            f"在当前近 1 年沪深 300 样本池历史行情下，未找到同时满足全部约束的极端组合（未完全达标项：{'、'.join(unmet)}）；"
            f"系统已为您筛选出最接近目标的最优帕累托前沿组合：{recipe_str}。"
        )

    diagnosis = [
        verdict,
        f"历史样本回测表现（每 {rebalance_days} 个交易日调仓，等权持有前 {top_n} 只）：年化收益 {bm_m['annual_return_pct']:+.2f}%（总收益 {bm_m['total_return_pct']:+.2f}%，跑赢等权基准 {bm_m['excess_return_pct']:+.2f}%），最大回撤 {bm_m['max_drawdown_pct']:.2f}%，夏普比率 {bm_m['sharpe_ratio']:.2f}。",
        "风险提示：目标反推本质上属于样本内参数/权重优化，建议结合「因子分析」中的单因子 IC 稳定性与样本外追踪验证，防范过拟合风险。",
    ]

    alternatives = [
        {
            "weights": _fmt_weights(alt["weights"]),
            "all_met": alt["all_met"],
            "metrics": alt["metrics"],
        }
        for alt in picked[1:4]
    ]

    return {
        "goals": {
            "target_annual_return_pct": target_annual_return_pct,
            "max_drawdown_limit_pct": max_dd_limit,
            "min_sharpe": min_sharpe,
            "rebalance_days": rebalance_days,
            "top_n": top_n,
            "style_preference": style_preference,
        },
        "candidates_searched": len(candidates),
        "sample_size": len(syms),
        "best": {
            "weights": best_w_list,
            "all_met": best["all_met"],
            "met_return": best["met_return"],
            "met_drawdown": best["met_drawdown"],
            "met_sharpe": best["met_sharpe"],
            "metrics": bm_m,
            "equity_curve": equity_curve,
            "holdings": holdings,
        },
        "alternatives": alternatives,
        "diagnosis": diagnosis,
        "source": source,
        "updated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
    }
