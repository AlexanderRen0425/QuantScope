"""Quant strategy & backtest API endpoints."""
from __future__ import annotations

from typing import Any, Dict, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from ..services.backtest import run_backtest
from ..services.indicators import compute_indicators
from ..services.market_data import fetch_kline, search_symbols
from ..services.strategies import STRATEGY_DEFINITIONS, STRATEGY_MAP, generate_signals, merge_params
from ..universe import get_symbol_info


def _resolve_symbol(raw: str):
    info = get_symbol_info(raw)
    if info:
        return info
    hits = search_symbols(raw, limit=1)
    if hits:
        return get_symbol_info(hits[0]["symbol"])
    return None

router = APIRouter(prefix="/api", tags=["strategy"])


class SignalRequest(BaseModel):
    symbol: str = Field("sh600519", min_length=1, max_length=24)
    strategy_id: str = Field("ma_cross")
    params: Optional[Dict[str, Any]] = None
    limit: int = Field(220, ge=40, le=500)


class BacktestRequest(BaseModel):
    symbol: str = Field("sh600519", min_length=1, max_length=24)
    strategy_id: str = Field("ma_cross")
    params: Optional[Dict[str, Any]] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    initial_capital: float = Field(100000.0, ge=1000.0, le=100000000.0)
    commission_rate: float = Field(0.0005, ge=0.0, le=0.05)
    slippage_rate: float = Field(0.0005, ge=0.0, le=0.05)
    benchmark_symbol: Optional[str] = None


@router.get("/strategies")
def list_strategies() -> Dict[str, Any]:
    return {"strategies": STRATEGY_DEFINITIONS}


@router.post("/strategies/signals")
def strategy_signals(req: SignalRequest) -> Dict[str, Any]:
    if req.strategy_id not in STRATEGY_MAP:
        raise HTTPException(status_code=400, detail=f"未知策略 ID: {req.strategy_id}")
    info = _resolve_symbol(req.symbol)
    if not info:
        raise HTTPException(status_code=404, detail=f"未识别标的代码: {req.symbol}")

    bars, source = fetch_kline(info["symbol"], period="day", limit=req.limit)
    merged = merge_params(req.strategy_id, req.params)
    signals = generate_signals(bars, req.strategy_id, merged)
    indicators = compute_indicators(bars)

    buy_cnt = sum(1 for s in signals if s["type"] == "BUY")
    sell_cnt = sum(1 for s in signals if s["type"] == "SELL")
    last_sig = signals[-1] if signals else None
    takeaway = (
        f"近 {len(bars)} 个交易日共触发 {buy_cnt} 次买入信号、{sell_cnt} 次卖出信号；"
        + (f"最新信号：{last_sig['date']} {('买入' if last_sig['type'] == 'BUY' else '卖出')}（{last_sig['reason']}，参考价 {last_sig['price']}）。" if last_sig else "当前参数区间内暂未触发交易信号，可适当放宽参数阈值。")
    )

    return {
        "symbol": info["symbol"],
        "name": info["name"],
        "strategy": STRATEGY_MAP[req.strategy_id],
        "params": merged,
        "bars": bars,
        "indicators": indicators,
        "signals": signals,
        "takeaway": takeaway,
        "source": source,
    }


@router.post("/backtest/run")
def execute_backtest(req: BacktestRequest) -> Dict[str, Any]:
    if req.strategy_id not in STRATEGY_MAP:
        raise HTTPException(status_code=400, detail=f"未知策略 ID: {req.strategy_id}")
    info = _resolve_symbol(req.symbol)
    if not info:
        raise HTTPException(status_code=404, detail=f"未识别标的代码: {req.symbol}")

    # Pick smart default benchmark matching asset market
    bm_sym = req.benchmark_symbol
    if not bm_sym:
        bm_sym = "us.INX" if info["market"] == "美股" else ("cmd.GC" if info["market"] == "大宗商品" else "sh000300")
    bm_info = get_symbol_info(bm_sym) or get_symbol_info("sh000300")

    bars, source = fetch_kline(
        info["symbol"],
        period="day",
        limit=2500,
        start_date=req.start_date,
        end_date=req.end_date,
    )
    bm_bars, _ = fetch_kline(
        bm_info["symbol"],
        period="day",
        limit=2500,
        start_date=bars[0]["date"] if bars else req.start_date,
        end_date=bars[-1]["date"] if bars else req.end_date,
    )

    try:
        result = run_backtest(
            bars=bars,
            benchmark_bars=bm_bars,
            symbol=info["symbol"],
            symbol_name=info["name"],
            benchmark_symbol=bm_info["symbol"],
            benchmark_name=bm_info["name"],
            strategy_id=req.strategy_id,
            params=req.params,
            initial_capital=req.initial_capital,
            commission_rate=req.commission_rate,
            slippage_rate=req.slippage_rate,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    result["source"] = source
    result["bars"] = bars
    return result
