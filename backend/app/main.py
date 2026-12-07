"""FastAPI entry point serving both QuantScope REST APIs and static React SPA."""
from __future__ import annotations

from contextlib import asynccontextmanager
from datetime import datetime
from pathlib import Path
import threading
from typing import Any, Dict

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from .config import settings
from .routers import factor, market, news, quote, sector, strategy
from .services.market_data import get_api_key_status

ROOT_DIR = Path(__file__).resolve().parents[2]
FRONTEND_DIR = ROOT_DIR / "frontend"

@asynccontextmanager
async def lifespan(_app: FastAPI):
    def _warm():
        try:
            market.market_overview()
        except Exception:
            pass

    threading.Thread(target=_warm, daemon=True).start()
    yield


app = FastAPI(
    title="QuantScope 轻量级多市场量化分析平台",
    version="1.0.0",
    description="支持 A 股、美股及大宗商品行情监控、8 套经典策略、回测引擎、概念行业、资金流向与因子研究。",
    lifespan=lifespan,
)

origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip()] or ["*"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_cache_headers(request, call_next):
    response = await call_next(request)
    path = request.url.path
    if path == "/" or path.endswith(".html") or path.startswith(("/js/", "/css/")):
        response.headers["Cache-Control"] = "no-cache, must-revalidate"
    elif path.startswith("/vendor/"):
        response.headers["Cache-Control"] = "public, max-age=604800"
    return response

app.include_router(market.router)
app.include_router(quote.router)
app.include_router(strategy.router)
app.include_router(sector.router)
app.include_router(factor.router)
app.include_router(news.router)


@app.get("/api/health")
def health() -> Dict[str, Any]:
    return {
        "status": "ok",
        "timestamp": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "api_keys": get_api_key_status(),
    }


@app.exception_handler(Exception)
async def global_exception_handler(request, exc):
    return JSONResponse(
        status_code=500,
        content={"detail": f"服务内部异常，请稍后重试: {str(exc)[:180]}"},
    )


if FRONTEND_DIR.exists():
    for sub in ("vendor", "css", "js"):
        sub_dir = FRONTEND_DIR / sub
        if sub_dir.exists():
            app.mount(f"/{sub}", StaticFiles(directory=str(sub_dir)), name=sub)


@app.get("/")
def serve_index():
    index_path = FRONTEND_DIR / "index.html"
    if index_path.exists():
        return FileResponse(str(index_path))
    return {"message": "QuantScope API running. Frontend not found."}


@app.get("/{full_path:path}")
def spa_fallback(full_path: str):
    if full_path.startswith("api/"):
        return JSONResponse(status_code=404, content={"detail": "API endpoint not found"})
    candidate = FRONTEND_DIR / full_path
    if candidate.is_file():
        return FileResponse(str(candidate))
    index_path = FRONTEND_DIR / "index.html"
    if index_path.exists():
        return FileResponse(str(index_path))
    return JSONResponse(status_code=404, content={"detail": "Not found"})
