"""8 classic quantitative strategies with parameter schemas and signal generation."""
from __future__ import annotations

from typing import Any, Dict, List
import numpy as np
import pandas as pd

STRATEGY_DEFINITIONS: List[Dict[str, Any]] = [
    {
        "id": "ma_cross",
        "name": "双均线交叉（MA Cross）",
        "category": "趋势跟踪",
        "difficulty": "入门",
        "description": "通过短期均线与长期均线的相对位置捕捉中短期趋势拐点，适合趋势明显的单边行情。",
        "rules": {
            "buy": "短期均线（MA Fast）由下向上穿越长期均线（MA Slow）形成金叉时买入",
            "sell": "短期均线由上向下跌破长期均线形成死叉，或触发止损比例时卖出",
        },
        "params": [
            {"key": "fast_period", "label": "短期均线周期", "type": "int", "min": 2, "max": 60, "step": 1, "default": 5},
            {"key": "slow_period", "label": "长期均线周期", "type": "int", "min": 5, "max": 250, "step": 1, "default": 20},
            {"key": "stop_loss_pct", "label": "止损比例(%)", "type": "float", "min": 0, "max": 30, "step": 0.5, "default": 8.0},
        ],
    },
    {
        "id": "macd_cross",
        "name": "MACD 金叉死叉",
        "category": "趋势动量",
        "difficulty": "入门",
        "description": "利用快慢指数移动平均差值（DIF）与信号线（DEA）的交叉识别趋势加速与衰竭。",
        "rules": {
            "buy": "DIF 上穿 DEA（MACD 柱由负转正）产生买入信号",
            "sell": "DIF 下穿 DEA（MACD 柱由正转负）或触发止损产生卖出信号",
        },
        "params": [
            {"key": "fast_ema", "label": "快线 EMA 周期", "type": "int", "min": 4, "max": 30, "step": 1, "default": 12},
            {"key": "slow_ema", "label": "慢线 EMA 周期", "type": "int", "min": 10, "max": 60, "step": 1, "default": 26},
            {"key": "signal_period", "label": "信号线周期", "type": "int", "min": 3, "max": 20, "step": 1, "default": 9},
            {"key": "stop_loss_pct", "label": "止损比例(%)", "type": "float", "min": 0, "max": 30, "step": 0.5, "default": 8.0},
        ],
    },
    {
        "id": "rsi_reversion",
        "name": "RSI 超买超卖",
        "category": "震荡反转",
        "difficulty": "入门",
        "description": "基于相对强弱指数（RSI）衡量短期涨跌动能，在极端超卖区逢低介入、超买区止盈离场。",
        "rules": {
            "buy": "RSI 下探至超卖阈值以下后回升突破阈值时买入",
            "sell": "RSI 上升至超买阈值以上后回落跌破阈值，或触发止损时卖出",
        },
        "params": [
            {"key": "period", "label": "RSI 周期", "type": "int", "min": 4, "max": 30, "step": 1, "default": 14},
            {"key": "oversold", "label": "超卖阈值", "type": "float", "min": 10, "max": 45, "step": 1, "default": 30},
            {"key": "overbought", "label": "超买阈值", "type": "float", "min": 55, "max": 90, "step": 1, "default": 70},
            {"key": "stop_loss_pct", "label": "止损比例(%)", "type": "float", "min": 0, "max": 30, "step": 0.5, "default": 10.0},
        ],
    },
    {
        "id": "bollinger_breakout",
        "name": "布林带突破（Bollinger）",
        "category": "波动率通道",
        "difficulty": "进阶",
        "description": "根据价格与 N 日均线 ± K 倍标准差通道的关系，捕捉波动率放大后的趋势突破。",
        "rules": {
            "buy": "收盘价向上突破布林带上轨（趋势确认）买入",
            "sell": "收盘价回落跌破布林带中轨，或触发止损时卖出",
        },
        "params": [
            {"key": "period", "label": "布林带周期", "type": "int", "min": 10, "max": 60, "step": 1, "default": 20},
            {"key": "std_mult", "label": "标准差倍数", "type": "float", "min": 1.0, "max": 3.5, "step": 0.1, "default": 2.0},
            {"key": "stop_loss_pct", "label": "止损比例(%)", "type": "float", "min": 0, "max": 30, "step": 0.5, "default": 8.0},
        ],
    },
    {
        "id": "momentum",
        "name": "动量轮动追踪（Momentum）",
        "category": "动量因子",
        "difficulty": "进阶",
        "description": "利用资产价格的动量延续效应，在过去 N 个交易日涨幅达到阈值时顺势持有，动量衰竭后切换空仓。",
        "rules": {
            "buy": "N 日累计涨幅 > 买入动量阈值 且 收盘价位于趋势均线上方时买入",
            "sell": "N 日累计涨幅 < 卖出阈值 或 触发止损时平仓",
        },
        "params": [
            {"key": "lookback", "label": "动量回看天数", "type": "int", "min": 5, "max": 120, "step": 1, "default": 20},
            {"key": "entry_pct", "label": "买入阈值(%)", "type": "float", "min": 0.5, "max": 20, "step": 0.5, "default": 4.0},
            {"key": "exit_pct", "label": "卖出阈值(%)", "type": "float", "min": -15, "max": 5, "step": 0.5, "default": -2.0},
            {"key": "stop_loss_pct", "label": "止损比例(%)", "type": "float", "min": 0, "max": 30, "step": 0.5, "default": 10.0},
        ],
    },
    {
        "id": "mean_reversion",
        "name": "Z-Score 均值回归",
        "category": "统计套利",
        "difficulty": "进阶",
        "description": "计算价格相对滚动均值的标准化偏离度（Z-Score），在显著负偏离时逆势吸筹，向均值收敛后获利了结。",
        "rules": {
            "buy": "Z-Score 低于 -入场阈值（统计超跌）时买入",
            "sell": "Z-Score 回归至退出阈值以上，或触发止损时卖出",
        },
        "params": [
            {"key": "window", "label": "均值窗口期", "type": "int", "min": 10, "max": 90, "step": 1, "default": 20},
            {"key": "entry_z", "label": "入场 Z 阈值", "type": "float", "min": 0.8, "max": 3.5, "step": 0.1, "default": 1.6},
            {"key": "exit_z", "label": "退出 Z 阈值", "type": "float", "min": -0.5, "max": 2.0, "step": 0.1, "default": 0.2},
            {"key": "stop_loss_pct", "label": "止损比例(%)", "type": "float", "min": 0, "max": 30, "step": 0.5, "default": 10.0},
        ],
    },
    {
        "id": "grid_trading",
        "name": "网格交易策略（Grid）",
        "category": "震荡套利",
        "difficulty": "经典",
        "description": "围绕滚动价格中枢设置等比网格，每下跌一个网格步长低吸、每上涨一个网格步长高抛，适合箱体震荡行情。",
        "rules": {
            "buy": "价格较上次基准价/前低回落超过网格间距(%)时触发低吸信号",
            "sell": "价格较持仓成本上涨超过网格间距(%)止盈，或跌破保护止损线时平仓",
        },
        "params": [
            {"key": "grid_step_pct", "label": "网格间距(%)", "type": "float", "min": 1.0, "max": 15.0, "step": 0.5, "default": 4.0},
            {"key": "anchor_window", "label": "中枢参考周期", "type": "int", "min": 10, "max": 60, "step": 1, "default": 20},
            {"key": "stop_loss_pct", "label": "保护止损(%)", "type": "float", "min": 0, "max": 35, "step": 1.0, "default": 15.0},
        ],
    },
    {
        "id": "turtle_trading",
        "name": "海龟交易法则（Turtle）",
        "category": "经典趋势",
        "difficulty": "经典",
        "description": "著名海龟交易系统的唐奇安通道突破模型，配以 ATR 波动率止损，追求截断亏损、让利润奔跑。",
        "rules": {
            "buy": "收盘价突破过去 N 日最高价（唐奇安上轨）时建仓买入",
            "sell": "收盘价跌破过去 M 日最低价（唐奇安下轨）或跌破入场价 - K×ATR 时止损离场",
        },
        "params": [
            {"key": "entry_channel", "label": "入场通道天数(N)", "type": "int", "min": 5, "max": 60, "step": 1, "default": 20},
            {"key": "exit_channel", "label": "离场通道天数(M)", "type": "int", "min": 3, "max": 40, "step": 1, "default": 10},
            {"key": "atr_mult", "label": "ATR 止损倍数", "type": "float", "min": 1.0, "max": 5.0, "step": 0.5, "default": 2.0},
            {"key": "stop_loss_pct", "label": "最大兜底止损(%)", "type": "float", "min": 0, "max": 30, "step": 0.5, "default": 12.0},
        ],
    },
]

STRATEGY_MAP: Dict[str, Dict[str, Any]] = {s["id"]: s for s in STRATEGY_DEFINITIONS}


def merge_params(strategy_id: str, custom_params: Dict[str, Any] | None) -> Dict[str, Any]:
    spec = STRATEGY_MAP.get(strategy_id)
    if not spec:
        raise ValueError(f"Unknown strategy: {strategy_id}")
    merged = {p["key"]: p["default"] for p in spec["params"]}
    if custom_params:
        for p in spec["params"]:
            key = p["key"]
            if key in custom_params and custom_params[key] is not None:
                val = int(custom_params[key]) if p["type"] == "int" else float(custom_params[key])
                val = max(p["min"], min(p["max"], val))
                merged[key] = val
    return merged


def generate_signals(
    bars: List[Dict[str, Any]], strategy_id: str, custom_params: Dict[str, Any] | None = None
) -> List[Dict[str, Any]]:
    """Generate trading signals (+1 buy, -1 sell) aligned to OHLCV bars."""
    if not bars or len(bars) < 5:
        return []

    params = merge_params(strategy_id, custom_params)
    df = pd.DataFrame(bars)
    close = df["close"].astype(float).to_numpy()
    high = df["high"].astype(float).to_numpy()
    low = df["low"].astype(float).to_numpy()
    dates = df["date"].tolist()
    n = len(df)
    stop_loss_pct = float(params.get("stop_loss_pct", 0.0))

    raw_buy = np.zeros(n, dtype=bool)
    raw_sell = np.zeros(n, dtype=bool)
    buy_reason = ""
    sell_reason = ""
    atr_stop_arr: np.ndarray | None = None

    s_close = pd.Series(close)
    s_high = pd.Series(high)
    s_low = pd.Series(low)

    if strategy_id == "ma_cross":
        fast_p = int(params["fast_period"])
        slow_p = max(fast_p + 1, int(params["slow_period"]))
        ma_f = s_close.rolling(fast_p).mean().to_numpy()
        ma_s = s_close.rolling(slow_p).mean().to_numpy()
        for i in range(slow_p, n):
            if ma_f[i - 1] <= ma_s[i - 1] and ma_f[i] > ma_s[i]:
                raw_buy[i] = True
            elif ma_f[i - 1] >= ma_s[i - 1] and ma_f[i] < ma_s[i]:
                raw_sell[i] = True
        buy_reason = f"MA{fast_p}上穿MA{slow_p}金叉"
        sell_reason = f"MA{fast_p}下穿MA{slow_p}死叉"

    elif strategy_id == "macd_cross":
        f_ema = int(params["fast_ema"])
        s_ema = max(f_ema + 1, int(params["slow_ema"]))
        sig_p = int(params["signal_period"])
        dif = (s_close.ewm(span=f_ema, adjust=False).mean() - s_close.ewm(span=s_ema, adjust=False).mean()).to_numpy()
        dea = pd.Series(dif).ewm(span=sig_p, adjust=False).mean().to_numpy()
        for i in range(s_ema, n):
            if dif[i - 1] <= dea[i - 1] and dif[i] > dea[i]:
                raw_buy[i] = True
            elif dif[i - 1] >= dea[i - 1] and dif[i] < dea[i]:
                raw_sell[i] = True
        buy_reason = "MACD 金叉"
        sell_reason = "MACD 死叉"

    elif strategy_id == "rsi_reversion":
        period = int(params["period"])
        oversold = float(params["oversold"])
        overbought = float(params["overbought"])
        delta = s_close.diff()
        gain = delta.clip(lower=0).ewm(alpha=1.0 / period, adjust=False).mean()
        loss = (-delta).clip(lower=0).ewm(alpha=1.0 / period, adjust=False).mean()
        rsi = (100.0 - 100.0 / (1.0 + gain / loss.replace(0, np.nan))).fillna(50.0).to_numpy()
        for i in range(period + 1, n):
            if rsi[i - 1] < oversold and rsi[i] >= oversold:
                raw_buy[i] = True
            elif rsi[i] < oversold - 5:
                raw_buy[i] = True
            elif rsi[i - 1] > overbought and rsi[i] <= overbought:
                raw_sell[i] = True
            elif rsi[i] > overbought + 5:
                raw_sell[i] = True
        buy_reason = f"RSI({period})超卖反弹"
        sell_reason = f"RSI({period})超买回落"

    elif strategy_id == "bollinger_breakout":
        period = int(params["period"])
        std_mult = float(params["std_mult"])
        mid = s_close.rolling(period).mean().to_numpy()
        std = s_close.rolling(period).std(ddof=0).to_numpy()
        upper = mid + std_mult * std
        for i in range(period, n):
            if close[i] > upper[i] and close[i - 1] <= upper[i - 1]:
                raw_buy[i] = True
            elif close[i] < mid[i]:
                raw_sell[i] = True
        buy_reason = "突破布林带上轨"
        sell_reason = "跌破布林带中轨"

    elif strategy_id == "momentum":
        lb = int(params["lookback"])
        entry_pct = float(params["entry_pct"]) / 100.0
        exit_pct = float(params["exit_pct"]) / 100.0
        ma_trend = s_close.rolling(max(10, lb)).mean().to_numpy()
        for i in range(lb, n):
            ret = close[i] / close[i - lb] - 1.0 if close[i - lb] > 0 else 0.0
            if ret >= entry_pct and close[i] >= ma_trend[i]:
                raw_buy[i] = True
            elif ret <= exit_pct:
                raw_sell[i] = True
        buy_reason = f"{lb}日动量达标转强"
        sell_reason = f"{lb}日动量衰竭转弱"

    elif strategy_id == "mean_reversion":
        win = int(params["window"])
        entry_z = float(params["entry_z"])
        exit_z = float(params["exit_z"])
        mean = s_close.rolling(win).mean().to_numpy()
        std = s_close.rolling(win).std(ddof=0).to_numpy()
        for i in range(win, n):
            if std[i] > 1e-8:
                z = (close[i] - mean[i]) / std[i]
                if z <= -entry_z:
                    raw_buy[i] = True
                elif z >= exit_z:
                    raw_sell[i] = True
        buy_reason = f"Z-Score <= -{entry_z} 超跌吸筹"
        sell_reason = f"Z-Score >= {exit_z} 均值回归"

    elif strategy_id == "grid_trading":
        step = float(params["grid_step_pct"]) / 100.0
        win = int(params["anchor_window"])
        anchor = s_close.rolling(win).mean().to_numpy()
        last_ref = close[win] if n > win else close[0]
        holding_local = False
        for i in range(win, n):
            if not holding_local:
                ref = min(last_ref, anchor[i]) if anchor[i] > 0 else last_ref
                if close[i] <= ref * (1.0 - step):
                    raw_buy[i] = True
                    last_ref = close[i]
                    holding_local = True
            else:
                if close[i] >= last_ref * (1.0 + step):
                    raw_sell[i] = True
                    last_ref = close[i]
                    holding_local = False
        buy_reason = f"触发网格下沿(-{params['grid_step_pct']}%)"
        sell_reason = f"触发网格上沿(+{params['grid_step_pct']}%)"

    elif strategy_id == "turtle_trading":
        en = int(params["entry_channel"])
        ex = int(params["exit_channel"])
        atr_m = float(params["atr_mult"])
        high_n = s_high.shift(1).rolling(en).max().to_numpy()
        low_m = s_low.shift(1).rolling(ex).min().to_numpy()
        prev_c = s_close.shift(1)
        tr = pd.concat(
            [(s_high - s_low), (s_high - prev_c).abs(), (s_low - prev_c).abs()],
            axis=1,
        ).max(axis=1)
        atr = tr.rolling(20, min_periods=5).mean().to_numpy()
        atr_stop_arr = atr * atr_m
        start_i = max(en, ex) + 1
        for i in range(start_i, n):
            if not np.isnan(high_n[i]) and close[i] > high_n[i]:
                raw_buy[i] = True
            elif not np.isnan(low_m[i]) and close[i] < low_m[i]:
                raw_sell[i] = True
        buy_reason = f"突破{en}日唐奇安通道上轨"
        sell_reason = f"跌破{ex}日唐奇安通道下轨"

    # Stateful position filter (long-only, apply stop loss cleanly)
    signals: List[Dict[str, Any]] = []
    in_pos = False
    entry_price = 0.0
    entry_atr_stop = 0.0

    for i in range(n):
        price = float(close[i])
        if not in_pos:
            if raw_buy[i]:
                in_pos = True
                entry_price = price
                entry_atr_stop = float(atr_stop_arr[i]) if (atr_stop_arr is not None and not np.isnan(atr_stop_arr[i])) else 0.0
                signals.append({
                    "index": i,
                    "date": dates[i],
                    "type": "BUY",
                    "price": round(price, 3),
                    "reason": buy_reason,
                })
        else:
            hit_sl = stop_loss_pct > 0 and price <= entry_price * (1.0 - stop_loss_pct / 100.0)
            hit_atr = entry_atr_stop > 0 and price <= (entry_price - entry_atr_stop)
            if raw_sell[i] or hit_sl or hit_atr:
                reason = sell_reason
                if hit_atr and not raw_sell[i]:
                    reason = "触发海龟 ATR 波动率止损"
                elif hit_sl and not raw_sell[i]:
                    reason = f"触发止损线(-{stop_loss_pct}%)"
                in_pos = False
                signals.append({
                    "index": i,
                    "date": dates[i],
                    "type": "SELL",
                    "price": round(price, 3),
                    "reason": reason,
                })

    return signals
