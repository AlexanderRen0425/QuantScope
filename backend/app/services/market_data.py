"""Multi-source market data layer (Sina Finance, Tencent Finance + optional keyed APIs + fallback)."""
from __future__ import annotations

import hashlib
import json
import math
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional, Tuple

import httpx
import numpy as np
import pandas as pd

from urllib.parse import quote as url_quote

from ..cache import cache
from ..config import settings
from ..universe import A_SHARES, INDICES, SYMBOL_MAP, US_STOCKS, get_symbol_info, register_dynamic_symbol

DEFAULT_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
    "Referer": "https://finance.sina.com.cn",
}


def _now_str() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def _safe_float(val: Any, default: float = 0.0) -> float:
    try:
        if val is None or val == "" or val == "--":
            return default
        f = float(val)
        return f if math.isfinite(f) else default
    except (ValueError, TypeError):
        return default


def _deterministic_seed(key: str) -> int:
    return int(hashlib.md5(key.encode("utf-8")).hexdigest()[:8], 16)


def _fallback_quote(info: Dict[str, Any]) -> Dict[str, Any]:
    seed = _deterministic_seed(info["symbol"])
    rng = np.random.default_rng(seed)
    base = float(info.get("base_price", 100.0))
    pct = round(float(rng.uniform(-2.6, 2.8)), 2)
    price = round(base * (1.0 + pct / 100.0), 2)
    change = round(price - base, 2)
    return {
        "symbol": info["symbol"],
        "name": info["name"],
        "market": info["market"],
        "sector": info.get("sector", info["market"]),
        "price": price,
        "prev_close": base,
        "open": round(base * (1.0 + float(rng.uniform(-0.008, 0.008))), 2),
        "high": round(max(price, base) * 1.012, 2),
        "low": round(min(price, base) * 0.988, 2),
        "change": change,
        "pct_change": pct,
        "volume": int(rng.integers(50000, 1200000)),
        "amount": round(float(rng.uniform(2.5, 45.0)) * 1e8, 2),
        "turnover_rate": round(float(rng.uniform(0.4, 4.5)), 2),
        "pe": float(info.get("pe", 0.0)),
        "pb": float(info.get("pb", 0.0)),
        "market_cap": float(info.get("cap", 0.0)),
        "unit": info.get("unit", "元"),
        "bids": [],
        "asks": [],
        "timestamp": _now_str(),
        "source": "fallback",
    }


def _fallback_kline(symbol: str, count: int = 250, period: str = "day") -> List[Dict[str, Any]]:
    info = get_symbol_info(symbol) or {"symbol": symbol, "base_price": 100.0}
    base = float(info.get("base_price", 100.0))
    rng = np.random.default_rng(_deterministic_seed(f"{symbol}_{period}"))
    step_days = 1 if period == "day" else (7 if period == "week" else 30)
    today = datetime.now().date()
    dates = []
    cur = today
    while len(dates) < count:
        if step_days == 1:
            if cur.weekday() < 5:
                dates.append(cur)
            cur -= timedelta(days=1)
        else:
            dates.append(cur)
            cur -= timedelta(days=step_days)
    dates.reverse()

    rets = rng.normal(0.0004, 0.019 if period == "day" else 0.038, size=count)
    prices = base * np.exp(np.cumsum(rets))
    # Scale so last close sits near base_price
    if prices[-1] > 0:
        prices = prices * (base / prices[-1])

    bars: List[Dict[str, Any]] = []
    for i, d in enumerate(dates):
        c = float(prices[i])
        prev = float(prices[i - 1]) if i > 0 else c
        o = prev * (1.0 + float(rng.uniform(-0.008, 0.008)))
        h = max(o, c) * (1.0 + float(rng.uniform(0.002, 0.018)))
        l = min(o, c) * (1.0 - float(rng.uniform(0.002, 0.018)))
        vol = int(rng.integers(80000, 950000))
        bars.append({
            "date": d.strftime("%Y-%m-%d"),
            "open": round(o, 3),
            "high": round(h, 3),
            "low": round(l, 3),
            "close": round(c, 3),
            "volume": vol,
        })
    return bars


def _parse_tencent_a(line: str, info: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    m = re.search(r'"(.*)"', line)
    if not m or not m.group(1):
        return None
    parts = m.group(1).split("~")
    if len(parts) < 40:
        return None
    price = _safe_float(parts[3])
    prev_close = _safe_float(parts[4])
    if price <= 0:
        price = prev_close
    if price <= 0:
        return None
    change = _safe_float(parts[31], price - prev_close)
    pct = _safe_float(parts[32], ((price - prev_close) / prev_close * 100.0) if prev_close > 0 else 0.0)
    bids = []
    asks = []
    for lvl in range(5):
        bp = _safe_float(parts[9 + lvl * 2])
        bv = int(_safe_float(parts[10 + lvl * 2]))
        if bp > 0:
            bids.append({"price": bp, "volume": bv})
        ap = _safe_float(parts[19 + lvl * 2])
        av = int(_safe_float(parts[20 + lvl * 2]))
        if ap > 0:
            asks.append({"price": ap, "volume": av})

    ts_raw = parts[30] if len(parts) > 30 else ""
    ts = (
        f"{ts_raw[:4]}-{ts_raw[4:6]}-{ts_raw[6:8]} {ts_raw[8:10]}:{ts_raw[10:12]}:{ts_raw[12:14]}"
        if len(ts_raw) >= 14
        else _now_str()
    )
    pe = _safe_float(parts[39], float(info.get("pe", 0.0)))
    pb = _safe_float(parts[46], float(info.get("pb", 0.0))) if len(parts) > 46 else float(info.get("pb", 0.0))
    mcap = _safe_float(parts[45], float(info.get("cap", 0.0))) if len(parts) > 45 else float(info.get("cap", 0.0))
    amount_wan = _safe_float(parts[37])
    real_name = parts[1].strip() if len(parts) > 1 and parts[1].strip() else info["name"]
    if info["symbol"] not in SYMBOL_MAP and real_name and real_name != info["symbol"].upper():
        register_dynamic_symbol(info["symbol"], real_name, info["market"], info.get("sector", "A股"))
    return {
        "symbol": info["symbol"],
        "name": info["name"] if info["symbol"] in SYMBOL_MAP else real_name,
        "market": info["market"],
        "sector": info.get("sector", "A股"),
        "price": round(price, 3),
        "prev_close": round(prev_close, 3),
        "open": round(_safe_float(parts[5], price), 3),
        "high": round(_safe_float(parts[33], price), 3),
        "low": round(_safe_float(parts[34], price), 3),
        "change": round(change, 3),
        "pct_change": round(pct, 2),
        "volume": int(_safe_float(parts[6])),
        "amount": round(amount_wan * 10000.0, 2),
        "turnover_rate": round(_safe_float(parts[38]), 2),
        "pe": round(pe, 2),
        "pb": round(pb, 2),
        "market_cap": round(mcap, 2),
        "unit": info.get("unit", "元"),
        "bids": bids,
        "asks": asks,
        "timestamp": ts,
        "source": "tencent",
    }


def _parse_sina_us(line: str, info: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    m = re.search(r'"(.*)"', line)
    if not m or not m.group(1):
        return None
    parts = m.group(1).split(",")
    if len(parts) < 12:
        return None
    price = _safe_float(parts[1])
    if price <= 0:
        return None
    pct = _safe_float(parts[2])
    change = _safe_float(parts[4])
    prev_close = _safe_float(parts[26], price - change) if len(parts) > 26 else (price - change)
    mcap_usd = _safe_float(parts[12]) / 1e8 if len(parts) > 12 and _safe_float(parts[12]) > 0 else float(info.get("cap", 0.0))
    pe = _safe_float(parts[14], float(info.get("pe", 0.0))) if len(parts) > 14 else float(info.get("pe", 0.0))
    vol = int(_safe_float(parts[10]))
    return {
        "symbol": info["symbol"],
        "name": info["name"] if info["name"] != info["symbol"].replace("us.", "") else (parts[0] or info["name"]),
        "market": "美股",
        "sector": info.get("sector", "美股"),
        "price": round(price, 3),
        "prev_close": round(prev_close, 3),
        "open": round(_safe_float(parts[5], price), 3),
        "high": round(_safe_float(parts[6], price), 3),
        "low": round(_safe_float(parts[7], price), 3),
        "change": round(change, 3),
        "pct_change": round(pct, 2),
        "volume": vol,
        "amount": round(vol * price, 2),
        "turnover_rate": round(float(info.get("turnover_rate", 0.0)), 2),
        "pe": round(pe, 2),
        "pb": round(float(info.get("pb", 0.0)), 2),
        "market_cap": round(mcap_usd, 2),
        "unit": info.get("unit", "美元"),
        "bids": [],
        "asks": [],
        "timestamp": parts[3] if parts[3] else _now_str(),
        "source": "sina",
    }


def _parse_sina_commodity(line: str, info: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    m = re.search(r'"(.*)"', line)
    if not m or not m.group(1):
        return None
    parts = m.group(1).split(",")
    if len(parts) < 10:
        return None
    price = _safe_float(parts[0])
    prev_close = _safe_float(parts[7])
    if price <= 0:
        price = prev_close
    if price <= 0:
        return None
    change = price - prev_close if prev_close > 0 else 0.0
    pct = (change / prev_close * 100.0) if prev_close > 0 else 0.0
    date_part = parts[12] if len(parts) > 12 and parts[12] else datetime.now().strftime("%Y-%m-%d")
    time_part = parts[6] if len(parts) > 6 and parts[6] else datetime.now().strftime("%H:%M:%S")
    return {
        "symbol": info["symbol"],
        "name": info["name"],
        "market": "大宗商品",
        "sector": "大宗商品",
        "price": round(price, 3),
        "prev_close": round(prev_close, 3),
        "open": round(_safe_float(parts[8], price), 3),
        "high": round(_safe_float(parts[4], price), 3),
        "low": round(_safe_float(parts[5], price), 3),
        "change": round(change, 3),
        "pct_change": round(pct, 2),
        "volume": int(_safe_float(parts[9])),
        "amount": 0.0,
        "turnover_rate": 0.0,
        "pe": 0.0,
        "pb": 0.0,
        "market_cap": 0.0,
        "unit": info.get("unit", "美元"),
        "bids": [{"price": _safe_float(parts[2]), "volume": int(_safe_float(parts[10]))}] if _safe_float(parts[2]) > 0 else [],
        "asks": [{"price": _safe_float(parts[3]), "volume": int(_safe_float(parts[11]))}] if _safe_float(parts[3]) > 0 else [],
        "timestamp": f"{date_part} {time_part}",
        "source": "sina",
    }


def _parse_sina_global_index(line: str, info: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    m = re.search(r'"(.*)"', line)
    if not m or not m.group(1):
        return None
    parts = m.group(1).split(",")
    if len(parts) < 10:
        return None
    price = _safe_float(parts[1])
    if price <= 0:
        return None
    change = _safe_float(parts[2])
    pct = _safe_float(parts[3])
    prev_close = _safe_float(parts[9], price - change)
    date_part = parts[6] if len(parts) > 6 and parts[6] else datetime.now().strftime("%Y-%m-%d")
    time_part = parts[7] if len(parts) > 7 and parts[7] else datetime.now().strftime("%H:%M:%S")
    return {
        "symbol": info["symbol"],
        "name": info["name"],
        "market": info["market"],
        "sector": info["market"],
        "price": round(price, 2),
        "prev_close": round(prev_close, 2),
        "open": round(_safe_float(parts[8], price), 2),
        "high": round(_safe_float(parts[10], price), 2) if len(parts) > 10 else round(price, 2),
        "low": round(_safe_float(parts[11], price), 2) if len(parts) > 11 else round(price, 2),
        "change": round(change, 2),
        "pct_change": round(pct, 2),
        "volume": 0,
        "amount": 0.0,
        "turnover_rate": 0.0,
        "pe": 0.0,
        "pb": 0.0,
        "market_cap": 0.0,
        "unit": info.get("unit", "点"),
        "bids": [],
        "asks": [],
        "timestamp": f"{date_part} {time_part}",
        "source": "sina",
    }


def fetch_macro_bonds_fx() -> Dict[str, Any]:
    """Fetch China & US Treasury yields (2Y/10Y/30Y), CN-US 10Y spread, DXY, USD/CNH & CN 10Y Bond Futures."""
    cache_key = "macro:bonds_fx"
    cached = cache.get(cache_key)
    if cached:
        return cached.value

    items: List[Dict[str, Any]] = []
    source = "live"

    with httpx.Client(timeout=8.0, headers=DEFAULT_HEADERS, follow_redirects=True) as client:
        # 1. China & US Treasury yields from Eastmoney Datacenter (official ChinaBond / US Treasury daily yields)
        try:
            url = (
                "https://datacenter-web.eastmoney.com/api/data/v1/get?"
                "reportName=RPTA_WEB_TREASURYYIELD&"
                "columns=SOLAR_DATE,EMM00588704,EMM00166466,EMM00166469,EMG00001306,EMG00001310,EMG00001312&"
                "sortColumns=SOLAR_DATE&sortTypes=-1&pageSize=30"
            )
            r = client.get(url)
            if r.status_code == 200:
                rows = r.json().get("result", {}).get("data") or []

                def _extract_yield(col: str):
                    vals = [(row["SOLAR_DATE"][:10], _safe_float(row.get(col), -999.0)) for row in rows if row.get(col) is not None]
                    vals = [(d, v) for d, v in vals if v > -900]
                    if not vals:
                        return None
                    latest_d, latest_v = vals[0]
                    prev_v = vals[1][1] if len(vals) > 1 else latest_v
                    diff = latest_v - prev_v
                    pct = (diff / prev_v * 100.0) if prev_v != 0 else 0.0
                    spark = [round(v, 4) for _, v in reversed(vals[:24])]
                    return latest_d, round(latest_v, 3), round(diff, 4), round(pct, 2), spark

                bond_defs = [
                    ("macro.CN10Y", "中国10年期国债收益率", "EMM00166466", "中债利率"),
                    ("macro.CN2Y", "中国2年期国债收益率", "EMM00588704", "中债利率"),
                    ("macro.CN30Y", "中国30年期国债收益率", "EMM00166469", "中债利率"),
                    ("macro.US10Y", "美国10年期国债收益率", "EMG00001310", "美债利率"),
                    ("macro.US2Y", "美国2年期国债收益率", "EMG00001306", "美债利率"),
                    ("macro.US30Y", "美国30年期国债收益率", "EMG00001312", "美债利率"),
                ]
                extracted_map: Dict[str, Any] = {}
                for sym, name, col, grp in bond_defs:
                    ex = _extract_yield(col)
                    if ex:
                        dt, val, diff, pct, spark = ex
                        extracted_map[sym] = (dt, val, diff, spark)
                        items.append({
                            "symbol": sym,
                            "name": name,
                            "group": grp,
                            "price": val,
                            "change": round(diff * 100.0, 2),  # in BP
                            "pct_change": pct,
                            "unit": "%",
                            "change_unit": "BP",
                            "sparkline": spark,
                            "timestamp": dt,
                            "clickable": False,
                        })

                if "macro.CN10Y" in extracted_map and "macro.US10Y" in extracted_map:
                    cn_dt, cn10, cn_d, cn_sp = extracted_map["macro.CN10Y"]
                    _, us10, us_d, us_sp = extracted_map["macro.US10Y"]
                    spread = round(cn10 - us10, 3)
                    sp_diff_bp = round((cn_d - us_d) * 100.0, 2)
                    n_min = min(len(cn_sp), len(us_sp))
                    sp_spark = [round(cn_sp[-n_min + i] - us_sp[-n_min + i], 3) for i in range(n_min)] if n_min > 1 else []
                    items.append({
                        "symbol": "macro.CNUS10Y",
                        "name": "中美10年期国债利差",
                        "group": "跨国利差",
                        "price": spread,
                        "change": sp_diff_bp,
                        "pct_change": round((cn_d - us_d) * 100.0, 2),
                        "unit": "%",
                        "change_unit": "BP",
                        "sparkline": sp_spark,
                        "timestamp": cn_dt,
                        "clickable": False,
                    })
        except Exception:
            pass

        # 2. DXY, Offshore RMB USD/CNH, and China 10Y Treasury Futures from Sina
        try:
            r_fx = client.get("https://hq.sinajs.cn/list=DINIW,fx_susdcnh,nf_T0")
            if r_fx.status_code == 200:
                for line in r_fx.text.splitlines():
                    m = re.match(r'var hq_str_([a-zA-Z0-9_]+)="(.*)"', line.strip())
                    if not m or not m.group(2):
                        continue
                    code, body = m.group(1), m.group(2)
                    p = body.split(",")
                    if code == "DINIW" and len(p) >= 9:
                        price = _safe_float(p[1])
                        prev_c = _safe_float(p[3], price)
                        chg = price - prev_c
                        pct = (chg / prev_c * 100.0) if prev_c > 0 else 0.0
                        items.append({
                            "symbol": "fx.DXY",
                            "name": "美元指数 (DXY)",
                            "group": "宏观汇率",
                            "price": round(price, 3),
                            "change": round(chg, 3),
                            "pct_change": round(pct, 2),
                            "unit": "点",
                            "change_unit": "",
                            "sparkline": [],
                            "timestamp": f"{p[-1]} {p[0]}",
                            "clickable": False,
                        })
                    elif code == "fx_susdcnh" and len(p) >= 9:
                        price = _safe_float(p[1])
                        prev_c = _safe_float(p[3], price)
                        chg = price - prev_c
                        pct = (chg / prev_c * 100.0) if prev_c > 0 else 0.0
                        items.append({
                            "symbol": "fx.USDCNH",
                            "name": "离岸人民币 (USD/CNH)",
                            "group": "宏观汇率",
                            "price": round(price, 4),
                            "change": round(chg, 4),
                            "pct_change": round(pct, 2),
                            "unit": "",
                            "change_unit": "",
                            "sparkline": [],
                            "timestamp": f"{p[-1]} {p[0]}",
                            "clickable": False,
                        })
                    elif code == "nf_T0" and len(p) >= 15:
                        price = _safe_float(p[3]) or _safe_float(p[0])
                        prev_c = _safe_float(p[13], price)
                        chg = price - prev_c
                        pct = (chg / prev_c * 100.0) if prev_c > 0 else 0.0
                        items.append({
                            "symbol": "fut.T0",
                            "name": "10年期国债期货主连",
                            "group": "国债期货",
                            "price": round(price, 3),
                            "change": round(chg, 3),
                            "pct_change": round(pct, 2),
                            "unit": "元",
                            "change_unit": "",
                            "sparkline": [],
                            "timestamp": _now_str(),
                            "clickable": False,
                        })
        except Exception:
            pass

    if not items:
        source = "fallback"
        items = [
            {"symbol": "macro.CN10Y", "name": "中国10年期国债收益率", "group": "中债利率", "price": 1.55, "change": -0.9, "pct_change": -0.6, "unit": "%", "change_unit": "BP", "sparkline": [1.62, 1.60, 1.58, 1.56, 1.55], "timestamp": _now_str(), "clickable": False},
            {"symbol": "macro.US10Y", "name": "美国10年期国债收益率", "group": "美债利率", "price": 4.95, "change": 2.1, "pct_change": 0.4, "unit": "%", "change_unit": "BP", "sparkline": [4.82, 4.86, 4.90, 4.93, 4.95], "timestamp": _now_str(), "clickable": False},
            {"symbol": "fx.DXY", "name": "美元指数 (DXY)", "group": "宏观汇率", "price": 104.73, "change": -0.21, "pct_change": -0.2, "unit": "点", "change_unit": "", "sparkline": [], "timestamp": _now_str(), "clickable": False},
            {"symbol": "fx.USDCNH", "name": "离岸人民币 (USD/CNH)", "group": "宏观汇率", "price": 6.666, "change": 0.001, "pct_change": 0.02, "unit": "", "change_unit": "", "sparkline": [], "timestamp": _now_str(), "clickable": False},
        ]

    payload = {"items": items, "source": source, "updated_at": _now_str()}
    cache.set(cache_key, payload, ttl=120, source=source)
    return payload


def fetch_quotes_batch(symbols: List[str]) -> Tuple[Dict[str, Dict[str, Any]], str]:
    """Fetch real-time quotes for a mixed list of A-share, HK, Global, US, and Commodity symbols."""
    uniq = list(dict.fromkeys(symbols))
    cache_key = "quotes:" + hashlib.md5(",".join(sorted(uniq)).encode()).hexdigest()
    cached = cache.get(cache_key)
    if cached:
        return cached.value, cached.source

    tc_infos = []
    sina_infos = []
    for sym in uniq:
        info = get_symbol_info(sym)
        if not info:
            continue
        if info["market"] == "A股" or info["symbol"].startswith("hk."):
            tc_infos.append(info)
        else:
            sina_infos.append(info)

    result: Dict[str, Dict[str, Any]] = {}
    live_hits = 0

    with httpx.Client(timeout=8.0, headers=DEFAULT_HEADERS, follow_redirects=True) as client:
        # 1. Fetch A-shares & HK indices in batches via Tencent Finance
        if tc_infos:
            for i in range(0, len(tc_infos), 40):
                chunk = tc_infos[i : i + 40]
                q_str = ",".join(c["tencent"] for c in chunk)
                by_tc = {c["tencent"]: c for c in chunk}
                try:
                    resp = client.get(f"https://qt.gtimg.cn/q={q_str}")
                    if resp.status_code == 200:
                        for line in resp.text.splitlines():
                            m = re.match(r"v_([a-zA-Z0-9_]+)=", line.strip())
                            if m and m.group(1) in by_tc:
                                parsed = _parse_tencent_a(line, by_tc[m.group(1)])
                                if parsed:
                                    result[parsed["symbol"]] = parsed
                                    live_hits += 1
                except Exception:
                    pass

        # 2. Fetch US, Global (znb_*) & Commodities (hf_*) via Sina Finance
        if sina_infos:
            for i in range(0, len(sina_infos), 40):
                chunk = sina_infos[i : i + 40]
                q_str = ",".join(c["sina"] for c in chunk)
                by_sina = {c["sina"]: c for c in chunk}
                try:
                    resp = client.get(f"https://hq.sinajs.cn/list={q_str}")
                    if resp.status_code == 200:
                        for line in resp.text.splitlines():
                            m = re.match(r"var hq_str_([a-zA-Z0-9_]+)=", line.strip())
                            if m and m.group(1) in by_sina:
                                info = by_sina[m.group(1)]
                                if info["market"] == "美股":
                                    parsed = _parse_sina_us(line, info)
                                elif info["sina"].startswith("znb_"):
                                    parsed = _parse_sina_global_index(line, info)
                                else:
                                    parsed = _parse_sina_commodity(line, info)
                                if parsed:
                                    result[parsed["symbol"]] = parsed
                                    live_hits += 1
                except Exception:
                    pass

    # Optional stale cache or fallback fill for any missing symbol
    stale = cache.get_stale(cache_key)
    stale_map = stale.value if stale and isinstance(stale.value, dict) else {}

    for sym in uniq:
        if sym not in result:
            if sym in stale_map:
                item = dict(stale_map[sym])
                item["source"] = "stale_cache"
                result[sym] = item
            else:
                info = get_symbol_info(sym)
                if info:
                    result[sym] = _fallback_quote(info)

    source = "live" if live_hits > 0 else ("stale_cache" if stale else "fallback")
    cache.set(cache_key, result, ttl=settings.cache_ttl_realtime, source=source)
    return result, source


def _resample_bars(bars: List[Dict[str, Any]], period: str) -> List[Dict[str, Any]]:
    if period == "day" or not bars:
        return bars
    df = pd.DataFrame(bars)
    df["dt"] = pd.to_datetime(df["date"])
    df = df.set_index("dt")
    rule = "W-FRI" if period == "week" else "ME"
    agg = df.resample(rule).agg(
        {"open": "first", "high": "max", "low": "min", "close": "last", "volume": "sum"}
    ).dropna(subset=["close"])
    out = []
    for dt, row in agg.iterrows():
        out.append({
            "date": dt.strftime("%Y-%m-%d"),
            "open": round(float(row["open"]), 3),
            "high": round(float(row["high"]), 3),
            "low": round(float(row["low"]), 3),
            "close": round(float(row["close"]), 3),
            "volume": int(row["volume"]),
        })
    return out


def fetch_kline(
    symbol: str,
    period: str = "day",
    limit: int = 260,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
) -> Tuple[List[Dict[str, Any]], str]:
    """Fetch OHLCV K-line bars for A-share, US stock/index, or Commodity."""
    info = get_symbol_info(symbol)
    if not info:
        raise ValueError(f"Unsupported symbol: {symbol}")

    norm_sym = info["symbol"]
    fetch_count = (max(limit, 1300) if limit > 640 else max(limit, 500)) if period == "day" else max(limit, 500)
    cache_key = f"kline:{norm_sym}:{period}:{fetch_count}"
    cached = cache.get(cache_key)
    bars: List[Dict[str, Any]] = []
    source = "live"

    if cached:
        bars, source = cached.value, cached.source
    else:
        with httpx.Client(timeout=10.0, headers=DEFAULT_HEADERS, follow_redirects=True) as client:
            if info["market"] == "A股" or info["symbol"].startswith("hk."):
                bars, source = _fetch_a_kline(client, info, period, fetch_count)
            elif info["market"] == "美股":
                bars, source = _fetch_us_kline(client, info, period, fetch_count)
            elif info["market"] == "大宗商品":
                bars, source = _fetch_commodity_kline(client, info, period, fetch_count)
            else:
                bars, source = [], "fallback"

        if not bars:
            stale = cache.get_stale(cache_key)
            if stale and stale.value:
                bars, source = stale.value, "stale_cache"
            else:
                bars = _fallback_kline(norm_sym, max(limit, 360), "day" if period.startswith("m") else period)
                source = "fallback"

        ttl = 60 if period.startswith("m") else settings.cache_ttl_kline
        cache.set(cache_key, bars, ttl=ttl, source=source)

    filtered = bars
    if start_date:
        filtered = [b for b in filtered if b["date"][:10] >= start_date]
    if end_date:
        filtered = [b for b in filtered if b["date"][:10] <= end_date]
    if limit and len(filtered) > limit and not (start_date and end_date):
        filtered = filtered[-limit:]
    return filtered, source


def _fetch_a_kline(client: httpx.Client, info: Dict[str, Any], period: str, count: int) -> Tuple[List[Dict[str, Any]], str]:
    code = info["tencent"]
    if period in ("m5", "m15", "m60"):
        scale = period[1:]
        try:
            url = (
                "https://money.finance.sina.com.cn/quotes_service/api/json_v2.php/"
                f"CN_MarketData.getKLineData?symbol={code}&scale={scale}&ma=no&datalen={min(count, 240)}"
            )
            r = client.get(url)
            if r.status_code == 200 and r.text.strip().startswith("["):
                arr = json.loads(r.text)
                bars = [
                    {
                        "date": row["day"],
                        "open": round(_safe_float(row["open"]), 3),
                        "high": round(_safe_float(row["high"]), 3),
                        "low": round(_safe_float(row["low"]), 3),
                        "close": round(_safe_float(row["close"]), 3),
                        "volume": int(_safe_float(row["volume"])),
                    }
                    for row in arr
                    if _safe_float(row.get("close")) > 0
                ]
                if bars:
                    return bars, "sina"
        except Exception:
            pass
        return [], "fallback"

    tc_period = period if period in ("day", "week", "month") else "day"

    def _parse_tc_rows(raw_rows: List[Any]) -> List[Dict[str, Any]]:
        out: List[Dict[str, Any]] = []
        for row in raw_rows:
            if len(row) >= 6:
                out.append({
                    "date": str(row[0])[:10],
                    "open": round(_safe_float(row[1]), 3),
                    "close": round(_safe_float(row[2]), 3),
                    "high": round(_safe_float(row[3]), 3),
                    "low": round(_safe_float(row[4]), 3),
                    "volume": int(_safe_float(row[5])),
                })
        return out

    # For multi-year daily K-lines (>640 bars), fetch 3-year date chunks concurrently (up to ~10 years)
    if tc_period == "day" and count > 640:
        cur_year = datetime.now().year
        years_needed = min(11, max(4, (count // 235) + 1))
        start_year = cur_year - years_needed + 1
        ranges: List[Tuple[str, str]] = []
        y = start_year
        while y <= cur_year:
            y_end = min(cur_year, y + 2)
            ranges.append((f"{y}-01-01", f"{y_end}-12-31"))
            y = y_end + 1

        def _fetch_chunk(rng: Tuple[str, str]) -> List[Dict[str, Any]]:
            s_d, e_d = rng
            try:
                url = f"https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param={code},day,{s_d},{e_d},800,qfq"
                with httpx.Client(timeout=9.0, headers=DEFAULT_HEADERS, follow_redirects=True) as c2:
                    r = c2.get(url)
                if r.status_code == 200:
                    payload = r.json().get("data", {}).get(code, {})
                    raw = payload.get("qfqday") or payload.get("day") or []
                    return _parse_tc_rows(raw)
            except Exception:
                pass
            return []

        merged_map: Dict[str, Dict[str, Any]] = {}
        with ThreadPoolExecutor(max_workers=min(4, len(ranges))) as pool:
            for chunk_bars in pool.map(_fetch_chunk, ranges):
                for b in chunk_bars:
                    merged_map[b["date"]] = b
        if merged_map:
            bars = [merged_map[d] for d in sorted(merged_map.keys())][-count:]
            return bars, "tencent"

    try:
        url = f"https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param={code},{tc_period},,,{min(count, 800)},qfq"
        r = client.get(url)
        if r.status_code == 200:
            payload = r.json().get("data", {}).get(code, {})
            raw = payload.get(f"qfq{tc_period}") or payload.get(tc_period) or []
            bars = _parse_tc_rows(raw)
            if bars:
                return bars, "tencent"
    except Exception:
        pass
    return [], "fallback"


def _fetch_us_kline(client: httpx.Client, info: Dict[str, Any], period: str, count: int) -> Tuple[List[Dict[str, Any]], str]:
    ticker = info["symbol"].replace("us.", "").upper()
    # Sina US Daily K-line (works for stocks like AAPL, NVDA, BABA, and indices via .DJI/.IXIC/.INX)
    sina_ticker = f".{ticker}" if ticker in ("DJI", "IXIC", "INX") else ticker
    try:
        url = (
            "https://stock.finance.sina.com.cn/usstock/api/jsonp_v2.php/var%20_data=/"
            f"US_MinKService.getDailyK?symbol={sina_ticker}&___qn=3"
        )
        r = client.get(url)
        if r.status_code == 200 and "_data=(" in r.text:
            body = r.text.split("_data=(", 1)[1].rsplit(")", 1)[0]
            arr = json.loads(body)
            daily = []
            for row in arr[-(count * 4 if period != "day" else count) :]:
                c = _safe_float(row.get("c"))
                if c > 0:
                    daily.append({
                        "date": str(row["d"])[:10],
                        "open": round(_safe_float(row.get("o"), c), 3),
                        "high": round(_safe_float(row.get("h"), c), 3),
                        "low": round(_safe_float(row.get("l"), c), 3),
                        "close": round(c, 3),
                        "volume": int(_safe_float(row.get("v"))),
                    })
            if daily:
                if period in ("week", "month"):
                    return _resample_bars(daily, period)[-count:], "sina"
                return daily[-count:], "sina"
    except Exception:
        pass
    return [], "fallback"


def _fetch_commodity_kline(client: httpx.Client, info: Dict[str, Any], period: str, count: int) -> Tuple[List[Dict[str, Any]], str]:
    sina_hist = info.get("sina_hist") or info["symbol"].replace("cmd.", "")
    try:
        url = (
            "https://stock2.finance.sina.com.cn/futures/api/jsonp.php/var%20_data=/"
            f"GlobalFuturesService.getGlobalFuturesDailyKLine?symbol={sina_hist}"
        )
        r = client.get(url)
        if r.status_code == 200 and "_data=(" in r.text:
            body = r.text.split("_data=(", 1)[1].rsplit(")", 1)[0]
            arr = json.loads(body)
            daily = []
            for row in arr[-(count * 4 if period != "day" else count) :]:
                c = _safe_float(row.get("close"))
                if c > 0:
                    daily.append({
                        "date": str(row["date"])[:10],
                        "open": round(_safe_float(row.get("open"), c), 3),
                        "high": round(_safe_float(row.get("high"), c), 3),
                        "low": round(_safe_float(row.get("low"), c), 3),
                        "close": round(c, 3),
                        "volume": int(_safe_float(row.get("volume"))),
                    })
            if daily:
                if period in ("week", "month"):
                    return _resample_bars(daily, period)[-count:], "sina"
                return daily[-count:], "sina"
    except Exception:
        pass
    return [], "fallback"


def fetch_intraday(symbol: str) -> Dict[str, Any]:
    """Fetch intraday time-sharing (分时) series."""
    info = get_symbol_info(symbol)
    if not info:
        raise ValueError(f"Unsupported symbol: {symbol}")

    norm_sym = info["symbol"]
    cache_key = f"intraday:{norm_sym}"
    cached = cache.get(cache_key)
    if cached:
        return cached.value

    quotes, _ = fetch_quotes_batch([norm_sym])
    q = quotes.get(norm_sym) or _fallback_quote(info)
    prev_close = float(q["prev_close"] or q["price"])
    points: List[Dict[str, Any]] = []
    source = "tencent"

    if info["market"] == "A股":
        try:
            with httpx.Client(timeout=8.0, headers=DEFAULT_HEADERS) as client:
                r = client.get(f"https://web.ifzq.gtimg.cn/appstock/app/minute/query?code={info['tencent']}")
                if r.status_code == 200:
                    raw = r.json().get("data", {}).get(info["tencent"], {}).get("data", {}).get("data", [])
                    cum_vol = 0
                    cum_amt = 0.0
                    prev_cum_vol = 0
                    for row in raw:
                        parts = row.split(" ")
                        if len(parts) >= 4:
                            hhmm = parts[0]
                            t_str = f"{hhmm[:2]}:{hhmm[2:4]}" if len(hhmm) == 4 else hhmm
                            p = _safe_float(parts[1])
                            v_cum = int(_safe_float(parts[2]))
                            amt_cum = _safe_float(parts[3])
                            bar_vol = max(0, v_cum - prev_cum_vol)
                            prev_cum_vol = v_cum
                            cum_vol = v_cum
                            cum_amt = amt_cum
                            avg_p = (cum_amt / (cum_vol * 100.0)) if cum_vol > 0 and cum_amt > 0 else p
                            # Sanity guard for indices where unit differs
                            if avg_p <= 0 or avg_p > p * 2.5 or avg_p < p * 0.4:
                                avg_p = (p + prev_close) / 2.0
                            points.append({
                                "time": t_str,
                                "price": round(p, 3),
                                "avg_price": round(avg_p, 3),
                                "volume": bar_vol,
                            })
        except Exception:
            pass

    if not points:
        # Synthesize realistic intraday path anchored strictly to live open/high/low/price
        source = "derived"
        o = float(q["open"] or prev_close)
        c = float(q["price"])
        h = max(o, c, float(q["high"] or c))
        l = min(o, c, float(q["low"] or c))
        rng = np.random.default_rng(_deterministic_seed(f"intra_{norm_sym}_{q['timestamp'][:10]}"))
        steps = 60
        bridge = np.linspace(o, c, steps)
        noise = rng.normal(0, max(abs(h - l) * 0.12, c * 0.0015), size=steps)
        noise[0] = 0.0
        noise[-1] = 0.0
        series = np.clip(bridge + noise, l, h)
        running_sum = 0.0
        base_t = datetime(2026, 1, 1, 9, 30)
        for i in range(steps):
            p = float(series[i])
            running_sum += p
            t = base_t + timedelta(minutes=i * 4)
            points.append({
                "time": t.strftime("%H:%M"),
                "price": round(p, 3),
                "avg_price": round(running_sum / (i + 1), 3),
                "volume": int(rng.integers(500, 8000)),
            })

    payload = {
        "symbol": norm_sym,
        "name": q["name"],
        "prev_close": prev_close,
        "points": points,
        "source": source,
        "updated_at": q["timestamp"],
    }
    cache.set(cache_key, payload, ttl=30, source=source)
    return payload


def fetch_sparklines(symbols: List[str], points: int = 24) -> Dict[str, List[float]]:
    """Return compact recent close arrays for dashboard sparklines (fetched concurrently)."""
    def _one(sym: str) -> Tuple[str, List[float]]:
        try:
            bars, _ = fetch_kline(sym, period="day", limit=points)
            return sym, [round(float(b["close"]), 3) for b in bars[-points:]]
        except Exception:
            return sym, []

    out: Dict[str, List[float]] = {}
    with ThreadPoolExecutor(max_workers=8) as pool:
        for sym, arr in pool.map(_one, symbols):
            out[sym] = arr
    return out


def search_symbols(query: str, limit: int = 20) -> List[Dict[str, Any]]:
    """Full-market search covering ALL 5,400+ A-shares (SH/SZ/BJ), ETFs, indices, US stocks & commodities."""
    raw_q = query.strip()
    q = raw_q.lower()
    if not q:
        defaults = ["sh600519", "sz300750", "sh000001", "us.AAPL", "us.NVDA", "us.TSLA", "cmd.GC", "cmd.CL"]
        return [
            {
                "symbol": s,
                "name": SYMBOL_MAP[s]["name"],
                "market": SYMBOL_MAP[s]["market"],
                "sector": SYMBOL_MAP[s].get("sector", ""),
            }
            for s in defaults
            if s in SYMBOL_MAP
        ]

    cache_key = f"search:{q}"
    cached = cache.get(cache_key)
    if cached:
        return cached.value[:limit]

    matches: List[Dict[str, Any]] = []
    seen: set[str] = set()

    def _add(sym: str, name: str, market: str, sector: str) -> None:
        if not sym or sym in seen:
            return
        seen.add(sym)
        matches.append({"symbol": sym, "name": name, "market": market, "sector": sector})

    # 1. Local curated matches first (indices, commodities, core A/US leaders)
    for sym, info in SYMBOL_MAP.items():
        if q in sym.lower() or q in info["name"].lower() or q in info.get("sector", "").lower():
            _add(sym, info["name"], info["market"], info.get("sector", ""))

    # 2. Live Sina Full-Market Suggest API (ALL A-shares SH/SZ/BJ + ETFs + US stocks; Chinese/code/pinyin)
    try:
        encoded = url_quote(raw_q, safe="")
        url = f"https://suggest3.sinajs.cn/suggest/type=11,12,13,14,15,203,41&key={encoded}"
        with httpx.Client(timeout=5.0, headers=DEFAULT_HEADERS) as client:
            r = client.get(url)
            if r.status_code == 200:
                m = re.search(r'"(.*)"', r.text)
                if m and m.group(1):
                    for item in m.group(1).split(";"):
                        parts = item.split(",")
                        if len(parts) < 5:
                            continue
                        t_code = parts[1].strip()
                        raw_code = parts[2].strip()
                        full_code = parts[3].strip().lower()
                        cn_name = parts[4].strip() or parts[0].strip()

                        # A-share (11), Index (15), ETF (203/13/14)
                        if t_code in ("11", "15", "203", "13", "14") and full_code.startswith(("sh", "sz", "bj")) and len(full_code) == 8:
                            sec = "北交所" if full_code.startswith("bj") else ("ETF/基金" if t_code in ("203", "13", "14") else ("指数" if t_code == "15" else "A股"))
                            register_dynamic_symbol(full_code, cn_name, "A股", sec)
                            _add(full_code, cn_name, "A股", sec)
                        # US stocks (41)
                        elif t_code == "41" and raw_code.isascii() and raw_code.isalpha() and 1 <= len(raw_code) <= 5:
                            us_sym = f"us.{raw_code.upper()}"
                            register_dynamic_symbol(us_sym, cn_name, "美股", "美股")
                            _add(us_sym, cn_name, "美股", "美股")
                        if len(matches) >= limit:
                            break
    except Exception:
        pass

    # 3. Tencent Smartbox fallback if Sina returned no additional A-share hits
    if len(matches) < 3:
        try:
            encoded = url_quote(raw_q, safe="")
            with httpx.Client(timeout=5.0, headers=DEFAULT_HEADERS) as client:
                r = client.get(f"https://smartbox.gtimg.cn/s3/?v=2&q={encoded}&t=all")
                if r.status_code == 200:
                    m = re.search(r'"(.*)"', r.text)
                    if m and m.group(1) and m.group(1) != "N":
                        for row in m.group(1).split("^"):
                            parts = row.split("~")
                            if len(parts) >= 4:
                                mkt, code, raw_name = parts[0].lower(), parts[1], parts[2]
                                try:
                                    cn_name = raw_name.encode("utf-8").decode("unicode_escape")
                                except Exception:
                                    cn_name = raw_name
                                if mkt in ("sh", "sz", "bj") and len(code) == 6 and code.isdigit():
                                    sym = f"{mkt}{code}"
                                    register_dynamic_symbol(sym, cn_name, "A股", "A股")
                                    _add(sym, cn_name, "A股", "A股")
                                elif mkt == "us" and code.split(".")[0].isalpha():
                                    ticker = code.split(".")[0].upper()
                                    sym = f"us.{ticker}"
                                    register_dynamic_symbol(sym, cn_name, "美股", "美股")
                                    _add(sym, cn_name, "美股", "美股")
        except Exception:
            pass

    # 4. Direct on-demand fallback for exact 6-digit code or US ticker
    if not matches:
        dyn = get_symbol_info(raw_q)
        if dyn:
            _add(dyn["symbol"], f"{dyn['name']}（按需查询）", dyn["market"], dyn.get("sector", ""))

    # Prioritize A-share exact/live results before overseas ADR clutter when searching Chinese
    matches.sort(
        key=lambda x: (
            0 if x["market"] == "A股" else (1 if x["market"] == "大宗商品" else 2),
            0 if q in x["symbol"].lower() or x["name"].lower().startswith(q) else 1,
        )
    )
    cache.set(cache_key, matches, ttl=300, source="live")
    return matches[:limit]


def get_api_key_status() -> Dict[str, bool]:
    return {
        "ashare_api": bool(settings.ashare_api_key),
        "qos_api": bool(settings.qos_api_key),
        "narwhal_api": bool(settings.narwhal_api_key),
    }
