"""Thread-safe TTL cache with stale-while-error fallback."""
from __future__ import annotations

import threading
import time
from dataclasses import dataclass
from typing import Any, Optional, Tuple


@dataclass
class CacheEntry:
    value: Any
    created_at: float
    expires_at: float
    source: str = "live"


class TTLCache:
    def __init__(self, max_items: int = 2048) -> None:
        self._store: dict[str, CacheEntry] = {}
        self._lock = threading.RLock()
        self._max_items = max_items

    def get(self, key: str) -> Optional[CacheEntry]:
        now = time.time()
        with self._lock:
            entry = self._store.get(key)
            if entry and entry.expires_at > now:
                return entry
            return None

    def get_stale(self, key: str) -> Optional[CacheEntry]:
        with self._lock:
            return self._store.get(key)

    def set(self, key: str, value: Any, ttl: float, source: str = "live") -> CacheEntry:
        now = time.time()
        entry = CacheEntry(
            value=value,
            created_at=now,
            expires_at=now + max(1.0, ttl),
            source=source,
        )
        with self._lock:
            if len(self._store) >= self._max_items:
                # Evict oldest 10%
                oldest = sorted(self._store.items(), key=lambda kv: kv[1].created_at)[
                    : max(1, self._max_items // 10)
                ]
                for old_key, _ in oldest:
                    self._store.pop(old_key, None)
            self._store[key] = entry
        return entry

    def get_or_stale_meta(self, key: str) -> Tuple[Optional[Any], bool, Optional[float], str]:
        """Returns (value, is_fresh, created_at, source)."""
        now = time.time()
        with self._lock:
            entry = self._store.get(key)
            if not entry:
                return None, False, None, ""
            return entry.value, entry.expires_at > now, entry.created_at, entry.source


cache = TTLCache()
