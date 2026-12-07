"""News aggregation & Market Sentiment API endpoints."""
from __future__ import annotations

from typing import Any, Dict

from fastapi import APIRouter

from ..services.news import get_news_and_sentiment

router = APIRouter(prefix="/api/news", tags=["news"])


@router.get("/sentiment")
def news_sentiment() -> Dict[str, Any]:
    return get_news_and_sentiment()
