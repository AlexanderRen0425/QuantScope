"""Factor analysis, Style Timing, Multi-factor synthesis, and Goal-Driven Optimizer endpoints."""
from __future__ import annotations

from typing import Any, Dict

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from ..services.factors import (
    FACTOR_DEFINITIONS,
    analyze_factor,
    analyze_multifactor,
    analyze_style_timing,
    optimize_goal_strategy,
)

router = APIRouter(prefix="/api/factors", tags=["factors"])


class MultiFactorRequest(BaseModel):
    weights: Dict[str, float]
    forward_days: int = Field(10, ge=1, le=60)


class GoalOptimizeRequest(BaseModel):
    target_annual_return_pct: float = Field(10.0, ge=-10.0, le=80.0)
    max_drawdown_limit_pct: float = Field(12.0, ge=2.0, le=50.0)
    min_sharpe: float = Field(0.8, ge=-1.0, le=5.0)
    rebalance_days: int = Field(10, ge=3, le=60)
    top_n: int = Field(8, ge=3, le=15)
    style_preference: str = Field("balanced")


@router.get("")
def list_factors() -> Dict[str, Any]:
    return {"factors": FACTOR_DEFINITIONS}


@router.get("/analyze")
def factor_analyze(
    factor_id: str = Query("rev_5"),
    forward_days: int = Query(5, ge=1, le=20),
) -> Dict[str, Any]:
    try:
        return analyze_factor(factor_id=factor_id, forward_days=forward_days)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/multifactor")
def factor_multifactor(req: MultiFactorRequest) -> Dict[str, Any]:
    try:
        return analyze_multifactor(weights=req.weights, forward_days=req.forward_days)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/style-timing")
def style_timing(lookback: int = Query(240, ge=60, le=500)) -> Dict[str, Any]:
    try:
        return analyze_style_timing(lookback=lookback)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/optimize-goal")
def factor_optimize_goal(req: GoalOptimizeRequest) -> Dict[str, Any]:
    try:
        return optimize_goal_strategy(
            target_annual_return_pct=req.target_annual_return_pct,
            max_drawdown_limit_pct=req.max_drawdown_limit_pct,
            min_sharpe=req.min_sharpe,
            rebalance_days=req.rebalance_days,
            top_n=req.top_n,
            style_preference=req.style_preference,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
