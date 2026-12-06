"""Application configuration loaded from environment variables."""
from __future__ import annotations

import os
from dataclasses import dataclass
from dotenv import load_dotenv

load_dotenv()


@dataclass(frozen=True)
class Settings:
    port: int = int(os.getenv("PORT", "7860"))
    ashare_api_key: str = os.getenv("ASHARE_API_KEY", "").strip()
    qos_api_key: str = os.getenv("QOS_API_KEY", "").strip()
    narwhal_api_key: str = os.getenv("NARWHAL_API_KEY", "").strip()
    cache_ttl_realtime: int = int(os.getenv("CACHE_TTL_REALTIME", "6"))
    cache_ttl_sector: int = int(os.getenv("CACHE_TTL_SECTOR", "60"))
    cache_ttl_kline: int = int(os.getenv("CACHE_TTL_KLINE", "1800"))
    cors_origins: str = os.getenv("CORS_ORIGINS", "*")


settings = Settings()
