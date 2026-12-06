"""Concept boards, Shenwan industries, and Capital Flow endpoints."""
from __future__ import annotations

from typing import Any, Dict

from fastapi import APIRouter, HTTPException

from ..services.sectors import get_capital_flow, get_concept_stocks, get_concepts, get_industries

router = APIRouter(prefix="/api", tags=["sectors"])


@router.get("/concepts")
def concepts_list() -> Dict[str, Any]:
    return get_concepts()


@router.get("/concepts/{code}/stocks")
def concept_drilldown(code: str) -> Dict[str, Any]:
    try:
        return get_concept_stocks(code)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/industries")
def industries_list() -> Dict[str, Any]:
    return get_industries()


@router.get("/capital-flow")
def capital_flow() -> Dict[str, Any]:
    return get_capital_flow()
