/** 因子分析页：经典量价因子 IC 均值 / RankIC / ICIR / 5 分组累计收益曲线 / 多空收益 / 截面选股 */
import { html, AppContext } from "../state.js";
import { apiGet, fmtPct, pctClass, getUpDownColors } from "../api.js";
import { EChartBox } from "../components/charts.js";

const React = window.React;

export function FactorPage() {
  const { openQuote, theme, colorMode } = React.useContext(AppContext);
  const [factors, setFactors] = React.useState([]);
  const [factorId, setFactorId] = React.useState("rev_5");
  const [forwardDays, setForwardDays] = React.useState(5);
  const [result, setResult] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");

  React.useEffect(() => {
    apiGet("/api/factors").then((res) => setFactors(res.factors || []));
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    apiGet(`/api/factors/analyze?factor_id=${encodeURIComponent(factorId)}&forward_days=${forwardDays}`)
      .then((res) => { if (!cancelled) setResult(res); })
      .catch((e) => { if (!cancelled) setError(e.message || "因子分析计算失败"); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [factorId, forwardDays]);

  const icChartOption = React.useMemo(() => {
    const series = result?.ic_series || [];
    if (!series.length) return null;
    const { up, down } = getUpDownColors(colorMode, theme);
    const isDark = theme === "dark";
    const gridColor = isDark ? "rgba(148,163,184,0.1)" : "rgba(15,23,42,0.06)";
    return {
      tooltip: { trigger: "axis" },
      legend: { top: 2, textStyle: { color: isDark ? "#cbd5e1" : "#334155" } },
      grid: { left: 48, right: 16, top: 34, bottom: 26 },
      xAxis: { type: "category", data: series.map((p) => p.date), axisLabel: { fontSize: 10 } },
      yAxis: { type: "value", name: "IC", splitLine: { lineStyle: { color: gridColor } } },
      series: [
        {
          name: "截面 IC",
          type: "bar",
          data: series.map((p) => ({ value: p.ic, itemStyle: { color: p.ic >= 0 ? up : down } })),
        },
        {
          name: "RankIC",
          type: "line",
          showSymbol: false,
          lineStyle: { color: "#2563eb", width: 1.6 },
          data: series.map((p) => p.rank_ic),
        },
      ],
    };
  }, [result, theme, colorMode]);

  const quantileCurveOption = React.useMemo(() => {
    const curves = result?.quantile_curves || [];
    if (!curves.length) return null;
    const isDark = theme === "dark";
    const gridColor = isDark ? "rgba(148,163,184,0.1)" : "rgba(15,23,42,0.06)";
    const colors = { Q1: "#94a3b8", Q2: "#60a5fa", Q3: "#38bdf8", Q4: "#f59e0b", Q5: "#dc2626", LS: "#7c3aed" };
    return {
      tooltip: { trigger: "axis" },
      legend: { top: 2, textStyle: { color: isDark ? "#cbd5e1" : "#334155", fontSize: 11 } },
      grid: { left: 52, right: 16, top: 38, bottom: 26 },
      xAxis: { type: "category", data: curves.map((c) => c.date), axisLabel: { fontSize: 10 } },
      yAxis: { type: "value", axisLabel: { formatter: "{value}%" }, splitLine: { lineStyle: { color: gridColor } } },
      series: ["Q1", "Q2", "Q3", "Q4", "Q5", "LS"].map((key) => ({
        name: key === "LS" ? "多空(Q5-Q1)" : `${key}组`,
        type: "line",
        showSymbol: false,
        lineStyle: {
          width: key === "Q5" || key === "LS" ? 2.4 : 1.4,
          type: key === "LS" ? "dashed" : "solid",
          color: colors[key],
        },
        data: curves.map((c) => c[key]),
      })),
    };
  }, [result, theme]);

  const groupBarOption = React.useMemo(() => {
    const bar = result?.group_bar || [];
    if (!bar.length) return null;
    const { up, down } = getUpDownColors(colorMode, theme);
    const isDark = theme === "dark";
    const gridColor = isDark ? "rgba(148,163,184,0.1)" : "rgba(15,23,42,0.06)";
    return {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      grid: { left: 48, right: 16, top: 22, bottom: 30 },
      xAxis: { type: "category", data: bar.map((b) => b.group), axisLabel: { fontSize: 11 } },
      yAxis: { type: "value", axisLabel: { formatter: "{value}%" }, splitLine: { lineStyle: { color: gridColor } } },
      series: [
        {
          name: "分组累计收益(%)",
          type: "bar",
          barMaxWidth: 42,
          data: bar.map((b) => ({
            value: b.return_pct,
            itemStyle: { color: b.return_pct >= 0 ? up : down, borderRadius: [4, 4, 0, 0] },
          })),
        },
      ],
    };
  }, [result, theme, colorMode]);

  return html`
    <div style=${{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">单因子有效性检验（基础版）</h2>
            <div className="card-subtitle">基于沪深 300 核心代表股池实时历史日 K 线计算横截面 IC、RankIC 与 5 分组单调性收益</div>
          </div>
          <div style=${{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <span style=${{ fontSize: 12, color: "var(--text-muted)" }}>预测/调仓周期：</span>
            <div className="tabs">
              ${[3, 5, 10, 20].map(
                (d) => html`
                  <button key=${d} className=${`tab-btn ${forwardDays === d ? "active" : ""}`} onClick=${() => setForwardDays(d)}>${d} 日</button>
                `
              )}
            </div>
          </div>
        </div>

        <div className="grid-3">
          ${factors.map(
            (f) => html`
              <div
                key=${f.id}
                onClick=${() => setFactorId(f.id)}
                style=${{
                  padding: "10px 12px",
                  borderRadius: 8,
                  border: `1.5px solid ${f.id === factorId ? "var(--accent)" : "var(--border)"}`,
                  background: f.id === factorId ? "var(--accent-soft)" : "var(--bg-subtle)",
                  cursor: "pointer",
                }}
              >
                <div style=${{ fontWeight: 600, fontSize: 13 }}>${f.name}</div>
                <div style=${{ fontSize: 11, color: "var(--text-muted)", marginTop: 3 }}>公式：<code>${f.formula}</code></div>
              </div>
            `
          )}
        </div>
      </div>

      ${error && html`<div className="disclaimer-banner">${error}</div>`}

      ${loading
        ? html`
            <div className="card">
              <div style=${{ fontSize: 13, color: "var(--text-muted)", marginBottom: 10 }}>正在并发拉取 24 只沪深 300 样本股日线并计算横截面因子 IC 与分组收益...</div>
              <div className="skeleton" style=${{ height: 280 }} />
            </div>
          `
        : result && html`
            <div className="takeaway-box">
              <div><strong>因子检验结论：</strong>${result.takeaway}</div>
              <div><strong>因子说明：</strong>${result.factor.description}（方向：${result.factor.direction}）</div>
            </div>

            <!-- 因子核心指标 -->
            <div className="kpi-grid">
              <div className="kpi-box"><div className="kpi-label">IC 均值</div><div className=${`kpi-val num ${pctClass(result.metrics.ic_mean)}`}>${result.metrics.ic_mean >= 0 ? "+" : ""}${result.metrics.ic_mean}</div></div>
              <div className="kpi-box"><div className="kpi-label">RankIC 均值</div><div className=${`kpi-val num ${pctClass(result.metrics.rank_ic_mean)}`}>${result.metrics.rank_ic_mean >= 0 ? "+" : ""}${result.metrics.rank_ic_mean}</div></div>
              <div className="kpi-box"><div className="kpi-label">ICIR</div><div className="kpi-val num">${result.metrics.icir}</div></div>
              <div className="kpi-box"><div className="kpi-label">IC 胜率(>0占比)</div><div className="kpi-val num">${result.metrics.ic_positive_pct}%</div></div>
              <div className="kpi-box"><div className="kpi-label">Q5 最高组收益</div><div className=${`kpi-val num ${pctClass(result.metrics.q5_return_pct)}`}>${fmtPct(result.metrics.q5_return_pct)}</div></div>
              <div className="kpi-box"><div className="kpi-label">Q1 最低组收益</div><div className=${`kpi-val num ${pctClass(result.metrics.q1_return_pct)}`}>${fmtPct(result.metrics.q1_return_pct)}</div></div>
              <div className="kpi-box"><div className="kpi-label">多空对冲(Q5-Q1)</div><div className=${`kpi-val num ${pctClass(result.metrics.long_short_pct)}`}>${fmtPct(result.metrics.long_short_pct)}</div></div>
            </div>

            <!-- 5 分组净值曲线 + IC 时序 -->
            <div className="grid-2">
              <div className="card">
                <div className="card-header">
                  <h3 className="card-title">5 分组累计收益曲线（Q1–Q5 & 多空）</h3>
                  <span className="card-subtitle">样本数：${result.sample_size} 只 · ${result.forward_days} 日调仓</span>
                </div>
                <${EChartBox} option=${quantileCurveOption} height=${320} />
              </div>

              <div className="card">
                <div className="card-header">
                  <h3 className="card-title">横截面 IC / RankIC 时序分布</h3>
                  <span className="card-subtitle">近 90 期横截面相关性</span>
                </div>
                <${EChartBox} option=${icChartOption} height=${320} />
              </div>
            </div>

            <!-- 单调性柱状图 + 当期多空打分股 -->
            <div className="grid-2">
              <div className="card">
                <div className="card-header">
                  <h3 className="card-title">分组收益单调性对比（Q1 → Q5）</h3>
                  <span className="card-subtitle">检验高因子组是否系统性跑赢低因子组</span>
                </div>
                <${EChartBox} option=${groupBarOption} height=${260} />
              </div>

              <div className="card">
                <div className="card-header">
                  <h3 className="card-title">最新横截面因子得分榜单</h3>
                  <span className="card-subtitle">点击标的查看行情详情</span>
                </div>
                <div className="grid-2">
                  <div>
                    <div style=${{ fontSize: 12, fontWeight: 600, marginBottom: 6 }} className="text-up">Q5 最高分标的（做多候选）</div>
                    ${result.top_stocks.map(
                      (s) => html`
                        <div
                          key=${s.symbol}
                          onClick=${() => openQuote(s.symbol)}
                          style=${{ display: "flex", justifyContent: "space-between", padding: "5px 6px", cursor: "pointer", borderBottom: "1px solid var(--border)", fontSize: 13 }}
                        >
                          <span>${s.name}</span>
                          <span className="num text-up">${s.value}</span>
                        </div>
                      `
                    )}
                  </div>
                  <div>
                    <div style=${{ fontSize: 12, fontWeight: 600, marginBottom: 6 }} className="text-down">Q1 最低分标的（回避/空头）</div>
                    ${result.bottom_stocks.map(
                      (s) => html`
                        <div
                          key=${s.symbol}
                          onClick=${() => openQuote(s.symbol)}
                          style=${{ display: "flex", justifyContent: "space-between", padding: "5px 6px", cursor: "pointer", borderBottom: "1px solid var(--border)", fontSize: 13 }}
                        >
                          <span>${s.name}</span>
                          <span className="num text-down">${s.value}</span>
                        </div>
                      `
                    )}
                  </div>
                </div>
              </div>
            </div>
          `}
    </div>
  `;
}
