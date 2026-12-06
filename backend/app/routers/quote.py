"""Quote detail endpoints (realtime quote, OHLCV K-line with indicators, intraday)."""
from __future__ import annotations

from typing import Any, Dict

from fastapi import APIRouter, HTTPException, Query

from ..services.indicators import compute_indicators
from ..services.market_data import fetch_intraday, fetch_kline, fetch_quotes_batch
from ..universe import get_symbol_info

router = APIRouter(prefix="/api/quote", tags=["quote"])


@router.get("/{symbol}")
def get_quote(symbol: str) -> Dict[str, Any]:
    info = get_symbol_info(symbol)
    if not info:
        raise HTTPException(status_code=404, detail=f"未识别的标的代码: {symbol}")
    quotes, source = fetch_quotes_batch([info["symbol"]])
    q = quotes.get(info["symbol"])
    if not q:
        raise HTTPException(status_code=502, detail="暂无法获取该标的实时行情")
    return {"quote": q, "source": source}


@router.get("/{symbol}/kline")
def get_kline(
    symbol: str,
    period: str = Query("day", pattern="^(day|week|month|m5|m15|m60)$"),
    limit: int = Query(1250, ge=20, le=2600),
) -> Dict[str, Any]:
    info = get_symbol_info(symbol)
    if not info:
        raise HTTPException(status_code=404, detail=f"未识别的标的代码: {symbol}")
    try:
        bars, source = fetch_kline(info["symbol"], period=period, limit=limit)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    indicators = compute_indicators(bars)
    return {
        "symbol": info["symbol"],
        "name": info["name"],
        "market": info["market"],
        "period": period,
        "bars": bars,
        "indicators": indicators,
        "source": source,
    }


@router.get("/{symbol}/intraday")
def get_intraday(symbol: str) -> Dict[str, Any]:
    info = get_symbol_info(symbol)
    if not info:
        raise HTTPException(status_code=404, detail=f"未识别的标的代码: {symbol}")
    try:
        return fetch_intraday(info["symbol"])
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
