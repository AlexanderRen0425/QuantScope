/** 因子分析页：Tab 1 单因子检验(10因子: 量价+基本面) | Tab 2 风格择时(大小盘/价值成长) | Tab 3 多因子自定义合成 */
import { html, AppContext } from "../state.js";
import { apiGet, apiPost, fmtPct, pctClass, pillClass, getUpDownColors } from "../api.js";
import { EChartBox } from "../components/charts.js";

const React = window.React;

const MF_PRESETS = [
  { name: "价值低波红利", weights: { ep_value: 35, bp_value: 25, low_vol_20: 40 } },
  { name: "基本面+短期反转", weights: { ep_value: 30, bp_value: 20, rev_5: 35, low_vol_20: 15 } },
  { name: "动量成长增强", weights: { mom_20: 35, vol_ratio: 20, size_small: 25, ep_value: 20 } },
];

export function FactorPage() {
  const { openQuote, theme, colorMode } = React.useContext(AppContext);
  const [tab, setTab] = React.useState("single"); // single | style | multi
  const [factors, setFactors] = React.useState([]);
  const [factorId, setFactorId] = React.useState("ep_value");
  const [forwardDays, setForwardDays] = React.useState(5);
  const [result, setResult] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");

  // Style timing state
  const [styleData, setStyleData] = React.useState(null);
  const [styleLoading, setStyleLoading] = React.useState(false);
  const [stylePairKey, setStylePairKey] = React.useState("size_timing"); // size_timing | value_growth_timing

  // Multi-factor custom weights state
  const [mfWeights, setMfWeights] = React.useState({ ep_value: 30, bp_value: 20, low_vol_20: 30, rev_5: 20 });
  const [mfForward, setMfForward] = React.useState(10);
  const [mfResult, setMfResult] = React.useState(null);
  const [mfLoading, setMfLoading] = React.useState(false);

  React.useEffect(() => {
    apiGet("/api/factors").then((res) => setFactors(res.factors || []));
  }, []);

  React.useEffect(() => {
    if (tab !== "single") return;
    let cancelled = false;
    setLoading(true);
    setError("");
    apiGet(`/api/factors/analyze?factor_id=${encodeURIComponent(factorId)}&forward_days=${forwardDays}`)
      .then((res) => { if (!cancelled) setResult(res); })
      .catch((e) => { if (!cancelled) setError(e.message || "因子分析计算失败"); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [tab, factorId, forwardDays]);

  React.useEffect(() => {
    if (tab !== "style" || styleData) return;
    setStyleLoading(true);
    apiGet("/api/factors/style-timing?lookback=240")
      .then((res) => setStyleData(res))
      .catch((e) => setError(e.message || "风格择时数据加载失败"))
      .finally(() => setStyleLoading(false));
  }, [tab, styleData]);

  const runMultifactor = React.useCallback(async (wObj = mfWeights, fwd = mfForward) => {
    setMfLoading(true);
    setError("");
    try {
      const res = await apiPost("/api/factors/multifactor", { weights: wObj, forward_days: fwd });
      setMfResult(res);
    } catch (e) {
      setError(e.message || "多因子合成计算失败");
    } finally {
      setMfLoading(false);
    }
  }, [mfWeights, mfForward]);

  React.useEffect(() => {
    if (tab === "multi" && !mfResult && !mfLoading) {
      runMultifactor();
    }
  }, [tab, mfResult, mfLoading, runMultifactor]);

  const activeEv = tab === "multi" ? mfResult : result;

  const icChartOption = React.useMemo(() => {
    const series = activeEv?.ic_series || [];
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
        { name: "截面 IC", type: "bar", data: series.map((p) => ({ value: p.ic, itemStyle: { color: p.ic >= 0 ? up : down } })) },
        { name: "RankIC", type: "line", showSymbol: false, lineStyle: { color: "#2563eb", width: 1.6 }, data: series.map((p) => p.rank_ic) },
      ],
    };
  }, [activeEv, theme, colorMode]);

  const quantileCurveOption = React.useMemo(() => {
    const curves = activeEv?.quantile_curves || [];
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
        lineStyle: { width: key === "Q5" || key === "LS" ? 2.4 : 1.4, type: key === "LS" ? "dashed" : "solid", color: colors[key] },
        data: curves.map((c) => c[key]),
      })),
    };
  }, [activeEv, theme]);

  const groupBarOption = React.useMemo(() => {
    const bar = activeEv?.group_bar || [];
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
          data: bar.map((b) => ({ value: b.return_pct, itemStyle: { color: b.return_pct >= 0 ? up : down, borderRadius: [4, 4, 0, 0] } })),
        },
      ],
    };
  }, [activeEv, theme, colorMode]);

  // Style timing charts
  const activeStylePair = styleData?.[stylePairKey];
  const styleRatioOption = React.useMemo(() => {
    if (!activeStylePair) return null;
    const isDark = theme === "dark";
    const gridColor = isDark ? "rgba(148,163,184,0.1)" : "rgba(15,23,42,0.06)";
    const s = activeStylePair.series || [];
    return {
      tooltip: { trigger: "axis" },
      legend: { top: 2, textStyle: { color: isDark ? "#cbd5e1" : "#334155" } },
      grid: { left: 52, right: 16, top: 36, bottom: 26 },
      xAxis: { type: "category", data: s.map((x) => x.date), axisLabel: { fontSize: 10 } },
      yAxis: { type: "value", scale: true, splitLine: { lineStyle: { color: gridColor } } },
      series: [
        { name: `${activeStylePair.name_a} / ${activeStylePair.name_b} 相对强弱`, type: "line", showSymbol: false, lineStyle: { width: 2.2, color: "#2563eb" }, data: s.map((x) => x.ratio) },
        { name: "MA20 择时均线", type: "line", showSymbol: false, lineStyle: { width: 1.6, type: "dashed", color: "#f59e0b" }, data: s.map((x) => x.ma20) },
      ],
    };
  }, [activeStylePair, theme]);

  const styleRotOption = React.useMemo(() => {
    if (!activeStylePair) return null;
    const isDark = theme === "dark";
    const gridColor = isDark ? "rgba(148,163,184,0.1)" : "rgba(15,23,42,0.06)";
    const s = activeStylePair.series || [];
    return {
      tooltip: { trigger: "axis" },
      legend: { top: 2, textStyle: { color: isDark ? "#cbd5e1" : "#334155", fontSize: 11 } },
      grid: { left: 52, right: 16, top: 36, bottom: 26 },
      xAxis: { type: "category", data: s.map((x) => x.date), axisLabel: { fontSize: 10 } },
      yAxis: { type: "value", axisLabel: { formatter: "{value}%" }, splitLine: { lineStyle: { color: gridColor } } },
      series: [
        { name: "MA20 风格轮动择时组合", type: "line", showSymbol: false, lineStyle: { width: 2.4, color: "#7c3aed" }, data: s.map((x) => x.rot_pct) },
        { name: activeStylePair.name_a, type: "line", showSymbol: false, lineStyle: { width: 1.5, color: "#2563eb" }, data: s.map((x) => x.a_pct) },
        { name: activeStylePair.name_b, type: "line", showSymbol: false, lineStyle: { width: 1.5, color: "#10b981" }, data: s.map((x) => x.b_pct) },
      ],
    };
  }, [activeStylePair, theme]);

  const styleBoardOption = React.useMemo(() => {
    const bd = styleData?.style_board || [];
    if (!bd.length) return null;
    const isDark = theme === "dark";
    const gridColor = isDark ? "rgba(148,163,184,0.1)" : "rgba(15,23,42,0.06)";
    return {
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      legend: { top: 2, textStyle: { color: isDark ? "#cbd5e1" : "#334155" } },
      grid: { left: 48, right: 16, top: 34, bottom: 48 },
      xAxis: { type: "category", data: bd.map((x) => x.name), axisLabel: { rotate: 20, fontSize: 11 } },
      yAxis: { type: "value", axisLabel: { formatter: "{value}%" }, splitLine: { lineStyle: { color: gridColor } } },
      series: [
        { name: "近 20 日涨跌(%)", type: "bar", data: bd.map((x) => x.ret_20d), itemStyle: { color: "#2563eb", borderRadius: [3, 3, 0, 0] } },
        { name: "近 60 日涨跌(%)", type: "bar", data: bd.map((x) => x.ret_60d), itemStyle: { color: "#0ea5e9", borderRadius: [3, 3, 0, 0] } },
      ],
    };
  }, [styleData, theme]);

  const renderEvaluationBlocks = (ev) => html`
    <div className="kpi-grid">
      <div className="kpi-box"><div className="kpi-label">IC 均值</div><div className=${`kpi-val num ${pctClass(ev.metrics.ic_mean)}`}>${ev.metrics.ic_mean >= 0 ? "+" : ""}${ev.metrics.ic_mean}</div></div>
      <div className="kpi-box"><div className="kpi-label">RankIC 均值</div><div className=${`kpi-val num ${pctClass(ev.metrics.rank_ic_mean)}`}>${ev.metrics.rank_ic_mean >= 0 ? "+" : ""}${ev.metrics.rank_ic_mean}</div></div>
      <div className="kpi-box"><div className="kpi-label">ICIR</div><div className="kpi-val num">${ev.metrics.icir}</div></div>
      <div className="kpi-box"><div className="kpi-label">IC 胜率(>0占比)</div><div className="kpi-val num">${ev.metrics.ic_positive_pct}%</div></div>
      <div className="kpi-box"><div className="kpi-label">Q5 最高组收益</div><div className=${`kpi-val num ${pctClass(ev.metrics.q5_return_pct)}`}>${fmtPct(ev.metrics.q5_return_pct)}</div></div>
      <div className="kpi-box"><div className="kpi-label">Q1 最低组收益</div><div className=${`kpi-val num ${pctClass(ev.metrics.q1_return_pct)}`}>${fmtPct(ev.metrics.q1_return_pct)}</div></div>
      <div className="kpi-box"><div className="kpi-label">多空对冲(Q5-Q1)</div><div className=${`kpi-val num ${pctClass(ev.metrics.long_short_pct)}`}>${fmtPct(ev.metrics.long_short_pct)}</div></div>
    </div>

    <div className="grid-2">
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">5 分组累计收益曲线（Q1–Q5 & 多空）</h3>
          <span className="card-subtitle">样本数：${ev.sample_size} 只 · ${ev.forward_days} 日调仓</span>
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
            ${ev.top_stocks.map(
              (s) => html`
                <div key=${s.symbol} onClick=${() => openQuote(s.symbol)} style=${{ display: "flex", justifyContent: "space-between", padding: "5px 6px", cursor: "pointer", borderBottom: "1px solid var(--border)", fontSize: 13 }}>
                  <span>${s.name}</span><span className="num text-up">${s.value}</span>
                </div>
              `
            )}
          </div>
          <div>
            <div style=${{ fontSize: 12, fontWeight: 600, marginBottom: 6 }} className="text-down">Q1 最低分标的（回避/空头）</div>
            ${ev.bottom_stocks.map(
              (s) => html`
                <div key=${s.symbol} onClick=${() => openQuote(s.symbol)} style=${{ display: "flex", justifyContent: "space-between", padding: "5px 6px", cursor: "pointer", borderBottom: "1px solid var(--border)", fontSize: 13 }}>
                  <span>${s.name}</span><span className="num text-down">${s.value}</span>
                </div>
              `
            )}
          </div>
        </div>
      </div>
    </div>
  `;

  return html`
    <div style=${{ display: "flex", flexDirection: "column", gap: 16 }}>
      <!-- 顶部 3 Tab 导航 -->
      <div className="card" style=${{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <h2 className="card-title">因子研究与风格择时 <span className="pill pill-accent">量价 + 基本面 10 因子</span></h2>
          <div className="card-subtitle">覆盖单因子有效性检验、大小盘/价值成长风格择时，以及基本面与量价多因子自定义权重合成</div>
        </div>
        <div className="tabs">
          <button className=${`tab-btn ${tab === "single" ? "active" : ""}`} onClick=${() => setTab("single")}>单因子检验（${factors.length}）</button>
          <button className=${`tab-btn ${tab === "style" ? "active" : ""}`} onClick=${() => setTab("style")}>风格择时（大小盘/价值成长）</button>
          <button className=${`tab-btn ${tab === "multi" ? "active" : ""}`} onClick=${() => setTab("multi")}>基本面+量价多因子合成</button>
        </div>
      </div>

      ${error && html`<div className="disclaimer-banner">${error}</div>`}

      <!-- TAB 1: 单因子检验（6 量价 + 4 基本面） -->
      ${tab === "single" && html`
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">选择因子（含 6 个量价因子 + 4 个基本面估值/市值/质量因子）</h3>
            <div style=${{ display: "flex", gap: 8, alignItems: "center" }}>
              <span style=${{ fontSize: 12, color: "var(--text-muted)" }}>调仓周期：</span>
              <div className="tabs">
                ${[3, 5, 10, 20].map((d) => html`<button key=${d} className=${`tab-btn ${forwardDays === d ? "active" : ""}`} onClick=${() => setForwardDays(d)}>${d} 日</button>`)}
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
                  <div style=${{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                    <span style=${{ fontWeight: 600, fontSize: 13 }}>${f.name}</span>
                    <span className=${f.category === "基本面因子" ? "pill pill-accent" : "pill pill-neutral"}>${f.category}</span>
                  </div>
                  <div style=${{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>公式：<code>${f.formula}</code></div>
                </div>
              `
            )}
          </div>
        </div>

        ${loading
          ? html`<div className="card"><div className="skeleton" style=${{ height: 280 }} /></div>`
          : result && html`
              <div className="takeaway-box">
                <div><strong>因子检验结论：</strong>${result.takeaway}</div>
                <div><strong>因子说明：</strong>${result.factor.description}（类别：${result.factor.category} · 方向：${result.factor.direction}）</div>
              </div>
              ${renderEvaluationBlocks(result)}
            `}
      `}

      <!-- TAB 2: 风格择时（大小盘 / 价值成长） -->
      ${tab === "style" && html`
        ${styleLoading && !styleData
          ? html`<div className="card"><div className="skeleton" style=${{ height: 320 }} /></div>`
          : styleData && html`
              <div className="takeaway-box">
                <div><strong>风格择时核心结论：</strong>${styleData.takeaway}</div>
              </div>

              <!-- 两大风格对决信号卡 -->
              <div className="grid-2">
                ${[
                  ["size_timing", "大小盘风格择时（沪深300 vs 中证1000）", styleData.size_timing],
                  ["value_growth_timing", "价值成长风格择时（中证红利 vs 创业板指）", styleData.value_growth_timing],
                ].map(
                  ([key, title, pair]) => html`
                    <div
                      key=${key}
                      onClick=${() => setStylePairKey(key)}
                      className="card"
                      style=${{
                        cursor: "pointer",
                        border: `1.5px solid ${stylePairKey === key ? "var(--accent)" : "var(--border)"}`,
                      }}
                    >
                      <div className="card-header" style=${{ marginBottom: 8 }}>
                        <h3 className="card-title" style=${{ fontSize: 14.5 }}>${title}</h3>
                        <span className="pill pill-accent">${pair.favored}</span>
                      </div>
                      <div style=${{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 10 }}>${pair.signal_text}</div>
                      <div className="kpi-grid">
                        <div className="kpi-box"><div className="kpi-label">近 20 日超额(A-B)</div><div className=${`kpi-val num ${pctClass(pair.returns.d20_diff)}`} style=${{ fontSize: 16 }}>${fmtPct(pair.returns.d20_diff)}</div></div>
                        <div className="kpi-box"><div className="kpi-label">近 60 日超额(A-B)</div><div className=${`kpi-val num ${pctClass(pair.returns.d60_diff)}`} style=${{ fontSize: 16 }}>${fmtPct(pair.returns.d60_diff)}</div></div>
                        <div className="kpi-box"><div className="kpi-label">MA20 轮动收益</div><div className=${`kpi-val num ${pctClass(pair.rotation_metrics.total_return_pct)}`} style=${{ fontSize: 16 }}>${fmtPct(pair.rotation_metrics.total_return_pct)}</div></div>
                        <div className="kpi-box"><div className="kpi-label">轮动最大回撤</div><div className="kpi-val num text-down" style=${{ fontSize: 16 }}>${pair.rotation_metrics.max_drawdown_pct}%</div></div>
                      </div>
                    </div>
                  `
                )}
              </div>

              <div className="grid-2">
                <div className="card">
                  <div className="card-header">
                    <h3 className="card-title">相对强弱比值与 MA20 择时线</h3>
                    <span className="card-subtitle">比值站上 MA20 偏向 ${activeStylePair?.name_a}，跌破偏向 ${activeStylePair?.name_b}</span>
                  </div>
                  <${EChartBox} option=${styleRatioOption} height=${310} />
                </div>
                <div className="card">
                  <div className="card-header">
                    <h3 className="card-title">风格轮动择时组合 vs 单一风格净值</h3>
                    <span className="card-subtitle">近 1 年历史模拟累计收益(%)</span>
                  </div>
                  <${EChartBox} option=${styleRotOption} height=${310} />
                </div>
              </div>

              <div className="card">
                <div className="card-header">
                  <h3 className="card-title">A 股 7 大风格指数阶段收益对比</h3>
                  <span className="card-subtitle">覆盖超大盘 / 大盘 / 红利价值 / 中盘 / 小盘 / 成长 / 硬科技</span>
                </div>
                <${EChartBox} option=${styleBoardOption} height=${280} />
              </div>
            `}
      `}

      <!-- TAB 3: 基本面 + 量价多因子自定义合成 -->
      ${tab === "multi" && html`
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">多因子权重配比工作台（基本面 + 量价自由组合）</h3>
            <div style=${{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              ${MF_PRESETS.map(
                (p) => html`
                  <button
                    key=${p.name}
                    className="btn btn-secondary btn-sm"
                    onClick=${() => { setMfWeights(p.weights); runMultifactor(p.weights, mfForward); }}
                  >预设：${p.name}</button>
                `
              )}
            </div>
          </div>

          <div className="grid-3">
            ${factors.filter((f) => f.id !== "quality_value").map((f) => {
              const val = mfWeights[f.id] || 0;
              return html`
                <div key=${f.id} className="kpi-box">
                  <div style=${{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                    <span style=${{ fontSize: 12.5, fontWeight: 600 }}>${f.name.split("（")[0]}</span>
                    <span className=${val > 0 ? "pill pill-accent" : "pill pill-neutral"}>权重 ${val}</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="5"
                    value=${val}
                    style=${{ width: "100%" }}
                    onChange=${(e) => setMfWeights((prev) => ({ ...prev, [f.id]: Number(e.target.value) }))}
                  />
                  <div style=${{ fontSize: 11, color: "var(--text-muted)" }}>${f.category}</div>
                </div>
              `;
            })}
          </div>

          <div style=${{ marginTop: 12, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <span style=${{ fontSize: 12, color: "var(--text-muted)" }}>调仓周期：</span>
            <div className="tabs">
              ${[5, 10, 20, 40].map((d) => html`<button key=${d} className=${`tab-btn ${mfForward === d ? "active" : ""}`} onClick=${() => setMfForward(d)}>${d} 日</button>`)}
            </div>
            <button className="btn btn-primary" disabled=${mfLoading} onClick=${() => runMultifactor(mfWeights, mfForward)}>
              ${mfLoading ? "合成计算中..." : "▶ 计算多因子合成效果"}
            </button>
          </div>
        </div>

        ${mfResult && html`
          <div className="takeaway-box"><div><strong>多因子合成结论：</strong>${mfResult.takeaway}</div></div>
          ${renderEvaluationBlocks(mfResult)}
        `}
      `}
    </div>
  `;
}
