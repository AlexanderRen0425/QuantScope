/** QuantScope 主应用入口：固定左侧边栏 6 入口 + 顶部全局搜索/刷新/配色/主题控制栏 + 路由视图 */
import { html, AppProvider, AppContext } from "./state.js";
import { apiGet, sourceLabel } from "./api.js";
import { DisclaimerBanner } from "./components/charts.js";
import { DashboardPage } from "./pages/dashboard.js?v=2.0.1";
import { QuotePage } from "./pages/quote.js?v=2.0.1";
import { StrategyBacktestPage } from "./pages/strategy.js?v=2.0.1";
import { SectorPage } from "./pages/sector.js?v=2.0.1";
import { CapitalFlowPage } from "./pages/capital.js?v=2.0.1";
import { FactorPage } from "./pages/factor.js?v=2.0.1";
import { NewsSentimentPage } from "./pages/news.js?v=2.0.1";
import { GuidePage } from "./pages/guide.js?v=2.0.1";

const React = window.React;
const ReactDOM = window.ReactDOM;

const NAV_ITEMS = [
  { id: "dashboard", label: "看板", badge: "", icon: "M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z" },
  { id: "quote", label: "行情", badge: "", icon: "M3.5 18.49l6-6.01 4 4L22 6.92l-1.41-1.41-7.09 7.97-4-4L2 16.99z" },
  { id: "strategy", label: "策略回测", badge: "", icon: "M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM9 17H7v-7h2v7zm4 0h-2V7h2v10zm4 0h-2v-4h2v4z" },
  { id: "sector", label: "概念行业", badge: "仅A股", icon: "M10 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z" },
  { id: "capital", label: "资金流向", badge: "仅A股", icon: "M11.8 10.9c-2.27-.59-3-1.2-3-2.15 0-1.09 1.01-1.85 2.7-1.85 1.78 0 2.44.85 2.5 2.1h2.21c-.07-1.72-1.12-3.3-3.21-3.81V3h-3v2.16c-1.94.42-3.5 1.68-3.5 3.61 0 2.31 1.91 3.46 4.7 4.13 2.5.6 3 1.48 3 2.41 0 .69-.49 1.79-2.7 1.79-2.06 0-2.87-.92-2.98-2.1h-2.2c.12 2.19 1.76 3.42 3.68 3.83V21h3v-2.15c1.95-.37 3.5-1.5 3.5-3.55 0-2.84-2.43-3.81-4.7-4.4z" },
  { id: "factor", label: "因子分析", badge: "", icon: "M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM7.5 18c-.83 0-1.5-.67-1.5-1.5S6.67 15 7.5 15s1.5.67 1.5 1.5S8.33 18 7.5 18zm0-9C6.67 9 6 8.33 6 7.5S6.67 6 7.5 6 9 6.67 9 7.5 8.33 9 7.5 9zm4.5 4.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm4.5 4.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm0-9c-.83 0-1.5-.67-1.5-1.5S15.67 6 16.5 6s1.5.67 1.5 1.5S17.33 9 16.5 9z" },
  { id: "news", label: "新闻情绪", badge: "", icon: "M20 3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-9 14H6v-2h5v2zm7-4H6v-2h12v2zm0-4H6V7h12v2z" },
  { id: "guide", label: "使用说明", badge: "", icon: "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 17h-2v-2h2v2zm2.07-7.75l-.9.92C13.45 12.9 13 13.5 13 15h-2v-.5c0-1.1.45-2.1 1.17-2.83l1.24-1.26c.37-.36.59-.86.59-1.41 0-1.1-.9-2-2-2s-2 .9-2 2H8c0-2.21 1.79-4 4-4s4 1.79 4 4c0 .88-.36 1.68-.93 2.25z" },
];

function GlobalSearch() {
  const { openQuote } = React.useContext(AppContext);
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState([]);
  const [open, setOpen] = React.useState(false);
  const wrapRef = React.useRef(null);

  React.useEffect(() => {
    const t = setTimeout(() => {
      apiGet(`/api/market/search?q=${encodeURIComponent(query)}`)
        .then((res) => setResults(res.items || []))
        .catch(() => {});
    }, 160);
    return () => clearTimeout(t);
  }, [query]);

  React.useEffect(() => {
    const onDocClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  return html`
    <div className="search-wrap" ref=${wrapRef}>
      <svg className="search-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
      </svg>
      <input
        className="search-input"
        placeholder="搜索全市场 A 股 / ETF / 美股 / 商品（中文/代码/拼音，如 万科、zxtx、510300、AAPL）"
        value=${query}
        onFocus=${() => setOpen(true)}
        onChange=${(e) => { setQuery(e.target.value); setOpen(true); }}
        onKeyDown=${(e) => {
          if (e.key === "Enter" && results.length) {
            openQuote(results[0].symbol);
            setOpen(false);
            setQuery("");
          }
        }}
      />
      ${open && results.length > 0 && html`
        <div className="search-dropdown">
          ${results.map(
            (item) => html`
              <div
                key=${item.symbol}
                className="search-item"
                onClick=${() => { openQuote(item.symbol); setOpen(false); setQuery(""); }}
              >
                <div>
                  <div style=${{ fontWeight: 600, fontSize: 13 }}>${item.name}</div>
                  <div style=${{ fontSize: 11, color: "var(--text-muted)" }}>${item.symbol}</div>
                </div>
                <span className="pill pill-neutral">${item.market}</span>
              </div>
            `
          )}
        </div>
      `}
    </div>
  `;
}

function AppShell() {
  const {
    page,
    setPage,
    theme,
    setTheme,
    colorMode,
    setColorMode,
    refreshSec,
    setRefreshSec,
    triggerRefresh,
    dataStatus,
  } = React.useContext(AppContext);
  const [drawerOpen, setDrawerOpen] = React.useState(false);

  const srcBadge = sourceLabel(dataStatus.source);

  const renderPage = () => {
    switch (page) {
      case "quote": return html`<${QuotePage} />`;
      case "strategy": return html`<${StrategyBacktestPage} />`;
      case "sector": return html`<${SectorPage} />`;
      case "capital": return html`<${CapitalFlowPage} />`;
      case "factor": return html`<${FactorPage} />`;
      case "news": return html`<${NewsSentimentPage} />`;
      case "guide": return html`<${GuidePage} />`;
      default: return html`<${DashboardPage} />`;
    }
  };

  return html`
    <div className="app-shell">
      <div className=${`sidebar-backdrop ${drawerOpen ? "open" : ""}`} onClick=${() => setDrawerOpen(false)} />

      <!-- 左侧固定导航栏（6入口） -->
      <aside className=${`sidebar ${drawerOpen ? "open" : ""}`}>
        <div className="sidebar-brand">
          <div className="brand-logo">Q</div>
          <div>
            <div className="brand-title">QuantScope</div>
            <div className="brand-sub">多市场量化研究平台</div>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="主导航">
          ${NAV_ITEMS.map(
            (item) => html`
              <button
                key=${item.id}
                className=${`nav-item ${page === item.id ? "active" : ""}`}
                onClick=${() => { setPage(item.id); setDrawerOpen(false); window.scrollTo({ top: 0, behavior: "smooth" }); }}
              >
                <span className="nav-icon">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d=${item.icon} /></svg>
                </span>
                <div style=${{ display: "flex", alignItems: "center", justifyContent: "space-between", flex: 1, gap: 6 }}>
                  <span>${item.label}</span>
                  ${item.badge && html`<span style=${{ fontSize: 10, padding: "1px 5px", borderRadius: 4, background: "var(--warn-bg)", color: "var(--warn-color)", fontWeight: 600 }}>${item.badge}</span>`}
                </div>
              </button>
            `
          )}
        </nav>

        <div className="sidebar-footer">
          <div style=${{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span>数据状态</span>
            <span className=${`pill ${srcBadge.cls}`}>${srcBadge.text}</span>
          </div>
          ${dataStatus.updatedAt && html`<div className="num">更新：${dataStatus.updatedAt.slice(11)}</div>`}
          <div>覆盖：A股 · 美股 · 大宗商品</div>
        </div>
      </aside>

      <!-- 主内容区 -->
      <div className="main-area">
        <div className="dev-topbar">
          <div>
            <span>开发者：<strong>任根泽 ZackRen</strong></span>
          </div>
          <div className="dev-topbar-copy">
            © 2026 任根泽 ZackRen · 版权所有（All Rights Reserved）
          </div>
        </div>

        <header className="topbar">
          <div className="topbar-left">
            <button className="menu-btn" aria-label="打开菜单" onClick=${() => setDrawerOpen((v) => !v)}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            </button>
            <${GlobalSearch} />
          </div>

          <div className="topbar-controls">
            <select
              className="ctrl-select hide-mobile"
              title="自动刷新频率"
              value=${refreshSec}
              onChange=${(e) => setRefreshSec(Number(e.target.value))}
            >
              <option value="0">刷新: 手动</option>
              <option value="5">刷新: 5秒</option>
              <option value="10">刷新: 10秒</option>
              <option value="30">刷新: 30秒</option>
            </select>

            <button className="ctrl-btn" title="立即刷新行情" onClick=${triggerRefresh}>⟳ 刷新</button>

            <button
              className="ctrl-btn hide-mobile"
              title="切换涨跌配色习惯"
              onClick=${() => setColorMode((m) => (m === "cn" ? "us" : "cn"))}
            >
              ${colorMode === "cn" ? "红涨绿跌" : "绿涨红跌"}
            </button>

            <button
              className="ctrl-btn"
              title="切换深浅主题"
              onClick=${() => setTheme((t) => (t === "light" ? "dark" : "light"))}
            >
              ${theme === "light" ? "☾ 深色" : "☀ 浅色"}
            </button>
          </div>
        </header>

        <main className="page-content">
          ${renderPage()}
        </main>

        <footer className="app-footer">
          <${DisclaimerBanner} />
          <div style=${{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
            <span>© 2026 任根泽 ZackRen · QuantScope 多市场量化分析平台</span>
            <span>行情数据源：新浪财经 / 腾讯财经公开接口（支持环境变量配置扩展数据源）</span>
          </div>
        </footer>
      </div>
    </div>
  `;
}

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(html`<${AppProvider}><${AppShell} /><//>`);
