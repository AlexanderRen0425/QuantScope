/** Shared React state: theme, colorMode, refreshInterval, watchlist, savedBacktests, activeRoute */
const React = window.React;
const htm = window.htm;
export const html = htm.bind(React.createElement);

const DEFAULT_WATCHLIST = [
  "sh600519",
  "sz300750",
  "sh601318",
  "sz002594",
  "us.AAPL",
  "us.NVDA",
  "us.BABA",
  "cmd.GC",
  "cmd.CL",
];

function loadLS(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export const AppContext = React.createContext(null);

export function AppProvider({ children }) {
  const [page, setPage] = React.useState("dashboard");
  const [activeSymbol, setActiveSymbol] = React.useState("sh600519");
  const [theme, setTheme] = React.useState(() => loadLS("qs_theme", "light"));
  const [colorMode, setColorMode] = React.useState(() => loadLS("qs_color_mode", "cn"));
  const [refreshSec, setRefreshSec] = React.useState(() => loadLS("qs_refresh_sec", 10));
  const [watchlist, setWatchlist] = React.useState(() => loadLS("qs_watchlist", DEFAULT_WATCHLIST));
  const [savedBacktests, setSavedBacktests] = React.useState(() => loadLS("qs_backtests", []));
  const [refreshTick, setRefreshTick] = React.useState(0);
  const [dataStatus, setDataStatus] = React.useState({ source: "live", updatedAt: "" });

  React.useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("qs_theme", JSON.stringify(theme));
  }, [theme]);

  React.useEffect(() => {
    document.documentElement.setAttribute("data-color-mode", colorMode);
    localStorage.setItem("qs_color_mode", JSON.stringify(colorMode));
  }, [colorMode]);

  React.useEffect(() => {
    localStorage.setItem("qs_refresh_sec", JSON.stringify(refreshSec));
    if (!refreshSec || refreshSec <= 0) return;
    const id = setInterval(() => setRefreshTick((t) => t + 1), refreshSec * 1000);
    return () => clearInterval(id);
  }, [refreshSec]);

  React.useEffect(() => {
    localStorage.setItem("qs_watchlist", JSON.stringify(watchlist));
  }, [watchlist]);

  React.useEffect(() => {
    localStorage.setItem("qs_backtests", JSON.stringify(savedBacktests));
  }, [savedBacktests]);

  const openQuote = React.useCallback((symbol) => {
    if (!symbol) return;
    setActiveSymbol(symbol);
    setPage("quote");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const toggleWatchlist = React.useCallback((symbol) => {
    setWatchlist((prev) =>
      prev.includes(symbol) ? prev.filter((s) => s !== symbol) : [symbol, ...prev]
    );
  }, []);

  const saveBacktest = React.useCallback((result) => {
    setSavedBacktests((prev) => {
      const compact = {
        run_id: result.run_id,
        saved_at: new Date().toLocaleString("zh-CN"),
        symbol: result.symbol,
        symbol_name: result.symbol_name,
        strategy_id: result.strategy_id,
        strategy_name: result.strategy_name,
        params: result.params,
        start_date: result.start_date,
        end_date: result.end_date,
        metrics: result.metrics,
        equity_curve: result.equity_curve,
      };
      return [compact, ...prev.filter((x) => x.run_id !== result.run_id)].slice(0, 12);
    });
  }, []);

  const deleteBacktest = React.useCallback((runId) => {
    setSavedBacktests((prev) => prev.filter((x) => x.run_id !== runId));
  }, []);

  const value = React.useMemo(
    () => ({
      page,
      setPage,
      activeSymbol,
      setActiveSymbol,
      openQuote,
      theme,
      setTheme,
      colorMode,
      setColorMode,
      refreshSec,
      setRefreshSec,
      refreshTick,
      triggerRefresh: () => setRefreshTick((t) => t + 1),
      watchlist,
      toggleWatchlist,
      savedBacktests,
      saveBacktest,
      deleteBacktest,
      dataStatus,
      setDataStatus,
    }),
    [
      page,
      activeSymbol,
      openQuote,
      theme,
      colorMode,
      refreshSec,
      refreshTick,
      watchlist,
      toggleWatchlist,
      savedBacktests,
      saveBacktest,
      deleteBacktest,
      dataStatus,
    ]
  );

  return html`<${AppContext.Provider} value=${value}>${children}<//>`;
}
