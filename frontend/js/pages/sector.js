/** 概念行业页：Tab 1 (概念板块热力图 + 资金流向 + 成分股下钻) | Tab 2 (申万行业涨跌幅 + PE/PB分位 + 轮动强度图) */
import { html, AppContext } from "../state.js";
import { apiGet, fmtPrice, fmtPct, fmtAmountYi, pctClass, pillClass, getUpDownColors } from "../api.js";
import { EChartBox, SkeletonGrid } from "../components/charts.js";

const React = window.React;

export function SectorPage() {
  const { openQuote, theme, colorMode, refreshTick } = React.useContext(AppContext);
  const [tab, setTab] = React.useState("concepts"); // concepts | industries
  const [conceptsData, setConceptsData] = React.useState(null);
  const [selectedConcept, setSelectedConcept] = React.useState(null);
  const [conceptStocks, setConceptStocks] = React.useState(null);
  const [indData, setIndData] = React.useState(null);
  const [selectedInd, setSelectedInd] = React.useState(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let cancelled = false;
    Promise.all([apiGet("/api/concepts"), apiGet("/api/industries")])
      .then(([cRes, iRes]) => {
        if (cancelled) return;
        setConceptsData(cRes);
        setIndData(iRes);
        if (!selectedConcept && cRes.boards?.length) {
          setSelectedConcept(cRes.boards[0].code);
        }
        if (!selectedInd && iRes.industries?.length) {
          setSelectedInd(iRes.industries[0]);
        }
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [refreshTick]);

  React.useEffect(() => {
    if (!selectedConcept) return;
    let cancelled = false;
    apiGet(`/api/concepts/${encodeURIComponent(selectedConcept)}/stocks`)
      .then((res) => { if (!cancelled) setConceptStocks(res); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [selectedConcept]);

  const conceptTreemapOption = React.useMemo(() => {
    const boards = conceptsData?.boards || [];
    if (!boards.length) return null;
    const { up, down } = getUpDownColors(colorMode, theme);
    const isDark = theme === "dark";
    return {
      tooltip: {
        formatter: (p) => {
          const d = p.data;
          return `<b>${d.name}</b><br/>涨跌幅：${fmtPct(d.pct_change)}<br/>估算净流入：${d.net_inflow_yi >= 0 ? "+" : ""}${d.net_inflow_yi} 亿<br/>领涨股：${d.leader_name} (${fmtPct(d.leader_pct)})<br/><span style="color:#94a3b8">点击下钻查看成分股</span>`;
        },
      },
      series: [
        {
          type: "treemap",
          roam: false,
          nodeClick: false,
          breadcrumb: { show: false },
          left: 2,
          right: 2,
          top: 4,
          bottom: 4,
          label: {
            show: true,
            formatter: (p) => `${p.data.name}\n${fmtPct(p.data.pct_change)}`,
            color: "#fff",
            fontSize: 12,
            lineHeight: 17,
          },
          data: boards.map((b) => ({
            ...b,
            value: Math.max(15, b.turnover_yi || 30),
            itemStyle: {
              color: b.pct_change > 0.2 ? up : b.pct_change < -0.2 ? down : isDark ? "#334155" : "#64748b",
              borderColor: isDark ? "#0b1120" : "#ffffff",
              borderWidth: 2,
            },
          })),
        },
      ],
    };
  }, [conceptsData, theme, colorMode]);

  const indValuationOption = React.useMemo(() => {
    const list = indData?.industries || [];
    if (!list.length) return null;
    const isDark = theme === "dark";
    const gridColor = isDark ? "rgba(148,163,184,0.1)" : "rgba(15,23,42,0.06)";
    const sorted = [...list].sort((a, b) => a.pe_percentile - b.pe_percentile);
    return {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      legend: { top: 2, textStyle: { color: isDark ? "#cbd5e1" : "#334155" } },
      grid: { left: 48, right: 16, top: 34, bottom: 52 },
      xAxis: { type: "category", data: sorted.map((x) => x.name), axisLabel: { rotate: 35, fontSize: 11 } },
      yAxis: { type: "value", max: 100, name: "历史分位(%)", splitLine: { lineStyle: { color: gridColor } } },
      series: [
        { name: "PE 历史分位(%)", type: "bar", data: sorted.map((x) => x.pe_percentile), itemStyle: { color: "#2563eb", borderRadius: [3, 3, 0, 0] } },
        { name: "PB 历史分位(%)", type: "bar", data: sorted.map((x) => x.pb_percentile), itemStyle: { color: "#0ea5e9", borderRadius: [3, 3, 0, 0] } },
      ],
    };
  }, [indData, theme]);

  const rotationRadarOption = React.useMemo(() => {
    const list = indData?.industries || [];
    if (!list.length) return null;
    const top8 = [...list].sort((a, b) => b.rotation_strength - a.rotation_strength).slice(0, 8);
    const isDark = theme === "dark";
    return {
      tooltip: {},
      radar: {
        indicator: top8.map((x) => ({ name: `${x.name}\n(${x.rotation_strength})`, max: 100 })),
        radius: "66%",
        axisName: { color: isDark ? "#cbd5e1" : "#334155", fontSize: 11 },
      },
      series: [
        {
          type: "radar",
          data: [
            {
              value: top8.map((x) => x.rotation_strength),
              name: "行业轮动综合强度",
              areaStyle: { color: "rgba(37, 99, 235, 0.22)" },
              lineStyle: { color: "#2563eb", width: 2 },
            },
          ],
        },
      ],
    };
  }, [indData, theme]);

  if (loading && !conceptsData) {
    return html`<div className="card"><${SkeletonGrid} count=${6} height=${110} /></div>`;
  }

  return html`
    <div style=${{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="card" style=${{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <h2 className="card-title">
            概念板块与申万行业分析
            <span className="pill pill-warn">仅限 A 股市场</span>
          </h2>
          <div className="card-subtitle">数据范围仅覆盖中国 A 股 · 热门概念热力图成分股下钻 · 申万一级行业估值分位（PE/PB）与轮动强度</div>
        </div>
        <div className="tabs">
          <button className=${`tab-btn ${tab === "concepts" ? "active" : ""}`} onClick=${() => setTab("concepts")}>概念板块分析</button>
          <button className=${`tab-btn ${tab === "industries" ? "active" : ""}`} onClick=${() => setTab("industries")}>申万行业分析</button>
        </div>
      </div>

      ${tab === "concepts" && html`
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">A 股核心概念板块热力图</h3>
            <span className="card-subtitle">点击板块块面下钻查看成分股实时表现</span>
          </div>
          <${EChartBox}
            option=${conceptTreemapOption}
            height=${310}
            onClick=${(p) => { if (p?.data?.code) setSelectedConcept(p.data.code); }}
          />
          <div className="takeaway-box" style=${{ marginTop: 10 }}>
            <div><strong>板块解读：</strong>${conceptsData?.takeaway}</div>
          </div>
        </div>

        <div className="grid-2">
          <!-- 概念板块排行 -->
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">概念涨跌幅与资金流向排行</h3>
              <span className="card-subtitle">点击行下钻成分股</span>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr><th>概念名称</th><th className="right">涨跌幅</th><th className="right">估算净流入(亿)</th><th>领涨股</th><th className="right">涨/总数</th></tr>
                </thead>
                <tbody>
                  ${(conceptsData?.boards || []).map(
                    (b) => html`
                      <tr
                        key=${b.code}
                        className="clickable"
                        style=${{ background: b.code === selectedConcept ? "var(--accent-soft)" : undefined }}
                        onClick=${() => setSelectedConcept(b.code)}
                      >
                        <td style=${{ fontWeight: 600 }}>${b.name}</td>
                        <td className="right num"><span className=${pillClass(b.pct_change)}>${fmtPct(b.pct_change)}</span></td>
                        <td className=${`right num ${pctClass(b.net_inflow_yi)}`}>${b.net_inflow_yi >= 0 ? "+" : ""}${b.net_inflow_yi}</td>
                        <td>${b.leader_name} <span className=${pctClass(b.leader_pct)}>(${fmtPct(b.leader_pct)})</span></td>
                        <td className="right num">${b.up_count}/${b.stock_count}</td>
                      </tr>
                    `
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <!-- 成分股下钻面板 -->
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">
                板块成分股下钻：${conceptStocks?.name || "请选择板块"}
              </h3>
              ${conceptStocks && html`<span className=${pillClass(conceptStocks.avg_pct)}>均值 ${fmtPct(conceptStocks.avg_pct)}</span>`}
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr><th>标的</th><th className="right">最新价</th><th className="right">涨跌幅</th><th className="right">成交额</th><th className="right">PE</th></tr>
                </thead>
                <tbody>
                  ${(conceptStocks?.stocks || []).map(
                    (s) => html`
                      <tr key=${s.symbol} className="clickable" onClick=${() => openQuote(s.symbol)}>
                        <td><div style=${{ fontWeight: 600 }}>${s.name}</div><div style=${{ fontSize: 11, color: "var(--text-muted)" }}>${s.symbol}</div></td>
                        <td className=${`right num ${pctClass(s.pct_change)}`} style=${{ fontWeight: 600 }}>${fmtPrice(s.price)}</td>
                        <td className="right num"><span className=${pillClass(s.pct_change)}>${fmtPct(s.pct_change)}</span></td>
                        <td className="right num">${fmtAmountYi(s.amount)}</td>
                        <td className="right num">${s.pe > 0 ? s.pe.toFixed(1) : "--"}</td>
                      </tr>
                    `
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `}

      ${tab === "industries" && html`
        <div className="takeaway-box">
          <div><strong>申万行业全景解读：</strong>${indData?.takeaway}</div>
        </div>

        <div className="grid-2">
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">行业估值对比（PE / PB 历史分位）</h3>
              <span className="card-subtitle">按 PE 分位从低估到高估排序</span>
            </div>
            <${EChartBox} option=${indValuationOption} height=${330} />
          </div>

          <div className="card">
            <div className="card-header">
              <h3 className="card-title">行业轮动强度雷达图（Top 8）</h3>
              <span className="card-subtitle">综合当日动量与估值安全边际</span>
            </div>
            <${EChartBox} option=${rotationRadarOption} height=${330} />
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">申万一级行业明细（点击行查看龙头成分股）</h3>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr><th>行业名称</th><th className="right">涨跌幅</th><th className="right">PE</th><th className="right">PE分位</th><th className="right">PB</th><th className="right">PB分位</th><th className="right">轮动强度</th><th>代表龙头</th></tr>
              </thead>
              <tbody>
                ${(indData?.industries || []).map(
                  (ind) => html`
                    <tr
                      key=${ind.code}
                      className="clickable"
                      style=${{ background: selectedInd?.code === ind.code ? "var(--accent-soft)" : undefined }}
                      onClick=${() => setSelectedInd(ind)}
                    >
                      <td style=${{ fontWeight: 600 }}>${ind.name}</td>
                      <td className="right num"><span className=${pillClass(ind.pct_change)}>${fmtPct(ind.pct_change)}</span></td>
                      <td className="right num">${ind.pe}</td>
                      <td className="right num"><span className=${ind.pe_percentile <= 30 ? "pill pill-accent" : "pill pill-neutral"}>${ind.pe_percentile}%</span></td>
                      <td className="right num">${ind.pb}</td>
                      <td className="right num">${ind.pb_percentile}%</td>
                      <td className="right num" style=${{ fontWeight: 600 }}>${ind.rotation_strength}</td>
                      <td>
                        ${(ind.stocks || []).slice(0, 3).map(
                          (st) => html`
                            <span
                              key=${st.symbol}
                              className="pill pill-neutral"
                              style=${{ marginRight: 4, cursor: "pointer" }}
                              onClick=${(e) => { e.stopPropagation(); openQuote(st.symbol); }}
                            >${st.name} ${fmtPct(st.pct_change)}</span>
                          `
                        )}
                      </td>
                    </tr>
                  `
                )}
              </tbody>
            </table>
          </div>
        </div>
      `}
    </div>
  `;
}
