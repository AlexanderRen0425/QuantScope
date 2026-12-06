"""Technical indicators calculation (MA, EMA, MACD, KDJ, BOLL, RSI, ATR)."""
from __future__ import annotations

from typing import Any, Dict, List
import numpy as np
import pandas as pd


def _safe_list(series: pd.Series, decimals: int = 4) -> List[Any]:
    out: List[Any] = []
    for val in series:
        if pd.isna(val) or not np.isfinite(val):
            out.append(None)
        else:
            out.append(round(float(val), decimals))
    return out


def compute_indicators(bars: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Compute full suite of technical indicators from OHLCV bars."""
    if not bars:
        return {}

    df = pd.DataFrame(bars)
    close = df["close"].astype(float)
    high = df["high"].astype(float)
    low = df["low"].astype(float)

    # Moving Averages
    ma5 = close.rolling(5, min_periods=1).mean()
    ma10 = close.rolling(10, min_periods=1).mean()
    ma20 = close.rolling(20, min_periods=1).mean()
    ma60 = close.rolling(60, min_periods=1).mean()

    # MACD (12, 26, 9)
    ema12 = close.ewm(span=12, adjust=False).mean()
    ema26 = close.ewm(span=26, adjust=False).mean()
    dif = ema12 - ema26
    dea = dif.ewm(span=9, adjust=False).mean()
    macd_hist = (dif - dea) * 2.0

    # KDJ (9, 3, 3)
    low_9 = low.rolling(9, min_periods=1).min()
    high_9 = high.rolling(9, min_periods=1).max()
    denom = (high_9 - low_9).replace(0, np.nan)
    rsv = ((close - low_9) / denom * 100.0).fillna(50.0)
    k_vals = np.zeros(len(df))
    d_vals = np.zeros(len(df))
    k_prev, d_prev = 50.0, 50.0
    for i, r in enumerate(rsv.to_numpy()):
        k_prev = (2.0 / 3.0) * k_prev + (1.0 / 3.0) * r
        d_prev = (2.0 / 3.0) * d_prev + (1.0 / 3.0) * k_prev
        k_vals[i] = k_prev
        d_vals[i] = d_prev
    j_vals = 3.0 * k_vals - 2.0 * d_vals

    # Bollinger Bands (20, 2)
    boll_mid = close.rolling(20, min_periods=5).mean()
    boll_std = close.rolling(20, min_periods=5).std(ddof=0)
    boll_upper = boll_mid + 2.0 * boll_std
    boll_lower = boll_mid - 2.0 * boll_std

    # RSI (6 and 14)
    def _calc_rsi(period: int) -> pd.Series:
        delta = close.diff()
        gain = delta.clip(lower=0.0)
        loss = (-delta).clip(lower=0.0)
        avg_gain = gain.ewm(alpha=1.0 / period, adjust=False, min_periods=period).mean()
        avg_loss = loss.ewm(alpha=1.0 / period, adjust=False, min_periods=period).mean()
        rs = avg_gain / avg_loss.replace(0, np.nan)
        rsi = 100.0 - (100.0 / (1.0 + rs))
        return rsi.fillna(50.0)

    rsi6 = _calc_rsi(6)
    rsi14 = _calc_rsi(14)

    # Summary statistics for numeric takeaways beside charts
    latest_close = float(close.iloc[-1])
    ret_20 = (
        round((latest_close / float(close.iloc[-21]) - 1.0) * 100.0, 2)
        if len(close) > 20 and float(close.iloc[-21]) > 0
        else round((latest_close / float(close.iloc[0]) - 1.0) * 100.0, 2)
    )
    ret_60 = (
        round((latest_close / float(close.iloc[-61]) - 1.0) * 100.0, 2)
        if len(close) > 60 and float(close.iloc[-61]) > 0
        else ret_20
    )
    daily_ret = close.pct_change().dropna()
    ann_vol = round(float(daily_ret.std() * np.sqrt(252) * 100.0), 2) if len(daily_ret) > 2 else 0.0
    cum_max = close.cummax()
    max_dd = round(float(((close - cum_max) / cum_max).min() * 100.0), 2) if len(close) > 1 else 0.0

    # Technical signal snapshot
    latest_rsi = round(float(rsi14.iloc[-1]), 1)
    macd_state = "金叉多头" if float(dif.iloc[-1]) >= float(dea.iloc[-1]) else "死叉空头"
    ma_trend = "多头排列" if float(ma5.iloc[-1]) >= float(ma20.iloc[-1]) else "均线压制"

    return {
        "dates": df["date"].tolist(),
        "ma5": _safe_list(ma5, 3),
        "ma10": _safe_list(ma10, 3),
        "ma20": _safe_list(ma20, 3),
        "ma60": _safe_list(ma60, 3),
        "macd": {
            "dif": _safe_list(dif, 4),
            "dea": _safe_list(dea, 4),
            "hist": _safe_list(macd_hist, 4),
        },
        "kdj": {
            "k": [round(float(x), 2) for x in k_vals],
            "d": [round(float(x), 2) for x in d_vals],
            "j": [round(float(x), 2) for x in j_vals],
        },
        "boll": {
            "upper": _safe_list(boll_upper, 3),
            "mid": _safe_list(boll_mid, 3),
            "lower": _safe_list(boll_lower, 3),
        },
        "rsi": {
            "rsi6": _safe_list(rsi6, 2),
            "rsi14": _safe_list(rsi14, 2),
        },
        "summary": {
            "return_20d_pct": ret_20,
            "return_60d_pct": ret_60,
            "annual_volatility_pct": ann_vol,
            "period_max_drawdown_pct": max_dd,
            "latest_rsi14": latest_rsi,
            "macd_state": macd_state,
            "ma_trend": ma_trend,
        },
    }
