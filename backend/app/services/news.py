"""Financial News aggregation (Sina 7x24 live feed) + Explainable Market Sentiment Score (0-100)."""
from __future__ import annotations

import re
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from typing import Any, Dict, List, Tuple

import httpx

from ..cache import cache
from ..universe import A_SHARES, INDICES, US_STOCKS
from .market_data import DEFAULT_HEADERS, fetch_quotes_batch

POSITIVE_WORDS = [
    "上涨", "大涨", "涨停", "走强", "反弹", "拉升", "突破", "创新高", "利好", "超预期",
    "增长", "盈利", "净流入", "增持", "回购", "降准", "降息", "宽松", "复苏", "景气",
    "扩张", "上调", "红利", "分红", "高增", "翻倍", "放量", "回暖", "提振", "支持",
    "加速", "签约", "中标", "突破", "强劲", "改善", "领涨", "走高", "向好", "活跃",
]

NEGATIVE_WORDS = [
    "下跌", "大跌", "跌停", "走弱", "下挫", "跳水", "跌破", "新低", "利空", "不及预期",
    "下滑", "亏损", "净流出", "减持", "抛售", "加息", "收紧", "萎缩", "承压", "违约",
    "通胀", "下调", "风险", "警示", "衰退", "回调", "疲软", "冲突", "制裁", "关税",
    "裁员", "爆雷", "停产", "缩水", "暴跌", "恐慌", "分歧", "低迷", "受挫", "震荡下行",
]

A_SHARE_STRICT_KWS = [
    "A股", "沪指", "上证", "深证", "深成指", "创业板", "科创板", "科创50", "北交所",
    "沪深", "上交所", "深交所", "证监会", "中国人民银行", "国务院", "发改委", "财政部",
    "工信部", "商务部", "金融监管总局", "国资委", "北向资金", "沪股通", "深股通",
    "午评", "收评", "涨停", "跌停", "解禁", "新股", "两融", "龙虎榜", "中证", "券商",
    "人民币汇率", "离岸人民币", "中国经济", "A股市场", "港股", "恒生",
]

OVERSEAS_STRICT_KWS = [
    "纽约联储", "美联储", "美股", "美债", "华尔街", "纳指", "纳斯达克", "道指", "道琼斯",
    "标普", "美国", "白宫", "特朗普", "欧洲", "欧股", "欧洲央行", "英国", "德国", "法国",
    "日本", "日经", "韩国", "SK海力士", "荷兰", "伊朗", "俄罗斯", "乌克兰", "以色列",
    "沙特", "中东", "加拿大", "澳大利亚", "印度", "巴西",
    "英伟达", "苹果", "特斯拉", "微软", "谷歌", "亚马逊", "Meta", "OpenAI",
]

COMMODITY_STRICT_KWS = [
    "黄金", "金价", "白银", "原油", "油价", "石油", "WTI", "布伦特", "OPEC", "欧佩克",
    "天然气", "COMEX", "NYMEX", "伦铜", "沪铜", "期货", "铁矿石", "焦煤", "煤炭", "大豆", "玉米",
]


def _clean_text(raw: str) -> str:
    txt = re.sub(r"<[^>]+>", "", raw or "")
    return re.sub(r"\s+", " ", txt).strip()


def _classify_category(text: str, tags: List[str] | None = None) -> str:
    """Strictly classify articles so 'A股与政策' contains ONLY China A-share & domestic policy news."""
    tag_set = set(tags or [])
    has_a_kw = any(k in text for k in A_SHARE_STRICT_KWS)
    has_overseas_kw = any(k in text for k in OVERSEAS_STRICT_KWS)
    has_cmd_kw = any(k in text for k in COMMODITY_STRICT_KWS)

    # 1. Pure overseas/US news without explicit China/A-share anchor MUST NOT enter A-share category
    if has_overseas_kw and not has_a_kw:
        if has_cmd_kw and not any(k in text for k in ["美股", "美联储", "纽约联储", "纳指", "道指", "标普"]):
            return "大宗商品"
        return "美股与海外"

    # 2. Strict A-share & China policy check
    if has_a_kw:
        # Even if both appear (e.g. "专家：美股通宵对A股没影响"), explicit A-share impact belongs here;
        # exclude overseas company news merely tagged '国际' without China anchor
        if "国际" in tag_set and not any(k in text for k in ["A股", "沪指", "上证", "创业板", "科创", "北交所", "证监会", "央行", "国务院", "人民币"]):
            return "美股与海外"
        return "A股与政策"

    if "A股" in tag_set and "国际" not in tag_set and not has_overseas_kw:
        return "A股与政策"

    # 3. Commodities
    if has_cmd_kw or "商品" in tag_set or "期货" in tag_set:
        return "大宗商品"

    # 4. Remaining overseas tags
    if "国际" in tag_set or "美股" in tag_set:
        return "美股与海外"

    return "宏观财经"


def _score_article(text: str) -> Dict[str, Any]:
    pos_hits = [w for w in POSITIVE_WORDS if w in text]
    neg_hits = [w for w in NEGATIVE_WORDS if w in text]
    raw_diff = len(pos_hits) - len(neg_hits)
    if raw_diff > 0:
        label = "positive"
        label_cn = "偏积极"
    elif raw_diff < 0:
        label = "negative"
        label_cn = "偏谨慎"
    else:
        label = "neutral"
        label_cn = "中性"
    score = max(10, min(95, 50 + raw_diff * 15))
    return {
        "sentiment": label,
        "sentiment_label": label_cn,
        "score": score,
        "pos_hits": pos_hits[:4],
        "neg_hits": neg_hits[:4],
    }


def get_news_and_sentiment() -> Dict[str, Any]:
    cache_key = "news:sentiment"
    cached = cache.get(cache_key)
    if cached:
        return cached.value

    articles: List[Dict[str, Any]] = []
    source = "sina_7x24"

    try:
        def _fetch_feed(spec: Tuple[str, str]):
            url, forced_cat = spec
            try:
                with httpx.Client(timeout=8.0, headers=DEFAULT_HEADERS, follow_redirects=True) as client:
                    r = client.get(url)
                    if r.status_code == 200:
                        return r.json().get("result", {}).get("data", {}).get("feed", {}).get("list", []), forced_cat
            except Exception:
                pass
            return [], forced_cat

        feed_specs = [
            ("https://zhibo.sina.com.cn/api/zhibo/feed?page=1&page_size=25&zhibo_id=152&tag_id=10", "新浪财经 A股频道"),
            ("https://zhibo.sina.com.cn/api/zhibo/feed?page=1&page_size=35&zhibo_id=152", "新浪财经 7×24"),
        ]
        seen_ids: set[str] = set()
        with ThreadPoolExecutor(max_workers=2) as pool:
            for feed_list, src_label in pool.map(_fetch_feed, feed_specs):
                for item in feed_list:
                    art_id = str(item.get("id", ""))
                    if art_id and art_id in seen_ids:
                        continue
                    text = _clean_text(item.get("rich_text", ""))
                    if len(text) < 8:
                        continue
                    if art_id:
                        seen_ids.add(art_id)
                    m_title = re.match(r"【([^】]{4,50})】(.*)", text)
                    if m_title:
                        title = m_title.group(1).strip()
                        summary = m_title.group(2).strip() or title
                    else:
                        title = text[:42] + ("..." if len(text) > 42 else "")
                        summary = text
                    tags = [str(t.get("name", "")) for t in (item.get("tag") or []) if isinstance(t, dict)]
                    cat = _classify_category(text, tags)
                    sc = _score_article(text)
                    articles.append({
                        "id": art_id or str(len(articles)),
                        "title": title,
                        "summary": summary[:220],
                        "published_at": item.get("create_time", datetime.now().strftime("%Y-%m-%d %H:%M:%S")),
                        "source": src_label,
                        "url": item.get("docurl") or "https://finance.sina.com.cn/7x24/",
                        "category": cat,
                        **sc,
                    })
        articles.sort(key=lambda x: x["published_at"], reverse=True)
    except Exception:
        pass

    if not articles:
        source = "fallback"
        now_s = datetime.now().strftime("%Y-%m-%d %H:%M")
        samples = [
            ("央行维持流动性合理充裕，国债收益率企稳震荡", "宏观流动性保持平稳，市场对稳增长政策预期有所增强。", "A股与政策"),
            ("AI 算力与半导体板块成交放量，头部龙头业绩增长超预期", "科技成长主线活跃度提升，产业链景气度持续改善。", "A股与政策"),
            ("国际金价高位震荡，避险需求与美元指数走势博弈", "COMEX 黄金延续强势，能源原油受库存与地缘因素影响回调。", "大宗商品"),
            ("美股科技股出现分歧回调，市场关注美债收益率波动风险", "10 年期美债收益率处于高位，高估值成长股短期承压。", "美股与海外"),
            ("多家上市公司发布股份回购与高分红预案，红利资产获资金关注", "低估值高股息蓝筹板块展现出较强防御属性。", "A股与政策"),
        ]
        for idx, (t, s, cat) in enumerate(samples):
            sc = _score_article(t + s)
            articles.append({
                "id": f"fb_{idx}",
                "title": t,
                "summary": s,
                "published_at": now_s,
                "source": "离线摘要兜底",
                "url": "https://finance.sina.com.cn/",
                "category": cat,
                **sc,
            })

    # Compute News Sentiment Sub-score (0-100, higher = more positive)
    pos_cnt = sum(1 for a in articles if a["sentiment"] == "positive")
    neg_cnt = sum(1 for a in articles if a["sentiment"] == "negative")
    neu_cnt = len(articles) - pos_cnt - neg_cnt
    polarized = pos_cnt + neg_cnt
    if polarized > 0:
        news_score = round(50.0 + ((pos_cnt - neg_cnt) / polarized) * 42.0, 1)
    else:
        news_score = 50.0

    # Compute Market Breadth Sub-score (0-100) from live core stock pool
    sample_syms = [x["symbol"] for x in A_SHARES[:24]] + [x["symbol"] for x in US_STOCKS[:10]] + [x["symbol"] for x in INDICES if x["market"] == "大宗商品"]
    quotes, _ = fetch_quotes_batch(sample_syms)
    q_vals = list(quotes.values())
    up_cnt = sum(1 for q in q_vals if float(q.get("pct_change", 0)) > 0)
    breadth_ratio = (up_cnt / len(q_vals)) if q_vals else 0.5
    breadth_score = round(breadth_ratio * 100.0, 1)

    # Composite Market Sentiment Index (0-100; HIGHER = MORE POSITIVE)
    composite_score = round(0.55 * news_score + 0.45 * breadth_score, 1)
    composite_score = max(0.0, min(100.0, composite_score))

    if composite_score >= 65:
        regime = "偏积极乐观"
        regime_color = "up"
    elif composite_score <= 35:
        regime = "偏悲观谨慎"
        regime_color = "down"
    else:
        regime = "中性震荡"
        regime_color = "neutral"

    # Extract top sentiment keywords
    kw_counter: Counter = Counter()
    for a in articles:
        for w in a["pos_hits"]:
            kw_counter[(w, "positive")] += 1
        for w in a["neg_hits"]:
            kw_counter[(w, "negative")] += 1
    hot_keywords = [
        {"word": w, "type": tp, "count": cnt}
        for (w, tp), cnt in kw_counter.most_common(12)
    ]

    takeaway = (
        f"当前市场情绪综合评分 {composite_score:.1f} / 100（{regime}，分值越高代表情绪越积极）："
        f"近 {len(articles)} 条实时快讯中偏积极 {pos_cnt} 条、中性 {neu_cnt} 条、偏谨慎 {neg_cnt} 条（舆情分 {news_score:.1f}）；"
        f"跨市场核心样本上涨占比 {up_cnt}/{len(q_vals)}（宽度分 {breadth_score:.1f}）。"
    )

    payload = {
        "sentiment": {
            "composite_score": composite_score,
            "news_score": news_score,
            "breadth_score": breadth_score,
            "regime": regime,
            "regime_color": regime_color,
            "positive_count": pos_cnt,
            "neutral_count": neu_cnt,
            "negative_count": neg_cnt,
            "total_news": len(articles),
            "breadth_up": up_cnt,
            "breadth_total": len(q_vals),
            "scale_note": "评分范围 0–100 分，分数越高代表市场情绪越积极乐观（0–35 偏悲观谨慎 · 35–65 中性震荡 · 65–100 偏积极乐观）。",
        },
        "hot_keywords": hot_keywords,
        "articles": articles,
        "takeaway": takeaway,
        "source": source,
        "updated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
    }
    cache.set(cache_key, payload, ttl=180, source=source)
    return payload
