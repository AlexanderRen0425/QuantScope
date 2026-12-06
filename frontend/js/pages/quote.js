/** 行情详情页：K线(日/周/月/分钟)+MA/BOLL/MACD/KDJ/RSI + 分时图 + 五档盘口 + 基本信息 + 自选股 */
import { html, AppContext } from "../state.js";
import { apiGet, fmtPrice, fmtPct, fmtAmountYi, pctClass, pillClass, getUpDownColors } from "../api.js";
import { KlineChart, SubIndicatorChart, EChartBox } from "../components/charts.js";

const React = window.React;

export function QuotePage() {
  const {
    activeSymbol,
    setActiveSymbol,
    setPage,
    watchlist,
    toggleWatchlist,
    refreshTick,
    colorMode,
    theme,
    setDataStatus,
  } = React.useContext(AppContext);

  const [quote, setQuote] = React.useState(null);
  const [chartMode, setChartMode] = React.useState("kline"); // kline | intraday
  const [period, setPeriod] = React.useState("day");
  const [historyLimit, setHistoryLimit] = React.useState(1250); // ~5 years default for daily K-line
  const [overlay, setOverlay] = React.useState("MA");
  const [subInd, setSubInd] = React.useState("MACD");
  const [klineData, setKlineData] = React.useState(null);
  const [intradayData, setIntradayData] = React.useState(null);
  const [watchQuotes, setWatchQuotes] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");
  const [flash, setFlash] = React.useState("");
  const prevPriceRef = React.useRef(null);

  // Load real-time quote
  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await apiGet(`/api/quote/${encodeURIComponent(activeSymbol)}`);
        if (cancelled) return;
        const q = res.quote;
        if (prevPriceRef.current !== null && prevPriceRef.current !== q.price) {
          setFlash(q.price > prevPriceRef.current ? "flash-up" : "flash-down");
          setTimeout(() => setFlash(""), 1000);
        }
        prevPriceRef.current = q.price;
        setQuote(q);
        setDataStatus({ source: res.source, updatedAt: q.timestamp });
        setError("");
      } catch (e) {
        if (!cancelled) setError(e.message || "行情加载失败");
      }
    })();
    return () => { cancelled = true; };
  }, [activeSymbol, refreshTick, setDataStatus]);

  // Load K-line or Intraday
  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        if (chartMode === "kline") {
          const reqLimit = period === "day" ? historyLimit : (period === "week" ? 500 : (period === "month" ? 240 : 240));
          const res = await apiGet(`/api/quote/${encodeURIComponent(activeSymbol)}/kline?period=${period}&limit=${reqLimit}`);
          if (!cancelled) setKlineData(res);
        } else {
          const res = await apiGet(`/api/quote/${encodeURIComponent(activeSymbol)}/intraday`);
          if (!cancelled) setIntradayData(res);
        }
      } catch (e) {
        if (!cancelled) setError(e.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [activeSymbol, chartMode, period, historyLimit]);

  // Load Watchlist live prices
  React.useEffect(() => {
    if (!watchlist.length) {
      setWatchQuotes([]);
      return;
    }
    let cancelled = false;
    apiGet(`/api/market/quotes?symbols=${encodeURIComponent(watchlist.join(","))}`)
      .then((res) => { if (!cancelled) setWatchQuotes(res.items || []); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [watchlist, refreshTick]);

  const intradayOption = React.useMemo(() => {
    if (!intradayData || !intradayData.points || !intradayData.points.length) return null;
    const pts = intradayData.points;
    const isDark = theme === "dark";
    const { up, down } = getUpDownColors(colorMode, theme);
    const gridColor = isDark ? "rgba(148,163,184,0.1)" : "rgba(15,23,42,0.06)";
    const lastP = pts[pts.length - 1]?.price || intradayData.prev_close;
    const lineColor = lastP >= intradayData.prev_close ? up : down;

    return {
      animation: false,
      tooltip: { trigger: "axis" },
      legend: { top: 2, right: 10, textStyle: { fontSize: 11, color: isDark ? "#94a3b8" : "#64748b" } },
      grid: [
        { left: 56, right: 18, top: 32, height: "58%" },
        { left: 56, right: 18, top: "75%", height: "18%" },
      ],
      xAxis: [
        { type: "category", data: pts.map((p) => p.time), axisLine: { lineStyle: { color: gridColor } }, axisLabel: { fontSize: 10 } },
        { type: "category", gridIndex: 1, data: pts.map((p) => p.time), axisLabel: { show: false } },
      ],
      yAxis: [
        { type: "value", scale: true, splitLine: { lineStyle: { color: gridColor } }, axisLabel: { fontSize: 10 } },
        { type: "value", gridIndex: 1, splitNumber: 2, splitLine: { show: false }, axisLabel: { show: false } },
      ],
      series: [
        {
          name: "分时价",
          type: "line",
          showSymbol: false,
          lineStyle: { width: 2, color: lineColor },
          areaStyle: { color: `${lineColor}20` },
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: { type: "dashed", color: "#94a3b8" },
            label: { position: "insideEndTop", formatter: "昨收 {c}", fontSize: 11 },
            data: [{ yAxis: intradayData.prev_close, name: "昨收" }],
          },
          data: pts.map((p) => p.price),
        },
        {
          name: "分时均价",
          type: "line",
          showSymbol: false,
          lineStyle: { width: 1.4, color: "#f59e0b" },
          data: pts.map((p) => p.avg_price),
        },
        {
          name: "成交量",
          type: "bar",
          xAxisIndex: 1,
          yAxisIndex: 1,
          itemStyle: { color: isDark ? "#3b82f688" : "#2563eb66" },
          data: pts.map((p) => p.volume),
        },
      ],
    };
  }, [intradayData, theme, colorMode]);

  const inWatchlist = watchlist.includes(activeSymbol);
  const indSummary = klineData?.indicators?.summary;

  return html`
    <div style=${{ display: "flex", flexDirection: "column", gap: 16 }}>
      ${error && html`<div className="disclaimer-banner">${error}</div>`}

      <!-- 标的头部实时卡片 -->
      <div className=${`card ${flash}`}>
        <div style=${{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 14, flexWrap: "wrap" }}>
          <div>
            <div style=${{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <h1 style=${{ margin: 0, fontSize: 22, fontWeight: 700 }}>${quote?.name || activeSymbol}</h1>
              <span className="pill pill-neutral">${activeSymbol}</span>
              <span className="pill pill-accent">${quote?.market || "--"} · ${quote?.sector || "--"}</span>
            </div>
            <div style=${{ display: "flex", alignItems: "baseline", gap: 14, marginTop: 8, flexWrap: "wrap" }}>
              <span className=${`num ${pctClass(quote?.pct_change)}`} style=${{ fontSize: 32, fontWeight: 800 }}>
                ${fmtPrice(quote?.price)}
              </span>
              <span className=${`num ${pctClass(quote?.pct_change)}`} style=${{ fontSize: 16, fontWeight: 600 }}>
                ${quote?.change >= 0 ? "+" : ""}${fmtPrice(quote?.change)} (${fmtPct(quote?.pct_change)})
              </span>
              <span style=${{ fontSize: 12, color: "var(--text-muted)" }}>更新时间：${quote?.timestamp || "--"}</span>
            </div>
          </div>

          <div style=${{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className=${`btn ${inWatchlist ? "btn-secondary" : "btn-primary"}`} onClick=${() => toggleWatchlist(activeSymbol)}>
              ${inWatchlist ? "★ 已在自选" : "☆ 加入自选"}
            </button>
            <button className="btn btn-secondary" onClick=${() => setPage("strategy")}>
              运行策略回测 →
            </button>
          </div>
        </div>

        <!-- 关键行情摘要指标 -->
        <div className="kpi-grid" style=${{ marginTop: 14 }}>
          <div className="kpi-box"><div className="kpi-label">今开 / 昨收</div><div className="num" style=${{ fontWeight: 600 }}>${fmtPrice(quote?.open)} / ${fmtPrice(quote?.prev_close)}</div></div>
          <div className="kpi-box"><div className="kpi-label">最高 / 最低</div><div className="num" style=${{ fontWeight: 600 }}>${fmtPrice(quote?.high)} / ${fmtPrice(quote?.low)}</div></div>
          <div className="kpi-box"><div className="kpi-label">成交额</div><div className="num" style=${{ fontWeight: 600 }}>${fmtAmountYi(quote?.amount)}</div></div>
          <div className="kpi-box"><div className="kpi-label">市盈率 PE</div><div className="num" style=${{ fontWeight: 600 }}>${quote?.pe > 0 ? quote.pe.toFixed(2) : "--"}</div></div>
          <div className="kpi-box"><div className="kpi-label">市净率 PB</div><div className="num" style=${{ fontWeight: 600 }}>${quote?.pb > 0 ? quote.pb.toFixed(2) : "--"}</div></div>
          <div className="kpi-box"><div className="kpi-label">总市值(亿) / 换手率</div><div className="num" style=${{ fontWeight: 600 }}>${quote?.market_cap > 0 ? quote.market_cap.toFixed(0) : "--"} / ${quote?.turnover_rate > 0 ? quote.turnover_rate + "%" : "--"}</div></div>
        </div>
      </div>

      <!-- 主图区 + 右侧盘口/自选 -->
      <div className="quote-layout">
        <div className="card" style=${{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div className="card-header" style=${{ marginBottom: 0 }}>
            <div className="tabs">
              <button className=${`tab-btn ${chartMode === "intraday" ? "active" : ""}`} onClick=${() => setChartMode("intraday")}>分时</button>
              ${[
                ["day", "日K"],
                ["week", "周K"],
                ["month", "月K"],
                ...(quote?.market === "A股" ? [["m5", "5分"], ["m15", "15分"], ["m60", "60分"]] : []),
              ].map(
                ([p, label]) => html`
                  <button
                    key=${p}
                    className=${`tab-btn ${chartMode === "kline" && period === p ? "active" : ""}`}
                    onClick=${() => { setChartMode("kline"); setPeriod(p); }}
                  >${label}</button>
                `
              )}
            </div>

            ${chartMode === "kline" && html`
              <div style=${{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                ${period === "day" && html`
                  <div className="tabs" title="日K历史区间（图表支持滚轮缩放与向左拖拽回看）">
                    ${[
                      [250, "1年"],
                      [750, "3年"],
                      [1250, "5年"],
                      [2400, "10年"],
                    ].map(
                      ([lim, lbl]) => html`
                        <button key=${lim} className=${`tab-btn ${historyLimit === lim ? "active" : ""}`} onClick=${() => setHistoryLimit(lim)}>${lbl}</button>
                      `
                    )}
                  </div>
                `}
                <div className="tabs">
                  ${["MA", "BOLL", "NONE"].map(
                    (ov) => html`
                      <button key=${ov} className=${`tab-btn ${overlay === ov ? "active" : ""}`} onClick=${() => setOverlay(ov)}>
                        ${ov === "NONE" ? "裸K" : ov}
                      </button>
                    `
                  )}
                </div>
                <div className="tabs">
                  ${["MACD", "KDJ", "RSI"].map(
                    (si) => html`
                      <button key=${si} className=${`tab-btn ${subInd === si ? "active" : ""}`} onClick=${() => setSubInd(si)}>${si}</button>
                    `
                  )}
                </div>
              </div>
            `}
          </div>

          ${loading
            ? html`<div className="skeleton" style=${{ height: 420 }} />`
            : chartMode === "kline"
            ? html`
                <${KlineChart} bars=${klineData?.bars || []} indicators=${klineData?.indicators} overlay=${overlay} height=${360} />
                <${SubIndicatorChart} indicators=${klineData?.indicators} type=${subInd} height=${165} />
              `
            : html`<${EChartBox} option=${intradayOption} height=${420} />`}

          <!-- 技术面数值解读 -->
          ${indSummary && html`
            <div className="takeaway-box">
              <div>
                <strong>技术量化解读（${klineData?.name}）：</strong>
                近 20 根 K 线涨跌 <strong className=${pctClass(indSummary.return_20d_pct)}>${fmtPct(indSummary.return_20d_pct)}</strong>，
                近 60 根涨跌 <strong className=${pctClass(indSummary.return_60d_pct)}>${fmtPct(indSummary.return_60d_pct)}</strong>，
                样本区间最大回撤 <strong className="text-down">${indSummary.period_max_drawdown_pct}%</strong>，
                年化波动率 <strong>${indSummary.annual_volatility_pct}%</strong>。
              </div>
              <div>
                当前均线状态：<strong>${indSummary.ma_trend}</strong> ｜ MACD 状态：<strong>${indSummary.macd_state}</strong> ｜ RSI(14)：<strong>${indSummary.latest_rsi14}</strong>
                ${indSummary.latest_rsi14 >= 70 ? "（偏超买区间）" : indSummary.latest_rsi14 <= 30 ? "（偏超卖区间）" : "（中性区间）"}。
              </div>
            </div>
          `}
        </div>

        <!-- 右侧：五档盘口 + 自选列表 -->
        <div style=${{ display: "flex", flexDirection: "column", gap: 16 }}>
          ${quote?.bids?.length > 0 && html`
            <div className="card">
              <div className="card-header" style=${{ marginBottom: 8 }}>
                <h3 className="card-title" style=${{ fontSize: 14 }}>实时五档盘口</h3>
                <span className="card-subtitle">价格 / 手数</span>
              </div>
              <div style=${{ display: "flex", flexDirection: "column", gap: 2 }}>
                ${[...(quote.asks || [])].reverse().map(
                  (a, idx) => html`
                    <div key=${`a${idx}`} className="orderbook-row num">
                      <span style=${{ color: "var(--text-muted)" }}>卖${quote.asks.length - idx}</span>
                      <span className=${pctClass(a.price - quote.prev_close)}>${fmtPrice(a.price)}</span>
                      <span>${a.volume}</span>
                    </div>
                  `
                )}
                <div style=${{ borderTop: "1px dashed var(--border)", margin: "4px 0" }} />
                ${(quote.bids || []).map(
                  (b, idx) => html`
                    <div key=${`b${idx}`} className="orderbook-row num">
                      <span style=${{ color: "var(--text-muted)" }}>买${idx + 1}</span>
                      <span className=${pctClass(b.price - quote.prev_close)}>${fmtPrice(b.price)}</span>
                      <span>${b.volume}</span>
                    </div>
                  `
                )}
              </div>
            </div>
          `}

          <div className="card" style=${{ flex: 1 }}>
            <div className="card-header" style=${{ marginBottom: 8 }}>
              <h3 className="card-title" style=${{ fontSize: 14 }}>自选标的（${watchlist.length}）</h3>
              <span className="card-subtitle">本地持久保存</span>
            </div>
            <div style=${{ display: "flex", flexDirection: "column", gap: 4 }}>
              ${watchQuotes.map(
                (w) => html`
                  <div
                    key=${w.symbol}
                    style=${{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "7px 8px",
                      borderRadius: 6,
                      cursor: "pointer",
                      background: w.symbol === activeSymbol ? "var(--accent-soft)" : "transparent",
                    }}
                    onClick=${() => setActiveSymbol(w.symbol)}
                  >
                    <div style=${{ minWidth: 0 }}>
                      <div style=${{ fontWeight: 600, fontSize: 13 }}>${w.name}</div>
                      <div style=${{ fontSize: 11, color: "var(--text-muted)" }}>${w.symbol}</div>
                    </div>
                    <div style=${{ textAlign: "right" }} className="num">
                      <div style=${{ fontWeight: 600, fontSize: 13 }}>${fmtPrice(w.price)}</div>
                      <div className=${pctClass(w.pct_change)} style=${{ fontSize: 11 }}>${fmtPct(w.pct_change)}</div>
                    </div>
                    <button
                      title="移出自选"
                      style=${{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer", padding: "2px 4px" }}
                      onClick=${(e) => { e.stopPropagation(); toggleWatchlist(w.symbol); }}
                    >✕</button>
                  </div>
                `
              )}
              ${!watchQuotes.length && html`<div style=${{ fontSize: 12, color: "var(--text-muted)", padding: 12 }}>${watchlist.length > 0 ? "正在加载自选标的实时行情..." : "暂无自选标的，可点击上方“加入自选”。"}</div>`}
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}
