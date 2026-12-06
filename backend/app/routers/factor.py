"""Factor analysis endpoints."""
from __future__ import annotations

from typing import Any, Dict

from fastapi import APIRouter, HTTPException, Query

from ..services.factors import FACTOR_DEFINITIONS, analyze_factor

router = APIRouter(prefix="/api/factors", tags=["factors"])


@router.get("")
def list_factors() -> Dict[str, Any]:
    return {"factors": FACTOR_DEFINITIONS}


@router.get("/analyze")
def factor_analyze(
    factor_id: str = Query("mom_20"),
    forward_days: int = Query(5, ge=1, le=20),
) -> Dict[str, Any]:
    try:
        return analyze_factor(factor_id=factor_id, forward_days=forward_days)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
