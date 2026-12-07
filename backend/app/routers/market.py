"""Market Dashboard API endpoints (overview, indices, sparklines, heatmap, rankings, search)."""
from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List

from fastapi import APIRouter, Query

from ..cache import cache
from ..universe import A_SHARES, INDICES, US_STOCKS
from ..services.market_data import (
    fetch_macro_bonds_fx,
    fetch_quotes_batch,
    fetch_sparklines,
    get_api_key_status,
    search_symbols,
)

router = APIRouter(prefix="/api/market", tags=["market"])


@router.get("/overview")
def market_overview() -> Dict[str, Any]:
    """Return index cards with sparklines, global treemap, and A/US/Commodity rankings."""
    idx_syms = [x["symbol"] for x in INDICES]
    a_syms = [x["symbol"] for x in A_SHARES]
    us_syms = [x["symbol"] for x in US_STOCKS]

    quotes, source = fetch_quotes_batch(idx_syms + a_syms + us_syms)

    # Sparklines cached for 15 minutes to keep overview blazing fast
    spark_entry = cache.get("overview:sparklines")
    if spark_entry:
        sparklines = spark_entry.value
    else:
        sparklines = fetch_sparklines(idx_syms, points=24)
        cache.set("overview:sparklines", sparklines, ttl=900, source="live")

    def _enrich_index(sym: str) -> Dict[str, Any]:
        q = dict(quotes[sym])
        q["sparkline"] = sparklines.get(sym, [])
        return q

    a_indices = [_enrich_index(x["symbol"]) for x in INDICES if x["market"] == "A股" and x["symbol"] in quotes]
    us_indices = [_enrich_index(x["symbol"]) for x in INDICES if x["market"] == "美股" and x["symbol"] in quotes]
    global_indices = [_enrich_index(x["symbol"]) for x in INDICES if x["market"] == "全球指数" and x["symbol"] in quotes]
    commodities = [_enrich_index(x["symbol"]) for x in INDICES if x["market"] == "大宗商品" and x["symbol"] in quotes]
    bonds_macro = fetch_macro_bonds_fx()

    a_list = [quotes[s] for s in a_syms if s in quotes]
    us_list = [quotes[s] for s in us_syms if s in quotes]

    # Global Market Treemap structure grouped by market & sector
    treemap = [
        {
            "name": "A股核心龙头",
            "children": [
                {
                    "name": q["name"],
                    "symbol": q["symbol"],
                    "sector": q["sector"],
                    "value": max(100.0, float(q.get("market_cap") or 500.0)),
                    "pct_change": q["pct_change"],
                    "price": q["price"],
                }
                for q in a_list[:24]
            ],
        },
        {
            "name": "美股及热门中概",
            "children": [
                {
                    "name": q["name"],
                    "symbol": q["symbol"],
                    "sector": q["sector"],
                    "value": max(80.0, float(q.get("market_cap") or 300.0) * 0.45),
                    "pct_change": q["pct_change"],
                    "price": q["price"],
                }
                for q in us_list[:18]
            ],
        },
        {
            "name": "大宗商品",
            "children": [
                {
                    "name": q["name"],
                    "symbol": q["symbol"],
                    "sector": "大宗商品",
                    "value": 1800.0,
                    "pct_change": q["pct_change"],
                    "price": q["price"],
                }
                for q in commodities
            ],
        },
    ]

    # Rankings (Gainers, Losers, Turnover) for A-shares and US stocks
    a_gainers = sorted(a_list, key=lambda x: x["pct_change"], reverse=True)[:10]
    a_losers = sorted(a_list, key=lambda x: x["pct_change"])[:10]
    a_turnover = sorted(a_list, key=lambda x: x.get("amount", 0.0), reverse=True)[:10]

    us_gainers = sorted(us_list, key=lambda x: x["pct_change"], reverse=True)[:10]
    us_losers = sorted(us_list, key=lambda x: x["pct_change"])[:10]
    us_turnover = sorted(us_list, key=lambda x: x.get("amount", 0.0), reverse=True)[:10]

    a_up = sum(1 for x in a_list if x["pct_change"] > 0)
    us_up = sum(1 for x in us_list if x["pct_change"] > 0)
    cmd_up = sum(1 for x in commodities if x["pct_change"] > 0)
    sh_idx = quotes.get("sh000001")
    gold_q = quotes.get("cmd.GC")

    cn10 = next((x for x in bonds_macro["items"] if x["symbol"] == "macro.CN10Y"), None)
    us10 = next((x for x in bonds_macro["items"] if x["symbol"] == "macro.US10Y"), None)
    bond_note = (
        f"利率锚点：中国 10 年期国债收益率 {cn10['price']:.3f}%，美国 10 年期国债收益率 {us10['price']:.3f}%。"
        if cn10 and us10
        else ""
    )

    takeaways = [
        f"核心股票池情绪：A 股样本 {a_up}/{len(a_list)} 家上涨，美股及中概 {us_up}/{len(us_list)} 家上涨，大宗商品 {cmd_up}/{len(commodities)} 个品种走强。",
        f"A 股领涨标的：{a_gainers[0]['name']}（{a_gainers[0]['pct_change']:+.2f}%），成交额居首：{a_turnover[0]['name']}（{a_turnover[0]['amount'] / 1e8:.1f} 亿元）。" if a_gainers and a_turnover else "",
        f"关键基准：上证指数 {sh_idx['price']:.2f}（{sh_idx['pct_change']:+.2f}%），COMEX 黄金 {gold_q['price']:.2f} 美元/盎司（{gold_q['pct_change']:+.2f}%）。{bond_note}" if sh_idx and gold_q else bond_note,
    ]

    return {
        "a_indices": a_indices,
        "us_indices": us_indices,
        "global_indices": global_indices,
        "bonds_macro": bonds_macro["items"],
        "commodities": commodities,
        "treemap": treemap,
        "rankings": {
            "a_gainers": a_gainers,
            "a_losers": a_losers,
            "a_turnover": a_turnover,
            "us_gainers": us_gainers,
            "us_losers": us_losers,
            "us_turnover": us_turnover,
        },
        "breadth": {
            "a_up": a_up,
            "a_total": len(a_list),
            "us_up": us_up,
            "us_total": len(us_list),
            "cmd_up": cmd_up,
            "cmd_total": len(commodities),
        },
        "takeaways": [t for t in takeaways if t],
        "source": source,
        "api_keys": get_api_key_status(),
        "updated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
    }


@router.get("/search")
def market_search(q: str = Query("", max_length=40)) -> Dict[str, Any]:
    return {"items": search_symbols(q)}


@router.get("/quotes")
def batch_quotes(symbols: str = Query(..., description="Comma-separated symbols")) -> Dict[str, Any]:
    sym_list = [s.strip() for s in symbols.split(",") if s.strip()][:50]
    quotes, source = fetch_quotes_batch(sym_list)
    return {
        "items": [quotes[s] for s in sym_list if s in quotes],
        "source": source,
        "updated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
    }
