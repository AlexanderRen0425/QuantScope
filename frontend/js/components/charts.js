/** Reusable chart & UI components: Sparkline, EChartBox, Lightweight KlineChart, IntradayChart, Disclaimer */
import { html, AppContext } from "../state.js";
import { getUpDownColors } from "../api.js";

const React = window.React;

export function DisclaimerBanner({ compact = false }) {
  return html`
    <div className="disclaimer-banner" style=${compact ? { marginTop: 10 } : {}}>
      <strong>免责声明：</strong>本平台仅用于量化研究与学习交流，所有策略信号与回测结果不构成投资建议。市场有风险，投资需谨慎。
    </div>
  `;
}

export function SkeletonGrid({ count = 4, height = 96 }) {
  return html`
    <div className="grid-auto-cards">
      ${Array.from({ length: count }).map(
        (_, i) => html`<div key=${i} className="skeleton" style=${{ height: `${height}px` }} />`
      )}
    </div>
  `;
}

export function Sparkline({ data = [], positive = true, width = 88, height = 28 }) {
  const { colorMode, theme } = React.useContext(AppContext);
  if (!data || data.length < 2) return null;
  const { up, down } = getUpDownColors(colorMode, theme);
  const stroke = positive ? up : down;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const pts = data
    .map((v, i) => {
      const x = (i / (data.length - 1)) * width;
      const y = height - ((v - min) / span) * (height - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return html`
    <svg width=${width} height=${height} viewBox=${`0 0 ${width} ${height}`} style=${{ display: "block", flexShrink: 0 }}>
      <polyline fill="none" stroke=${stroke} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" points=${pts} />
    </svg>
  `;
}

export function EChartBox({ option, height = 320, onClick }) {
  const ref = React.useRef(null);
  const chartRef = React.useRef(null);
  const { theme } = React.useContext(AppContext);

  React.useEffect(() => {
    if (!ref.current || !window.echarts) return;
    const chart = window.echarts.init(ref.current, null, { renderer: "canvas" });
    chartRef.current = chart;
    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(ref.current);
    return () => {
      ro.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  React.useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !option) return;
    const isDark = theme === "dark";
    const themed = {
      backgroundColor: "transparent",
      textStyle: { color: isDark ? "#cbd5e1" : "#334155", fontFamily: "inherit" },
      ...option,
    };
    chart.setOption(themed, true);
  }, [option, theme]);

  React.useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !onClick) return;
    const handler = (params) => onClick(params);
    chart.on("click", handler);
    return () => chart.off("click", handler);
  }, [onClick]);

  return html`<div ref=${ref} style=${{ width: "100%", height: `${height}px` }} />`;
}

/** TradingView Lightweight Charts K-line + Overlays (MA / BOLL) + Trade Signals + Volume */
export function KlineChart({ bars = [], indicators = null, overlay = "MA", signals = [], height = 370 }) {
  const containerRef = React.useRef(null);
  const { theme, colorMode } = React.useContext(AppContext);

  React.useEffect(() => {
    const el = containerRef.current;
    if (!el || !window.LightweightCharts || !bars.length) return;

    const isDark = theme === "dark";
    const { up, down } = getUpDownColors(colorMode, theme);

    const chart = window.LightweightCharts.createChart(el, {
      width: el.clientWidth,
      height,
      layout: {
        background: { type: "solid", color: "transparent" },
        textColor: isDark ? "#94a3b8" : "#475569",
      },
      grid: {
        vertLines: { color: isDark ? "rgba(148,163,184,0.08)" : "rgba(15,23,42,0.06)" },
        horzLines: { color: isDark ? "rgba(148,163,184,0.08)" : "rgba(15,23,42,0.06)" },
      },
      crosshair: { mode: 1 },
      rightPriceScale: { borderColor: isDark ? "#1f2937" : "#e2e8f0" },
      timeScale: { borderColor: isDark ? "#1f2937" : "#e2e8f0", timeVisible: true },
    });

    const isIntraday = bars[0].date.includes(":");
    const toTime = (d) => {
      if (!isIntraday) return d.slice(0, 10);
      return Math.floor(new Date(d.replace(" ", "T") + "+08:00").getTime() / 1000);
    };

    // Deduplicate sorted time points for Lightweight Charts safety
    const seen = new Set();
    const cleanBars = [];
    for (const b of bars) {
      const t = toTime(b.date);
      if (!seen.has(t)) {
        seen.add(t);
        cleanBars.push({ ...b, _t: t });
      }
    }
    cleanBars.sort((a, b) => (a._t > b._t ? 1 : -1));

    const candleSeries = chart.addCandlestickSeries({
      upColor: up,
      downColor: down,
      borderVisible: false,
      wickUpColor: up,
      wickDownColor: down,
    });
    candleSeries.setData(
      cleanBars.map((b) => ({ time: b._t, open: b.open, high: b.high, low: b.low, close: b.close }))
    );

    // Volume histogram on bottom 20%
    const volSeries = chart.addHistogramSeries({
      priceFormat: { type: "volume" },
      priceScaleId: "",
    });
    volSeries.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    volSeries.setData(
      cleanBars.map((b) => ({
        time: b._t,
        value: b.volume || 0,
        color: b.close >= b.open ? `${up}55` : `${down}55`,
      }))
    );

    // Overlay Lines (MA or BOLL)
    if (indicators && indicators.dates && indicators.dates.length === bars.length) {
      const addLine = (arr, color, title) => {
        if (!arr) return;
        const pts = [];
        const s2 = new Set();
        bars.forEach((b, idx) => {
          const val = arr[idx];
          const t = toTime(b.date);
          if (val !== null && val !== undefined && !s2.has(t)) {
            s2.add(t);
            pts.push({ time: t, value: val });
          }
        });
        pts.sort((a, b) => (a.time > b.time ? 1 : -1));
        const line = chart.addLineSeries({
          color,
          lineWidth: 1.5,
          priceLineVisible: false,
          lastValueVisible: false,
          title,
        });
        line.setData(pts);
      };

      if (overlay === "MA") {
        addLine(indicators.ma5, "#f59e0b", "MA5");
        addLine(indicators.ma10, "#3b82f6", "MA10");
        addLine(indicators.ma20, "#a855f7", "MA20");
        addLine(indicators.ma60, "#06b6d4", "MA60");
      } else if (overlay === "BOLL" && indicators.boll) {
        addLine(indicators.boll.upper, "#ef4444", "BOLL上");
        addLine(indicators.boll.mid, "#3b82f6", "BOLL中");
        addLine(indicators.boll.lower, "#10b981", "BOLL下");
      }
    }

    // Strategy BUY / SELL Markers
    if (signals && signals.length) {
      const markers = signals
        .map((s) => ({
          time: toTime(s.date),
          position: s.type === "BUY" ? "belowBar" : "aboveBar",
          color: s.type === "BUY" ? up : down,
          shape: s.type === "BUY" ? "arrowUp" : "arrowDown",
          text: s.type === "BUY" ? "买" : "卖",
        }))
        .sort((a, b) => (a.time > b.time ? 1 : -1));
      candleSeries.setMarkers(markers);
    }

    if (cleanBars.length > 220 && (!signals || !signals.length)) {
      chart.timeScale().setVisibleLogicalRange({
        from: cleanBars.length - 160,
        to: cleanBars.length + 5,
      });
    } else {
      chart.timeScale().fitContent();
    }

    const ro = new ResizeObserver(() => {
      if (el.clientWidth > 0) chart.applyOptions({ width: el.clientWidth });
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
    };
  }, [bars, indicators, overlay, signals, theme, colorMode, height]);

  return html`<div ref=${containerRef} style=${{ width: "100%", height: `${height}px` }} />`;
}

/** Sub-chart for MACD / KDJ / RSI */
export function SubIndicatorChart({ indicators, type = "MACD", height = 165 }) {
  const { colorMode, theme } = React.useContext(AppContext);
  const { up, down } = getUpDownColors(colorMode, theme);
  const isDark = theme === "dark";
  const gridColor = isDark ? "rgba(148,163,184,0.1)" : "rgba(15,23,42,0.06)";

  const option = React.useMemo(() => {
    if (!indicators || !indicators.dates || !indicators.dates.length) return null;
    const dates = indicators.dates;
    const base = {
      animation: false,
      tooltip: { trigger: "axis" },
      legend: { top: 0, right: 8, textStyle: { fontSize: 11, color: isDark ? "#94a3b8" : "#64748b" } },
      grid: { left: 48, right: 16, top: 26, bottom: 22 },
      xAxis: { type: "category", data: dates, axisLabel: { fontSize: 10 }, axisLine: { lineStyle: { color: gridColor } } },
      yAxis: { type: "value", scale: true, splitLine: { lineStyle: { color: gridColor } }, axisLabel: { fontSize: 10 } },
    };
    if (type === "MACD") {
      return {
        ...base,
        series: [
          {
            name: "MACD柱",
            type: "bar",
            data: (indicators.macd?.hist || []).map((v) => ({
              value: v,
              itemStyle: { color: (v || 0) >= 0 ? up : down },
            })),
          },
          { name: "DIF", type: "line", showSymbol: false, lineStyle: { width: 1.5, color: "#3b82f6" }, data: indicators.macd?.dif || [] },
          { name: "DEA", type: "line", showSymbol: false, lineStyle: { width: 1.5, color: "#f59e0b" }, data: indicators.macd?.dea || [] },
        ],
      };
    }
    if (type === "KDJ") {
      return {
        ...base,
        series: [
          { name: "K", type: "line", showSymbol: false, lineStyle: { width: 1.5, color: "#3b82f6" }, data: indicators.kdj?.k || [] },
          { name: "D", type: "line", showSymbol: false, lineStyle: { width: 1.5, color: "#f59e0b" }, data: indicators.kdj?.d || [] },
          { name: "J", type: "line", showSymbol: false, lineStyle: { width: 1.5, color: "#a855f7" }, data: indicators.kdj?.j || [] },
        ],
      };
    }
    return {
      ...base,
      series: [
        { name: "RSI6", type: "line", showSymbol: false, lineStyle: { width: 1.5, color: "#f59e0b" }, data: indicators.rsi?.rsi6 || [] },
        { name: "RSI14", type: "line", showSymbol: false, lineStyle: { width: 1.5, color: "#3b82f6" }, data: indicators.rsi?.rsi14 || [] },
      ],
    };
  }, [indicators, type, up, down, isDark, gridColor]);

  return html`<${EChartBox} option=${option} height=${height} />`;
}
