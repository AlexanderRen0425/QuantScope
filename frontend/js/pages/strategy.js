/** 策略回测页：Tab 1 (8套经典策略 + 参数 + 信号K线标注) | Tab 2 (回测引擎 + 基准对比 + 逐笔明细 + 绩效归因 + 保存与多组对比) */
import { html, AppContext } from "../state.js";
import { apiGet, apiPost, fmtPrice, fmtPct, pctClass, pillClass, getUpDownColors } from "../api.js";
import { KlineChart, EChartBox, DisclaimerBanner } from "../components/charts.js";

const React = window.React;

const QUICK_SYMBOLS = [
  { symbol: "sh600519", label: "贵州茅台 (sh600519)" },
  { symbol: "sz300750", label: "宁德时代 (sz300750)" },
  { symbol: "sz002594", label: "比亚迪 (sz002594)" },
  { symbol: "sh601318", label: "中国平安 (sh601318)" },
  { symbol: "sh688981", label: "中芯国际 (sh688981)" },
  { symbol: "sh000300", label: "沪深300指数 (sh000300)" },
  { symbol: "us.AAPL", label: "苹果 (us.AAPL)" },
  { symbol: "us.NVDA", label: "英伟达 (us.NVDA)" },
  { symbol: "us.TSLA", label: "特斯拉 (us.TSLA)" },
  { symbol: "us.BABA", label: "阿里巴巴 (us.BABA)" },
  { symbol: "cmd.GC", label: "COMEX黄金 (cmd.GC)" },
  { symbol: "cmd.CL", label: "WTI原油 (cmd.CL)" },
];

export function StrategyBacktestPage() {
  const { activeSymbol, openQuote, theme, colorMode, savedBacktests, saveBacktest, deleteBacktest } = React.useContext(AppContext);
  const [tab, setTab] = React.useState("backtest"); // backtest | signals | optimizer
  const [strategies, setStrategies] = React.useState([]);
  const [strategyId, setStrategyId] = React.useState("ma_cross");
  const [symbol, setSymbol] = React.useState(activeSymbol || "sh600519");
  const [symbolInput, setSymbolInput] = React.useState(activeSymbol || "sh600519");
  const [symbolHits, setSymbolHits] = React.useState([]);
  const [symDropOpen, setSymDropOpen] = React.useState(false);
  const [params, setParams] = React.useState({});

  React.useEffect(() => {
    const t = setTimeout(() => {
      apiGet(`/api/market/search?q=${encodeURIComponent(symbolInput)}`)
        .then((res) => setSymbolHits(res.items || []))
        .catch(() => {});
    }, 180);
    return () => clearTimeout(t);
  }, [symbolInput]);

  // Signal preview state
  const [sigResult, setSigResult] = React.useState(null);
  const [sigLoading, setSigLoading] = React.useState(false);

  // Backtest config state
  const [startDate, setStartDate] = React.useState(() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 1);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [initialCapital, setInitialCapital] = React.useState(100000);
  const [commissionPct, setCommissionPct] = React.useState(0.05); // 0.05%
  const [slippagePct, setSlippagePct] = React.useState(0.05);
  const [benchmarkSymbol, setBenchmarkSymbol] = React.useState("sh000300");

  const [btLoading, setBtLoading] = React.useState(false);
  const [btProgress, setBtProgress] = React.useState(0);
  const [btResult, setBtResult] = React.useState(null);
  const [btError, setBtError] = React.useState("");
  const [compareIds, setCompareIds] = React.useState([]);

  // Goal-Driven AI Multi-Factor Reverse Optimizer state
  const [goalReturn, setGoalReturn] = React.useState(8);
  const [goalMaxDD, setGoalMaxDD] = React.useState(10);
  const [goalSharpe, setGoalSharpe] = React.useState(0.8);
  const [goalRebal, setGoalRebal] = React.useState(10);
  const [goalTopN, setGoalTopN] = React.useState(8);
  const [goalStyle, setGoalStyle] = React.useState("balanced");
  const [optLoading, setOptLoading] = React.useState(false);
  const [optResult, setOptResult] = React.useState(null);
  const [optError, setOptError] = React.useState("");

  const runGoalOptimizer = React.useCallback(async () => {
    setOptLoading(true);
    setOptError("");
    try {
      const res = await apiPost("/api/factors/optimize-goal", {
        target_annual_return_pct: Number(goalReturn),
        max_drawdown_limit_pct: Number(goalMaxDD),
        min_sharpe: Number(goalSharpe),
        rebalance_days: Number(goalRebal),
        top_n: Number(goalTopN),
        style_preference: goalStyle,
      });
      setOptResult(res);
    } catch (e) {
      setOptError(e.message || "目标反推优化失败");
    } finally {
      setOptLoading(false);
    }
  }, [goalReturn, goalMaxDD, goalSharpe, goalRebal, goalTopN, goalStyle]);

  React.useEffect(() => {
    if (tab === "optimizer" && !optResult && !optLoading) {
      runGoalOptimizer();
    }
  }, [tab, optResult, optLoading, runGoalOptimizer]);

  React.useEffect(() => {
    apiGet("/api/strategies").then((res) => {
      const list = res.strategies || [];
      setStrategies(list);
      if (list.length) {
        const defaults = {};
        list[0].params.forEach((p) => { defaults[p.key] = p.default; });
        setParams(defaults);
      }
    });
  }, []);

  const currentStrategy = React.useMemo(
    () => strategies.find((s) => s.id === strategyId) || null,
    [strategies, strategyId]
  );

  const selectStrategy = (id) => {
    setStrategyId(id);
    const spec = strategies.find((s) => s.id === id);
    if (spec) {
      const defaults = {};
      spec.params.forEach((p) => { defaults[p.key] = p.default; });
      setParams(defaults);
    }
  };

  // Auto-match benchmark when symbol market changes
  React.useEffect(() => {
    if (symbol.startsWith("us.")) setBenchmarkSymbol("us.INX");
    else if (symbol.startsWith("cmd.")) setBenchmarkSymbol("cmd.GC");
    else setBenchmarkSymbol("sh000300");
  }, [symbol]);

  const loadSignals = React.useCallback(async () => {
    setSigLoading(true);
    setBtError("");
    try {
      const res = await apiPost("/api/strategies/signals", {
        symbol,
        strategy_id: strategyId,
        params,
        limit: 200,
      });
      setSigResult(res);
    } catch (e) {
      setBtError(e.message);
    } finally {
      setSigLoading(false);
    }
  }, [symbol, strategyId, params]);

  const runBacktest = React.useCallback(async () => {
    setBtLoading(true);
    setBtError("");
    setBtProgress(18);
    const timer = setInterval(() => {
      setBtProgress((p) => (p < 88 ? p + 12 : p));
    }, 180);
    try {
      const res = await apiPost("/api/backtest/run", {
        symbol,
        strategy_id: strategyId,
        params,
        start_date: startDate || null,
        end_date: endDate || null,
        initial_capital: Number(initialCapital),
        commission_rate: Number(commissionPct) / 100,
        slippage_rate: Number(slippagePct) / 100,
        benchmark_symbol: benchmarkSymbol,
      });
      setBtProgress(100);
      setBtResult(res);
    } catch (e) {
      setBtError(e.message || "回测运行失败");
    } finally {
      clearInterval(timer);
      setTimeout(() => setBtLoading(false), 180);
    }
  }, [symbol, strategyId, params, startDate, endDate, initialCapital, commissionPct, slippagePct, benchmarkSymbol]);

  // Run initial signals when switching to signals tab
  React.useEffect(() => {
    if (tab === "signals" && strategies.length && !sigResult) {
      loadSignals();
    }
  }, [tab, strategies.length, sigResult, loadSignals]);

  // Run one initial backtest automatically on first visit so user sees rich results right away
  const didAutoRun = React.useRef(false);
  React.useEffect(() => {
    if (strategies.length && !didAutoRun.current) {
      didAutoRun.current = true;
      runBacktest();
    }
  }, [strategies.length, runBacktest]);

  const equityOption = React.useMemo(() => {
    if (!btResult || !btResult.equity_curve) return null;
    const isDark = theme === "dark";
    const { up, down } = getUpDownColors(colorMode, theme);
    const gridColor = isDark ? "rgba(148,163,184,0.1)" : "rgba(15,23,42,0.06)";
    const curve = btResult.equity_curve;
    return {
      tooltip: { trigger: "axis" },
      legend: { top: 4, textStyle: { color: isDark ? "#cbd5e1" : "#334155" } },
      grid: [
        { left: 56, right: 20, top: 44, height: "48%" },
        { left: 56, right: 20, top: "68%", height: "22%" },
      ],
      xAxis: [
        { type: "category", data: curve.map((c) => c.date), axisLabel: { show: false }, axisLine: { lineStyle: { color: gridColor } } },
        { type: "category", gridIndex: 1, data: curve.map((c) => c.date), axisLabel: { fontSize: 10 }, axisLine: { lineStyle: { color: gridColor } } },
      ],
      yAxis: [
        { type: "value", name: "收益(%)", nameGap: 8, splitLine: { lineStyle: { color: gridColor } } },
        { type: "value", gridIndex: 1, name: "回撤(%)", nameGap: 8, splitNumber: 2, splitLine: { lineStyle: { color: gridColor } } },
      ],
      series: [
        {
          name: `${btResult.strategy_name} 收益(%)`,
          type: "line",
          showSymbol: false,
          lineStyle: { width: 2.2, color: "#2563eb" },
          areaStyle: { color: "rgba(37,99,235,0.12)" },
          data: curve.map((c) => c.return_pct),
        },
        {
          name: `基准 ${btResult.benchmark_name}(%)`,
          type: "line",
          showSymbol: false,
          lineStyle: { width: 1.8, type: "dashed", color: "#94a3b8" },
          data: curve.map((c) => c.benchmark_pct),
        },
        {
          name: "策略回撤(%)",
          type: "line",
          xAxisIndex: 1,
          yAxisIndex: 1,
          showSymbol: false,
          lineStyle: { width: 1.2, color: down },
          areaStyle: { color: `${down}30` },
          data: curve.map((c) => c.drawdown_pct),
        },
      ],
    };
  }, [btResult, theme, colorMode]);

  const monthlyOption = React.useMemo(() => {
    const rows = btResult?.attribution?.monthly_returns || [];
    if (!rows.length) return null;
    const isDark = theme === "dark";
    const { up, down } = getUpDownColors(colorMode, theme);
    const gridColor = isDark ? "rgba(148,163,184,0.1)" : "rgba(15,23,42,0.06)";
    return {
      tooltip: { trigger: "axis" },
      legend: { top: 2, textStyle: { color: isDark ? "#cbd5e1" : "#334155" } },
      grid: { left: 48, right: 16, top: 34, bottom: 26 },
      xAxis: { type: "category", data: rows.map((r) => r.month), axisLabel: { fontSize: 10 } },
      yAxis: { type: "value", axisLabel: { formatter: "{value}%" }, splitLine: { lineStyle: { color: gridColor } } },
      series: [
        {
          name: "策略月度收益(%)",
          type: "bar",
          data: rows.map((r) => ({ value: r.strategy_pct, itemStyle: { color: r.strategy_pct >= 0 ? up : down } })),
        },
        {
          name: "基准月度收益(%)",
          type: "line",
          smooth: true,
          lineStyle: { color: "#64748b", width: 1.6 },
          data: rows.map((r) => r.benchmark_pct),
        },
      ],
    };
  }, [btResult, theme, colorMode]);

  const compareOption = React.useMemo(() => {
    const selected = savedBacktests.filter((b) => compareIds.includes(b.run_id));
    if (selected.length < 2) return null;
    const isDark = theme === "dark";
    const dates = selected[0].equity_curve.map((p) => p.date);
    const palette = ["#2563eb", "#f59e0b", "#10b981", "#a855f7", "#ef4444"];
    return {
      tooltip: { trigger: "axis" },
      legend: { top: 4, textStyle: { color: isDark ? "#cbd5e1" : "#334155" } },
      grid: { left: 52, right: 18, top: 36, bottom: 26 },
      xAxis: { type: "category", data: dates },
      yAxis: { type: "value", axisLabel: { formatter: "{value}%" } },
      series: selected.map((b, i) => {
        const map = new Map(b.equity_curve.map((p) => [p.date, p.return_pct]));
        return {
          name: `${b.symbol_name}·${b.strategy_name}`,
          type: "line",
          showSymbol: false,
          lineStyle: { width: 2, color: palette[i % palette.length] },
          data: dates.map((d) => (map.has(d) ? map.get(d) : null)),
        };
      }),
    };
  }, [savedBacktests, compareIds, theme]);

  const optEquityOption = React.useMemo(() => {
    const curve = optResult?.best?.equity_curve || [];
    if (!curve.length) return null;
    const isDark = theme === "dark";
    const { down } = getUpDownColors(colorMode, theme);
    const gridColor = isDark ? "rgba(148,163,184,0.1)" : "rgba(15,23,42,0.06)";
    return {
      tooltip: { trigger: "axis" },
      legend: { top: 4, textStyle: { color: isDark ? "#cbd5e1" : "#334155" } },
      grid: [
        { left: 56, right: 20, top: 44, height: "48%" },
        { left: 56, right: 20, top: "68%", height: "22%" },
      ],
      xAxis: [
        { type: "category", data: curve.map((c) => c.date), axisLabel: { show: false }, axisLine: { lineStyle: { color: gridColor } } },
        { type: "category", gridIndex: 1, data: curve.map((c) => c.date), axisLabel: { fontSize: 10 }, axisLine: { lineStyle: { color: gridColor } } },
      ],
      yAxis: [
        { type: "value", name: "收益(%)", nameGap: 8, splitLine: { lineStyle: { color: gridColor } } },
        { type: "value", gridIndex: 1, name: "回撤(%)", nameGap: 8, splitNumber: 2, splitLine: { lineStyle: { color: gridColor } } },
      ],
      series: [
        {
          name: "AI 反推多因子组合收益(%)",
          type: "line",
          showSymbol: false,
          lineStyle: { width: 2.4, color: "#2563eb" },
          areaStyle: { color: "rgba(37,99,235,0.12)" },
          data: curve.map((c) => c.return_pct),
        },
        {
          name: "沪深300样本等权基准(%)",
          type: "line",
          showSymbol: false,
          lineStyle: { width: 1.7, type: "dashed", color: "#94a3b8" },
          data: curve.map((c) => c.benchmark_pct),
        },
        {
          name: "组合动态回撤(%)",
          type: "line",
          xAxisIndex: 1,
          yAxisIndex: 1,
          showSymbol: false,
          lineStyle: { width: 1.2, color: down },
          areaStyle: { color: `${down}30` },
          data: curve.map((c) => c.drawdown_pct),
        },
      ],
    };
  }, [optResult, theme, colorMode]);

  const optWeightOption = React.useMemo(() => {
    const ws = optResult?.best?.weights || [];
    if (!ws.length) return null;
    const isDark = theme === "dark";
    return {
      tooltip: { trigger: "item", formatter: "{b}: {c}%" },
      legend: { bottom: 2, textStyle: { color: isDark ? "#cbd5e1" : "#334155", fontSize: 11 } },
      series: [
        {
          type: "pie",
          radius: ["44%", "70%"],
          center: ["50%", "44%"],
          label: { formatter: "{b}\n{c}%", fontSize: 11 },
          data: ws.map((w) => ({ name: w.name.split("（")[0], value: w.weight_pct })),
        },
      ],
    };
  }, [optResult, theme]);

  const exportSavedJson = () => {
    const blob = new Blob([JSON.stringify(savedBacktests, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `quantscope_backtests_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return html`
    <div style=${{ display: "flex", flexDirection: "column", gap: 16 }}>
      <!-- 顶部 Tab 切换 -->
      <div className="card" style=${{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <h2 className="card-title">量化策略与回测引擎</h2>
          <div className="card-subtitle">内置 ${strategies.length} 套经典策略模板 · 支持自定义参数、信号标注、手续费/滑点模拟与多组结果对比</div>
        </div>
        <div className="tabs">
          <button className=${`tab-btn ${tab === "backtest" ? "active" : ""}`} onClick=${() => setTab("backtest")}>回测引擎与对比</button>
          <button className=${`tab-btn ${tab === "signals" ? "active" : ""}`} onClick=${() => setTab("signals")}>策略模板与信号标注（${strategies.length}）</button>
          <button className=${`tab-btn ${tab === "optimizer" ? "active" : ""}`} onClick=${() => setTab("optimizer")}>✦ 目标反推多因子组合（AI选因子）</button>
        </div>
      </div>

      <!-- TAB 3: 目标导向 AI 反推多因子组合 -->
      ${tab === "optimizer" && html`
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">目标导向多因子组合反推引擎 <span className="pill pill-accent">量价 + 基本面 10 因子库自动寻优</span></h3>
              <div className="card-subtitle">先设定您期望的年化收益率、最大回撤上限、夏普比率与调仓频次，引擎自动在因子库中搜索最优多因子配比与持仓组合</div>
            </div>
          </div>

          <div className="form-grid">
            <div className="field">
              <label>目标年化收益率 ≥ (%)</label>
              <input type="number" min="-5" max="60" step="1" value=${goalReturn} onChange=${(e) => setGoalReturn(Number(e.target.value))} />
            </div>
            <div className="field">
              <label>最大回撤上限 ≤ (%)</label>
              <input type="number" min="3" max="40" step="1" value=${goalMaxDD} onChange=${(e) => setGoalMaxDD(Number(e.target.value))} />
            </div>
            <div className="field">
              <label>最低夏普比率 ≥</label>
              <input type="number" min="0" max="3" step="0.1" value=${goalSharpe} onChange=${(e) => setGoalSharpe(Number(e.target.value))} />
            </div>
            <div className="field">
              <label>调仓频次（交易日）</label>
              <select value=${goalRebal} onChange=${(e) => setGoalRebal(Number(e.target.value))}>
                <option value="5">每 5 个交易日（周度）</option>
                <option value="10">每 10 个交易日（双周）</option>
                <option value="20">每 20 个交易日（月度）</option>
                <option value="60">每 60 个交易日（季度）</option>
              </select>
            </div>
            <div className="field">
              <label>组合持仓股数</label>
              <select value=${goalTopN} onChange=${(e) => setGoalTopN(Number(e.target.value))}>
                <option value="5">精选 5 只</option>
                <option value="8">均衡 8 只</option>
                <option value="10">分散 10 只</option>
                <option value="12">稳健 12 只</option>
              </select>
            </div>
            <div className="field">
              <label>风格倾向约束</label>
              <select value=${goalStyle} onChange=${(e) => setGoalStyle(e.target.value)}>
                <option value="balanced">均衡配置（全因子库）</option>
                <option value="defensive">偏向低波防御（控制回撤）</option>
                <option value="value">偏向基本面价值（EP/BP）</option>
                <option value="growth">偏向动量成长弹性</option>
              </select>
            </div>
          </div>

          <div style=${{ marginTop: 14, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <button className="btn btn-primary" disabled=${optLoading} onClick=${runGoalOptimizer}>
              ${optLoading ? "正在搜索 120+ 组多因子配方..." : "✦ 反推最优因子组合"}
            </button>
            <button className="btn btn-secondary btn-sm" onClick=${() => { setGoalReturn(5); setGoalMaxDD(10); setGoalSharpe(0.6); setGoalStyle("defensive"); }}>稳健预设（年化5% / 回撤≤10%）</button>
            <button className="btn btn-secondary btn-sm" onClick=${() => { setGoalReturn(15); setGoalMaxDD(15); setGoalSharpe(1.0); setGoalStyle("balanced"); }}>进取预设（年化15% / 夏普≥1.0）</button>
          </div>
          ${optError && html`<div className="disclaimer-banner" style=${{ marginTop: 12 }}>${optError}</div>`}
        </div>

        ${optLoading && html`<div className="card"><div className="skeleton" style=${{ height: 280 }} /></div>`}

        ${!optLoading && optResult && html`
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">反推结果诊断（已搜索 ${optResult.candidates_searched} 组候选因子组合 · 样本池 ${optResult.sample_size} 只沪深300代表股）</h3>
              <div style=${{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <span className=${optResult.best.met_return ? "pill pill-up" : "pill pill-warn"}>目标年化 ${optResult.best.met_return ? "✓ 达标" : "△ 未完全达标"}</span>
                <span className=${optResult.best.met_drawdown ? "pill pill-up" : "pill pill-warn"}>回撤上限 ${optResult.best.met_drawdown ? "✓ 达标" : "△ 超出上限"}</span>
                <span className=${optResult.best.met_sharpe ? "pill pill-up" : "pill pill-warn"}>夏普下限 ${optResult.best.met_sharpe ? "✓ 达标" : "△ 未达标"}</span>
              </div>
            </div>

            <div className="kpi-grid">
              <div className="kpi-box"><div className="kpi-label">反推组合年化收益</div><div className=${`kpi-val num ${pctClass(optResult.best.metrics.annual_return_pct)}`}>${fmtPct(optResult.best.metrics.annual_return_pct)}</div></div>
              <div className="kpi-box"><div className="kpi-label">区间总收益</div><div className=${`kpi-val num ${pctClass(optResult.best.metrics.total_return_pct)}`}>${fmtPct(optResult.best.metrics.total_return_pct)}</div></div>
              <div className="kpi-box"><div className="kpi-label">相对等权基准超额</div><div className=${`kpi-val num ${pctClass(optResult.best.metrics.excess_return_pct)}`}>${fmtPct(optResult.best.metrics.excess_return_pct)}</div></div>
              <div className="kpi-box"><div className="kpi-label">组合最大回撤</div><div className="kpi-val num text-down">${optResult.best.metrics.max_drawdown_pct}%</div></div>
              <div className="kpi-box"><div className="kpi-label">夏普比率</div><div className="kpi-val num">${optResult.best.metrics.sharpe_ratio}</div></div>
              <div className="kpi-box"><div className="kpi-label">年化波动率 / 日胜率</div><div className="kpi-val num" style=${{ fontSize: 16 }}>${optResult.best.metrics.volatility_pct}% / ${optResult.best.metrics.win_day_pct}%</div></div>
            </div>

            <div className="takeaway-box" style=${{ marginTop: 12 }}>
              ${optResult.diagnosis.map((line, i) => html`<div key=${i}>• ${line}</div>`)}
            </div>
            <${DisclaimerBanner} compact=${true} />
          </div>

          <div className="grid-2">
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">最优因子权重配方</h3>
                <span className="card-subtitle">横截面 Z-Score 标准化后加权打分</span>
              </div>
              <${EChartBox} option=${optWeightOption} height=${260} />
              <div style=${{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
                ${optResult.best.weights.map(
                  (w) => html`<span key=${w.factor_id} className="pill pill-accent">${w.name}：${w.weight_pct}%（${w.category}）</span>`
                )}
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <h3 className="card-title">当期按该因子配方选出的 Top ${optResult.goals.top_n} 持仓</h3>
                <span className="card-subtitle">点击个股查看行情详情</span>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead><tr><th>#</th><th>股票</th><th>行业</th><th className="right">综合因子得分</th><th className="right">等权仓位</th></tr></thead>
                  <tbody>
                    ${optResult.best.holdings.map(
                      (h) => html`
                        <tr key=${h.symbol} className="clickable" onClick=${() => openQuote(h.symbol)}>
                          <td className="num">${h.rank}</td>
                          <td><strong>${h.name}</strong> <span style=${{ fontSize: 11, color: "var(--text-muted)" }}>${h.symbol}</span></td>
                          <td><span className="pill pill-neutral">${h.sector}</span></td>
                          <td className="right num text-up">${h.score >= 0 ? "+" : ""}${h.score}</td>
                          <td className="right num">${h.weight_pct}%</td>
                        </tr>
                      `
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h3 className="card-title">反推多因子组合净值曲线 vs 等权基准 & 回撤</h3>
            </div>
            <${EChartBox} option=${optEquityOption} height=${350} />
          </div>

          ${optResult.alternatives?.length > 0 && html`
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">备选高匹配度因子配方（Top 3 候选对比）</h3>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead><tr><th>候选配方</th><th className="right">年化收益</th><th className="right">最大回撤</th><th className="right">夏普比率</th><th className="right">相对基准超额</th><th>是否全达标</th></tr></thead>
                  <tbody>
                    ${optResult.alternatives.map(
                      (alt, idx) => html`
                        <tr key=${idx}>
                          <td>${alt.weights.map((w) => `${w.name.split("（")[0]}(${w.weight_pct}%)`).join(" + ")}</td>
                          <td className=${`right num ${pctClass(alt.metrics.annual_return_pct)}`}>${fmtPct(alt.metrics.annual_return_pct)}</td>
                          <td className="right num text-down">${alt.metrics.max_drawdown_pct}%</td>
                          <td className="right num">${alt.metrics.sharpe_ratio}</td>
                          <td className=${`right num ${pctClass(alt.metrics.excess_return_pct)}`}>${fmtPct(alt.metrics.excess_return_pct)}</td>
                          <td><span className=${alt.all_met ? "pill pill-up" : "pill pill-neutral"}>${alt.all_met ? "全部达标" : "接近最优"}</span></td>
                        </tr>
                      `
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          `}
        `}
      `}

      <!-- 8 套经典策略卡片选择区（仅在回测/信号 Tab 显示） -->
      ${tab !== "optimizer" && html`<div className="card">
        <div className="card-header" style=${{ marginBottom: 10 }}>
          <h3 className="card-title">选择策略模板</h3>
          ${currentStrategy && html`<span className="pill pill-accent">${currentStrategy.category} · ${currentStrategy.difficulty}</span>`}
        </div>
        <div className="grid-4">
          ${strategies.map(
            (s) => html`
              <div
                key=${s.id}
                onClick=${() => selectStrategy(s.id)}
                style=${{
                  padding: "10px 12px",
                  borderRadius: 8,
                  border: `1.5px solid ${s.id === strategyId ? "var(--accent)" : "var(--border)"}`,
                  background: s.id === strategyId ? "var(--accent-soft)" : "var(--bg-subtle)",
                  cursor: "pointer",
                  transition: "all 0.15s",
                }}
              >
                <div style=${{ fontWeight: 600, fontSize: 13 }}>${s.name}</div>
                <div style=${{ fontSize: 11, color: "var(--text-muted)", marginTop: 3 }}>${s.category} · ${s.difficulty}</div>
              </div>
            `
          )}
        </div>

        ${currentStrategy && html`
          <div className="takeaway-box" style=${{ marginTop: 12 }}>
            <div><strong>策略逻辑：</strong>${currentStrategy.description}</div>
            <div><strong>买入规则：</strong>${currentStrategy.rules.buy} ｜ <strong>卖出规则：</strong>${currentStrategy.rules.sell}</div>
          </div>
        `}
      </div>`}

      <!-- 参数与回测配置表单 -->
      ${tab !== "optimizer" && html`<div className="card">
        <div className="card-header">
          <h3 className="card-title">${tab === "backtest" ? "回测与策略参数配置" : "策略参数与标的设置"}</h3>
        </div>
        <div className="form-grid">
          <div className="field" style=${{ position: "relative" }}>
            <label>标的（支持全 A 股中文/代码/拼音）</label>
            <input
              value=${symbolInput}
              onFocus=${() => setSymDropOpen(true)}
              onBlur=${() => setTimeout(() => setSymDropOpen(false), 180)}
              onChange=${(e) => {
                setSymbolInput(e.target.value);
                setSymbol(e.target.value);
                setSymDropOpen(true);
              }}
              placeholder="如 万科、600438、sh510300、AAPL"
            />
            ${symDropOpen && symbolHits.length > 0 && html`
              <div className="search-dropdown" style=${{ top: "calc(100% + 4px)" }}>
                ${symbolHits.slice(0, 10).map(
                  (h) => html`
                    <div
                      key=${h.symbol}
                      className="search-item"
                      onMouseDown=${() => {
                        setSymbol(h.symbol);
                        setSymbolInput(`${h.name} (${h.symbol})`);
                        setSymDropOpen(false);
                      }}
                    >
                      <div>
                        <div style=${{ fontWeight: 600, fontSize: 12 }}>${h.name}</div>
                        <div style=${{ fontSize: 11, color: "var(--text-muted)" }}>${h.symbol}</div>
                      </div>
                      <span className="pill pill-neutral">${h.sector || h.market}</span>
                    </div>
                  `
                )}
              </div>
            `}
          </div>

          ${(currentStrategy?.params || []).map(
            (p) => html`
              <div key=${p.key} className="field">
                <label>${p.label}</label>
                <input
                  type="number"
                  min=${p.min}
                  max=${p.max}
                  step=${p.step}
                  value=${params[p.key] ?? p.default}
                  onChange=${(e) => setParams((prev) => ({ ...prev, [p.key]: Number(e.target.value) }))}
                />
              </div>
            `
          )}

          ${tab === "backtest" && html`
            <div className="field">
              <label>开始日期</label>
              <input type="date" value=${startDate} onChange=${(e) => setStartDate(e.target.value)} />
            </div>
            <div className="field">
              <label>结束日期</label>
              <input type="date" value=${endDate} onChange=${(e) => setEndDate(e.target.value)} />
            </div>
            <div className="field">
              <label>初始资金</label>
              <input type="number" min="1000" step="10000" value=${initialCapital} onChange=${(e) => setInitialCapital(Number(e.target.value))} />
            </div>
            <div className="field">
              <label>手续费率(%)</label>
              <input type="number" min="0" max="2" step="0.01" value=${commissionPct} onChange=${(e) => setCommissionPct(Number(e.target.value))} />
            </div>
            <div className="field">
              <label>滑点(%)</label>
              <input type="number" min="0" max="2" step="0.01" value=${slippagePct} onChange=${(e) => setSlippagePct(Number(e.target.value))} />
            </div>
            <div className="field">
              <label>对比基准</label>
              <select value=${benchmarkSymbol} onChange=${(e) => setBenchmarkSymbol(e.target.value)}>
                <option value="sh000300">沪深300 (sh000300)</option>
                <option value="sh000001">上证指数 (sh000001)</option>
                <option value="us.INX">标普500 (us.INX)</option>
                <option value="us.IXIC">纳斯达克 (us.IXIC)</option>
                <option value="cmd.GC">COMEX黄金 (cmd.GC)</option>
              </select>
            </div>
          `}
        </div>

        <div style=${{ marginTop: 14, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          ${tab === "backtest"
            ? html`
                <button className="btn btn-primary" disabled=${btLoading} onClick=${runBacktest}>
                  ${btLoading ? "正在运行回测..." : "▶ 运行量化回测"}
                </button>
                ${btResult && html`
                  <button className="btn btn-secondary" onClick=${() => saveBacktest(btResult)}>
                    保存本次回测结果
                  </button>
                `}
              `
            : html`
                <button className="btn btn-primary" disabled=${sigLoading} onClick=${loadSignals}>
                  ${sigLoading ? "生成信号中..." : "生成 K 线买卖信号"}
                </button>
                <button className="btn btn-secondary" onClick=${() => { setTab("backtest"); runBacktest(); }}>
                  用当前参数执行回测 →
                </button>
              `}
        </div>

        ${btLoading && html`
          <div style=${{ marginTop: 12 }}>
            <div style=${{ fontSize: 12, color: "var(--text-muted)", marginBottom: 4 }}>
              回测执行进度：正在拉取历史 K 线、生成策略信号并计算基准对比 (${btProgress}%)
            </div>
            <div className="progress-track"><div className="progress-bar" style=${{ width: `${btProgress}%` }} /></div>
          </div>
        `}

        ${btError && html`<div className="disclaimer-banner" style=${{ marginTop: 12 }}>${btError}</div>`}
      </div>`}

      <!-- TAB 1: 信号 K 线标注视图 -->
      ${tab === "signals" && sigResult && html`
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">${sigResult.name}（${sigResult.symbol}）— ${sigResult.strategy.name} 买卖点标注</h3>
            <span className="pill pill-neutral">共 ${sigResult.signals.length} 个信号</span>
          </div>
          <${KlineChart} bars=${sigResult.bars} indicators=${sigResult.indicators} overlay="MA" signals=${sigResult.signals} height=${390} />
          <div className="takeaway-box" style=${{ marginTop: 10 }}>
            <div><strong>信号解读：</strong>${sigResult.takeaway}</div>
          </div>
          <div className="table-wrap" style=${{ marginTop: 12 }}>
            <table className="data-table">
              <thead>
                <tr><th>日期</th><th>方向</th><th className="right">触发价格</th><th>触发规则说明</th></tr>
              </thead>
              <tbody>
                ${sigResult.signals.slice(-20).reverse().map(
                  (s, idx) => html`
                    <tr key=${idx}>
                      <td className="num">${s.date}</td>
                      <td><span className=${s.type === "BUY" ? "pill pill-up" : "pill pill-down"}>${s.type === "BUY" ? "买入信号" : "卖出信号"}</span></td>
                      <td className="right num">${fmtPrice(s.price)}</td>
                      <td>${s.reason}</td>
                    </tr>
                  `
                )}
              </tbody>
            </table>
          </div>
        </div>
      `}

      <!-- TAB 2: 完整回测报告 + 归因 + 多组对比 -->
      ${tab === "backtest" && btResult && html`
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              回测绩效报告：${btResult.symbol_name} · ${btResult.strategy_name}
            </h3>
            <span className="card-subtitle">${btResult.start_date} 至 ${btResult.end_date} · 初始资金 ${Number(btResult.initial_capital).toLocaleString()}</span>
          </div>

          <!-- 核心绩效指标卡片 -->
          <div className="kpi-grid">
            <div className="kpi-box"><div className="kpi-label">总收益率</div><div className=${`kpi-val num ${pctClass(btResult.metrics.total_return_pct)}`}>${fmtPct(btResult.metrics.total_return_pct)}</div></div>
            <div className="kpi-box"><div className="kpi-label">年化收益率</div><div className=${`kpi-val num ${pctClass(btResult.metrics.annual_return_pct)}`}>${fmtPct(btResult.metrics.annual_return_pct)}</div></div>
            <div className="kpi-box"><div className="kpi-label">基准收益 (${btResult.benchmark_name})</div><div className=${`kpi-val num ${pctClass(btResult.metrics.benchmark_return_pct)}`}>${fmtPct(btResult.metrics.benchmark_return_pct)}</div></div>
            <div className="kpi-box"><div className="kpi-label">超额收益</div><div className=${`kpi-val num ${pctClass(btResult.metrics.excess_return_pct)}`}>${fmtPct(btResult.metrics.excess_return_pct)}</div></div>
            <div className="kpi-box"><div className="kpi-label">最大回撤</div><div className="kpi-val num text-down">${btResult.metrics.max_drawdown_pct}%</div></div>
            <div className="kpi-box"><div className="kpi-label">夏普比率</div><div className="kpi-val num">${btResult.metrics.sharpe_ratio}</div></div>
            <div className="kpi-box"><div className="kpi-label">胜率 / 盈亏比</div><div className="kpi-val num" style=${{ fontSize: 16 }}>${btResult.metrics.win_rate_pct}% / ${btResult.metrics.profit_loss_ratio}</div></div>
            <div className="kpi-box"><div className="kpi-label">交易次数 / 期末权益</div><div className="kpi-val num" style=${{ fontSize: 16 }}>${btResult.metrics.trade_count} 笔 / ${Math.round(btResult.metrics.final_equity).toLocaleString()}</div></div>
          </div>

          <div className="takeaway-box" style=${{ marginTop: 12 }}>
            ${btResult.takeaways.map((t, i) => html`<div key=${i}>• ${t}</div>`)}
          </div>

          <${DisclaimerBanner} compact=${true} />

          <!-- 资金曲线 vs 基准 + 回撤图 -->
          <div style=${{ marginTop: 14 }}>
            <div className="card-title" style=${{ fontSize: 14, marginBottom: 6 }}>资金收益曲线 vs 基准 & 动态回撤</div>
            <${EChartBox} option=${equityOption} height=${360} />
          </div>
        </div>

        <!-- 买卖点 K 线 + 绩效归因 -->
        <div className="grid-2">
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">回测区间 K 线与买卖信号</h3>
              <span className="card-subtitle">共 ${btResult.signals.length} 个执行点</span>
            </div>
            <${KlineChart} bars=${btResult.bars} overlay="MA" signals=${btResult.signals} height=${300} />
          </div>

          <div className="card">
            <div className="card-header">
              <h3 className="card-title">基础绩效归因（月度收益与 Alpha/Beta）</h3>
              <span className="pill pill-accent">Alpha ${fmtPct(btResult.metrics.alpha_pct)} · Beta ${btResult.metrics.beta}</span>
            </div>
            <${EChartBox} option=${monthlyOption} height=${240} />
            <div className="takeaway-box" style=${{ marginTop: 8 }}>
              <div>
                盈利交易 <strong>${btResult.attribution.win_count}</strong> 笔（均盈 <strong>${btResult.attribution.avg_win}</strong>），
                亏损交易 <strong>${btResult.attribution.loss_count}</strong> 笔（均亏 <strong>${btResult.attribution.avg_loss}</strong>），
                总计手续费 <strong>${btResult.metrics.total_fees}</strong>。
              </div>
            </div>
          </div>
        </div>

        <!-- 逐笔交易明细表 -->
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">逐笔交易明细（${btResult.trades.length} 笔）</h3>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>买入日期</th>
                  <th>卖出日期</th>
                  <th className="right">买入价</th>
                  <th className="right">卖出价</th>
                  <th className="right">持仓天数</th>
                  <th className="right">盈亏金额</th>
                  <th className="right">收益率</th>
                  <th>平仓原因</th>
                </tr>
              </thead>
              <tbody>
                ${btResult.trades.map(
                  (t) => html`
                    <tr key=${t.id}>
                      <td className="num">${t.id}</td>
                      <td className="num">${t.entry_date}</td>
                      <td className="num">${t.exit_date}</td>
                      <td className="right num">${fmtPrice(t.entry_price)}</td>
                      <td className="right num">${fmtPrice(t.exit_price)}</td>
                      <td className="right num">${t.holding_days} 天</td>
                      <td className=${`right num ${pctClass(t.pnl)}`}>${t.pnl >= 0 ? "+" : ""}${t.pnl.toFixed(2)}</td>
                      <td className="right num"><span className=${pillClass(t.pnl_pct)}>${fmtPct(t.pnl_pct)}</span></td>
                      <td>${t.reason}</td>
                    </tr>
                  `
                )}
                ${!btResult.trades.length && html`<tr><td colSpan="9" style=${{ textAlign: "center", color: "var(--text-muted)", padding: 18 }}>该参数组合在所选区间内未产生完整交易，可尝试放宽阈值或延长时间区间。</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      `}

      <!-- 已保存的回测与多策略对比 -->
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">已保存的回测记录与对比（${savedBacktests.length}）</h3>
          <div style=${{ display: "flex", gap: 8 }}>
            ${savedBacktests.length > 0 && html`<button className="btn btn-secondary btn-sm" onClick=${exportSavedJson}>导出 JSON</button>`}
          </div>
        </div>
        ${savedBacktests.length === 0
          ? html`<div style=${{ fontSize: 13, color: "var(--text-muted)" }}>点击上方“保存本次回测结果”后，可勾选 2 个及以上记录进行收益曲线与指标横向对比（数据保存在本地浏览器）。</div>`
          : html`
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>对比</th>
                      <th>标的</th>
                      <th>策略</th>
                      <th>区间</th>
                      <th className="right">总收益</th>
                      <th className="right">年化</th>
                      <th className="right">最大回撤</th>
                      <th className="right">夏普</th>
                      <th className="right">胜率</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${savedBacktests.map((b) => {
                      const checked = compareIds.includes(b.run_id);
                      return html`
                        <tr key=${b.run_id}>
                          <td>
                            <input
                              type="checkbox"
                              checked=${checked}
                              onChange=${() =>
                                setCompareIds((prev) => (checked ? prev.filter((x) => x !== b.run_id) : [...prev, b.run_id]))
                              }
                            />
                          </td>
                          <td>${b.symbol_name} (${b.symbol})</td>
                          <td>${b.strategy_name}</td>
                          <td className="num" style=${{ fontSize: 12 }}>${b.start_date} ~ ${b.end_date}</td>
                          <td className=${`right num ${pctClass(b.metrics.total_return_pct)}`}>${fmtPct(b.metrics.total_return_pct)}</td>
                          <td className=${`right num ${pctClass(b.metrics.annual_return_pct)}`}>${fmtPct(b.metrics.annual_return_pct)}</td>
                          <td className="right num text-down">${b.metrics.max_drawdown_pct}%</td>
                          <td className="right num">${b.metrics.sharpe_ratio}</td>
                          <td className="right num">${b.metrics.win_rate_pct}%</td>
                          <td><button className="btn btn-secondary btn-sm" onClick=${() => deleteBacktest(b.run_id)}>删除</button></td>
                        </tr>
                      `;
                    })}
                  </tbody>
                </table>
              </div>
              ${compareOption && html`
                <div style=${{ marginTop: 14 }}>
                  <div className="card-title" style=${{ fontSize: 14, marginBottom: 6 }}>多策略累计收益率叠加对比</div>
                  <${EChartBox} option=${compareOption} height=${300} />
                </div>
              `}
            `}
      </div>
    </div>
  `;
}
