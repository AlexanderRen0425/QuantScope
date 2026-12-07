/** 资金流向页：主力资金净流入/结构饼图 + 个股/行业资金排行 + 北向日度成交总额统计 */
import { html, AppContext } from "../state.js";
import { apiGet, fmtPrice, fmtPct, pctClass, pillClass, getUpDownColors } from "../api.js";
import { EChartBox, SkeletonGrid } from "../components/charts.js";

const React = window.React;

export function CapitalFlowPage() {
  const { openQuote, theme, colorMode, refreshTick } = React.useContext(AppContext);
  const [data, setData] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [flowTab, setFlowTab] = React.useState("inflow"); // inflow | outflow

  React.useEffect(() => {
    let cancelled = false;
    apiGet("/api/capital-flow")
      .then((res) => { if (!cancelled) setData(res); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [refreshTick]);

  const pieOption = React.useMemo(() => {
    const tiers = data?.tier_breakdown || [];
    if (!tiers.length) return null;
    const { up, down } = getUpDownColors(colorMode, theme);
    const isDark = theme === "dark";
    return {
      tooltip: { trigger: "item", formatter: "{b}: {c} 亿元 ({d}%)" },
      legend: { bottom: 0, textStyle: { color: isDark ? "#cbd5e1" : "#334155", fontSize: 11 } },
      series: [
        {
          type: "pie",
          radius: ["44%", "70%"],
          center: ["50%", "44%"],
          label: { show: false },
          data: [
            { ...tiers[0], itemStyle: { color: up } },
            { ...tiers[1], itemStyle: { color: down } },
            { ...tiers[2], itemStyle: { color: "#3b82f6" } },
          ],
        },
      ],
    };
  }, [data, theme, colorMode]);

  const sectorBarOption = React.useMemo(() => {
    const list = (data?.sector_flows || []).slice(0, 12);
    if (!list.length) return null;
    const { up, down } = getUpDownColors(colorMode, theme);
    const isDark = theme === "dark";
    const gridColor = isDark ? "rgba(148,163,184,0.1)" : "rgba(15,23,42,0.06)";
    return {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      grid: { left: 82, right: 24, top: 14, bottom: 24 },
      xAxis: { type: "value", name: "亿元", splitLine: { lineStyle: { color: gridColor } } },
      yAxis: { type: "category", data: list.map((x) => x.name).reverse(), axisLabel: { fontSize: 11 } },
      series: [
        {
          name: "主力净流入(亿)",
          type: "bar",
          data: list
            .map((x) => ({
              value: x.net_inflow_yi,
              itemStyle: { color: x.net_inflow_yi >= 0 ? up : down, borderRadius: [0, 3, 3, 0] },
            }))
            .reverse(),
        },
      ],
    };
  }, [data, theme, colorMode]);

  const northboundOption = React.useMemo(() => {
    const nb = data?.northbound_daily || [];
    if (!nb.length) return null;
    const isDark = theme === "dark";
    const gridColor = isDark ? "rgba(148,163,184,0.1)" : "rgba(15,23,42,0.06)";
    return {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      legend: { top: 2, textStyle: { color: isDark ? "#cbd5e1" : "#334155" } },
      grid: { left: 52, right: 16, top: 34, bottom: 26 },
      xAxis: { type: "category", data: nb.map((x) => x.date) },
      yAxis: { type: "value", name: "成交总额(亿)", splitLine: { lineStyle: { color: gridColor } } },
      series: [
        { name: "沪股通成交额", type: "bar", stack: "nb", data: nb.map((x) => x.sh_connect_yi), itemStyle: { color: "#2563eb" } },
        { name: "深股通成交额", type: "bar", stack: "nb", data: nb.map((x) => x.sz_connect_yi), itemStyle: { color: "#0ea5e9" } },
      ],
    };
  }, [data, theme]);

  if (loading && !data) {
    return html`<div className="card"><${SkeletonGrid} count=${4} height=${96} /></div>`;
  }

  const stockRows = flowTab === "inflow" ? data?.stock_inflows || [] : data?.stock_outflows || [];

  return html`
    <div style=${{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="card" style=${{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div>
          <h2 className="card-title">
            主力资金流向与北向统计
            <span className="pill pill-warn">仅限 A 股市场</span>
          </h2>
          <div className="card-subtitle">本板块数据仅覆盖中国 A 股（沪深主板/创业板/科创板），追踪主力超大单/大单净流入及沪深股通日度成交</div>
        </div>
      </div>

      <div className="takeaway-box">
        <div><strong>资金面解读：</strong>${data?.takeaway}</div>
      </div>

      <!-- 资金核心指标卡片 -->
      <div className="grid-4">
        <div className="card">
          <div className="kpi-label">主力净流入 Top15 合计</div>
          <div className="kpi-val num text-up">+${data?.summary?.top_inflow_sum_yi} 亿</div>
        </div>
        <div className="card">
          <div className="kpi-label">主力净流出 Bottom15 合计</div>
          <div className="kpi-val num text-down">${data?.summary?.top_outflow_sum_yi} 亿</div>
        </div>
        <div className="card">
          <div className="kpi-label">头部主力净额差</div>
          <div className=${`kpi-val num ${pctClass(data?.summary?.net_balance_yi)}`}>
            ${data?.summary?.net_balance_yi >= 0 ? "+" : ""}${data?.summary?.net_balance_yi} 亿
          </div>
        </div>
        <div className="card">
          <div className="kpi-label">北向最新日度成交总额</div>
          <div className="kpi-val num">${data?.summary?.northbound_latest_turnover_yi} 亿</div>
        </div>
      </div>

      <!-- 行业资金柱图 + 结构饼图 -->
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">行业板块主力资金净流入 Top 12</h3>
            <span className="card-subtitle">单位：亿元（新浪资金流）</span>
          </div>
          <${EChartBox} option=${sectorBarOption} height=${310} />
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">头部主力与散户资金结构占比</h3>
            <span className="card-subtitle">基于当日活跃榜抽样</span>
          </div>
          <${EChartBox} option=${pieOption} height=${310} />
        </div>
      </div>

      <!-- 个股主力资金流向排行 -->
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">A 股个股主力资金流向排行</h3>
          <div className="tabs">
            <button className=${`tab-btn ${flowTab === "inflow" ? "active" : ""}`} onClick=${() => setFlowTab("inflow")}>主力净流入榜</button>
            <button className=${`tab-btn ${flowTab === "outflow" ? "active" : ""}`} onClick=${() => setFlowTab("outflow")}>主力净流出榜</button>
          </div>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>股票</th>
                <th className="right">最新价</th>
                <th className="right">涨跌幅</th>
                <th className="right">主力净流入(亿)</th>
                <th className="right">净流入占比</th>
                <th className="right">成交额(亿)</th>
              </tr>
            </thead>
            <tbody>
              ${stockRows.map(
                (row, idx) => html`
                  <tr key=${row.symbol} className="clickable" onClick=${() => openQuote(row.symbol)}>
                    <td className="num" style=${{ color: "var(--text-muted)" }}>${idx + 1}</td>
                    <td><div style=${{ fontWeight: 600 }}>${row.name}</div><div style=${{ fontSize: 11, color: "var(--text-muted)" }}>${row.symbol}</div></td>
                    <td className=${`right num ${pctClass(row.pct_change)}`}>${fmtPrice(row.price)}</td>
                    <td className="right num"><span className=${pillClass(row.pct_change)}>${fmtPct(row.pct_change)}</span></td>
                    <td className=${`right num ${pctClass(row.main_net_yi)}`} style=${{ fontWeight: 600 }}>
                      ${row.main_net_yi >= 0 ? "+" : ""}${row.main_net_yi}
                    </td>
                    <td className="right num">${fmtPct(row.net_ratio_pct)}</td>
                    <td className="right num">${row.amount_yi}</td>
                  </tr>
                `
              )}
            </tbody>
          </table>
        </div>
      </div>

      <!-- 北向资金盘后成交总额 -->
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">北向资金（沪深股通）近 15 日成交总额统计</h3>
          <span className="pill pill-warn">盘后日度口径</span>
        </div>
        <${EChartBox} option=${northboundOption} height=${260} />
        <div className="disclaimer-banner" style=${{ marginTop: 10 }}>
          ${data?.northbound_note}
        </div>
      </div>
    </div>
  `;
}
