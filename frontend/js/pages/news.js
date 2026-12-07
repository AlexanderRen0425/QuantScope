/** 新闻情绪页：财经快讯聚合（新浪7x24）+ 0-100 市场情绪综合评分仪表盘（越高越积极）+ 热门情绪关键词 */
import { html, AppContext } from "../state.js";
import { apiGet, getUpDownColors } from "../api.js";
import { EChartBox, SkeletonGrid } from "../components/charts.js";

const React = window.React;

export function NewsSentimentPage() {
  const { theme, colorMode, refreshTick } = React.useContext(AppContext);
  const [data, setData] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");
  const [catFilter, setCatFilter] = React.useState("全部");
  const [sentFilter, setSentFilter] = React.useState("all");

  const loadNews = React.useCallback(async () => {
    try {
      setError("");
      const res = await apiGet("/api/news/sentiment");
      setData(res);
    } catch (e) {
      setError(e.message || "新闻情绪数据加载失败");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadNews();
  }, [loadNews, refreshTick]);

  const gaugeOption = React.useMemo(() => {
    const s = data?.sentiment;
    if (!s) return null;
    const isDark = theme === "dark";
    const { up, down } = getUpDownColors(colorMode, theme);
    return {
      series: [
        {
          type: "gauge",
          startAngle: 200,
          endAngle: -20,
          min: 0,
          max: 100,
          radius: "92%",
          center: ["50%", "62%"],
          axisLine: {
            lineStyle: {
              width: 16,
              color: [
                [0.35, down],
                [0.65, "#f59e0b"],
                [1, up],
              ],
            },
          },
          pointer: { length: "62%", width: 5, itemStyle: { color: "auto" } },
          axisTick: { distance: -16, length: 5, lineStyle: { color: "#fff", width: 1 } },
          splitLine: { distance: -18, length: 12, lineStyle: { color: "#fff", width: 2 } },
          axisLabel: { color: isDark ? "#94a3b8" : "#64748b", distance: 22, fontSize: 11 },
          detail: {
            valueAnimation: true,
            formatter: "{value} 分",
            color: isDark ? "#f1f5f9" : "#0f172a",
            fontSize: 24,
            fontWeight: 700,
            offsetCenter: [0, "24%"],
          },
          title: {
            offsetCenter: [0, "46%"],
            fontSize: 13,
            color: isDark ? "#cbd5e1" : "#475569",
          },
          data: [{ value: s.composite_score, name: `${s.regime}（越高越积极）` }],
        },
      ],
    };
  }, [data, theme, colorMode]);

  const distOption = React.useMemo(() => {
    const s = data?.sentiment;
    if (!s) return null;
    const isDark = theme === "dark";
    const { up, down } = getUpDownColors(colorMode, theme);
    return {
      tooltip: { trigger: "item", formatter: "{b}: {c} 条 ({d}%)" },
      legend: { bottom: 4, textStyle: { color: isDark ? "#cbd5e1" : "#334155", fontSize: 12 } },
      series: [
        {
          type: "pie",
          radius: ["45%", "72%"],
          center: ["50%", "44%"],
          label: { show: false },
          data: [
            { name: "偏积极快讯", value: s.positive_count, itemStyle: { color: up } },
            { name: "中性快讯", value: s.neutral_count, itemStyle: { color: "#94a3b8" } },
            { name: "偏谨慎快讯", value: s.negative_count, itemStyle: { color: down } },
          ],
        },
      ],
    };
  }, [data, theme, colorMode]);

  if (loading && !data) {
    return html`<div className="card"><${SkeletonGrid} count=${4} height=${100} /></div>`;
  }

  const s = data?.sentiment || {};
  const articles = (data?.articles || []).filter((a) => {
    const okCat = catFilter === "全部" || a.category === catFilter;
    const okSent = sentFilter === "all" || a.sentiment === sentFilter;
    return okCat && okSent;
  });

  const sentPill = (st) => {
    if (st === "positive") return "pill pill-up";
    if (st === "negative") return "pill pill-down";
    return "pill pill-neutral";
  };

  return html`
    <div style=${{ display: "flex", flexDirection: "column", gap: 16 }}>
      ${error && html`<div className="disclaimer-banner">${error}</div>`}

      <div className="card" style=${{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div>
          <h2 className="card-title">
            财经新闻聚合与市场情绪评分
            <span className="pill pill-accent">0–100 分 · 分数越高情绪越积极</span>
          </h2>
          <div className="card-subtitle">实时聚合新浪财经 7×24 快讯 · 融合文本词典正负面统计（55%）与跨市场涨跌宽度（45%）计算情绪温度</div>
        </div>
        <button className="btn btn-secondary btn-sm" onClick=${loadNews}>⟳ 刷新资讯与情绪</button>
      </div>

      ${data?.takeaway && html`
        <div className="takeaway-box">
          <div><strong>市场情绪解读：</strong>${data.takeaway}</div>
          <div style=${{ fontSize: 12, color: "var(--text-muted)" }}>${s.scale_note}</div>
        </div>
      `}

      <!-- 情绪仪表盘 + 正负面分布 + 指标卡片 -->
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">市场情绪综合评分仪表盘</h3>
            <span className=${sentPill(s.regime_color === "up" ? "positive" : s.regime_color === "down" ? "negative" : "neutral")}>
              ${s.composite_score} 分 · ${s.regime}
            </span>
          </div>
          <${EChartBox} option=${gaugeOption} height=${260} />
          <div className="kpi-grid" style=${{ marginTop: 6 }}>
            <div className="kpi-box"><div className="kpi-label">财经舆情子分(55%)</div><div className="kpi-val num">${s.news_score} 分</div></div>
            <div className="kpi-box"><div className="kpi-label">市场宽度子分(45%)</div><div className="kpi-val num">${s.breadth_score} 分</div></div>
            <div className="kpi-box"><div className="kpi-label">样本上涨占比</div><div className="kpi-val num" style=${{ fontSize: 16 }}>${s.breadth_up} / ${s.breadth_total}</div></div>
          </div>
        </div>

        <div className="card" style=${{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="card-header" style=${{ marginBottom: 0 }}>
            <h3 className="card-title">快讯情绪结构与高频词统计</h3>
            <span className="card-subtitle">共抓取 ${s.total_news || 0} 条实时快讯</span>
          </div>
          <${EChartBox} option=${distOption} height=${210} />
          <div>
            <div style=${{ fontSize: 12, color: "var(--text-muted)", marginBottom: 6 }}>近期财经快讯高频情绪关键词：</div>
            <div style=${{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              ${(data?.hot_keywords || []).map(
                (kw) => html`
                  <span key=${kw.word} className=${kw.type === "positive" ? "pill pill-up" : "pill pill-down"}>
                    ${kw.word} ×${kw.count}
                  </span>
                `
              )}
              ${!(data?.hot_keywords || []).length && html`<span style=${{ fontSize: 12, color: "var(--text-muted)" }}>当前快讯以中性客观陈述为主</span>`}
            </div>
          </div>
        </div>
      </div>

      <!-- 实时财经新闻流 -->
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">实时财经快讯流（${articles.length} 条）</h3>
          <div style=${{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <div className="tabs">
              ${["全部", "A股与政策", "美股与海外", "大宗商品", "宏观财经"].map(
                (cat) => html`
                  <button key=${cat} className=${`tab-btn ${catFilter === cat ? "active" : ""}`} onClick=${() => setCatFilter(cat)}>${cat}</button>
                `
              )}
            </div>
            <div className="tabs">
              ${[
                ["all", "全部情绪"],
                ["positive", "偏积极"],
                ["neutral", "中性"],
                ["negative", "偏谨慎"],
              ].map(
                ([k, lbl]) => html`
                  <button key=${k} className=${`tab-btn ${sentFilter === k ? "active" : ""}`} onClick=${() => setSentFilter(k)}>${lbl}</button>
                `
              )}
            </div>
          </div>
        </div>

        <div style=${{ display: "flex", flexDirection: "column", gap: 10 }}>
          ${articles.map(
            (art) => html`
              <div
                key=${art.id}
                style=${{
                  padding: "11px 13px",
                  borderRadius: 8,
                  border: "1px solid var(--border)",
                  background: "var(--bg-subtle)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 5,
                }}
              >
                <div style=${{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap" }}>
                  <a
                    href=${art.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    style=${{ fontWeight: 600, fontSize: 14, color: "var(--text-primary)", textDecoration: "none" }}
                  >${art.title}</a>
                  <div style=${{ display: "flex", gap: 6, flexShrink: 0 }}>
                    <span className="pill pill-neutral">${art.category}</span>
                    <span className=${sentPill(art.sentiment)}>${art.sentiment_label} (${art.score})</span>
                  </div>
                </div>
                <div style=${{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.55 }}>${art.summary}</div>
                <div style=${{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--text-muted)", flexWrap: "wrap", gap: 6 }}>
                  <span>来源：${art.source} · ${art.published_at}</span>
                  ${(art.pos_hits?.length > 0 || art.neg_hits?.length > 0) && html`
                    <span>触发情绪词：${[...(art.pos_hits || []).map((w) => `+${w}`), ...(art.neg_hits || []).map((w) => `-${w}`)].join(" / ")}</span>
                  `}
                </div>
              </div>
            `
          )}
          ${!articles.length && html`<div style=${{ padding: 18, textAlign: "center", color: "var(--text-muted)" }}>当前筛选条件下暂无快讯，请切换其他分类或情绪标签。</div>`}
        </div>
      </div>
    </div>
  `;
}
