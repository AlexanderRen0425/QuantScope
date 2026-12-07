/** 看板页面：A股/美股/大宗商品指数卡片 + Sparkline + 全球热力图 + 涨跌幅/成交额排行榜 */
import { html, AppContext } from "../state.js";
import { apiGet, fmtPrice, fmtPct, fmtAmountYi, pctClass, pillClass, getUpDownColors } from "../api.js";
import { Sparkline, EChartBox, SkeletonGrid } from "../components/charts.js";

const React = window.React;

function IndexCard({ item, prevPrice, onSelect }) {
  const [flash, setFlash] = React.useState("");
  React.useEffect(() => {
    if (prevPrice !== undefined && prevPrice !== item.price) {
      setFlash(item.price > prevPrice ? "flash-up" : "flash-down");
      const t = setTimeout(() => setFlash(""), 1100);
      return () => clearTimeout(t);
    }
  }, [item.price, prevPrice]);

  const positive = Number(item.pct_change) >= 0;
  return html`
    <div className=${`index-card ${flash}`} onClick=${() => onSelect(item.symbol)}>
      <div className="index-card-top">
        <div>
          <div className="index-name">${item.name}</div>
          <div className="index-code">${item.symbol}</div>
        </div>
        <span className=${pillClass(item.pct_change)}>${fmtPct(item.pct_change)}</span>
      </div>
      <div style=${{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 8 }}>
        <div>
          <div className=${`index-price num ${pctClass(item.pct_change)}`}>${fmtPrice(item.price)}</div>
          <div className="index-meta num" style=${{ color: "var(--text-muted)", marginTop: 2 }}>
            <span>${item.change >= 0 ? "+" : ""}${fmtPrice(item.change)}</span>
            ${item.amount > 0 ? html`<span>额 ${fmtAmountYi(item.amount)}</span>` : html`<span>${item.unit}</span>`}
          </div>
        </div>
        <${Sparkline} data=${item.sparkline} positive=${positive} />
      </div>
    </div>
  `;
}

function MacroCard({ item }) {
  const positive = Number(item.change) >= 0;
  const chgText = item.change_unit === "BP"
    ? `${item.change >= 0 ? "+" : ""}${Number(item.change).toFixed(2)} BP`
    : `${item.change >= 0 ? "+" : ""}${fmtPrice(item.change, item.symbol === "fx.USDCNH" ? 4 : 3)}`;
  return html`
    <div className="index-card" style=${{ cursor: "default" }}>
      <div className="index-card-top">
        <div>
          <div className="index-name">${item.name}</div>
          <div className="index-code">${item.group} · ${item.timestamp?.slice(0, 10) || ""}</div>
        </div>
        <span className=${pillClass(item.change)}>${chgText}</span>
      </div>
      <div style=${{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 8 }}>
        <div>
          <div className=${`index-price num ${pctClass(item.change)}`} style=${{ fontSize: 19 }}>
            ${item.unit === "%" ? `${Number(item.price).toFixed(3)}%` : fmtPrice(item.price, item.symbol === "fx.USDCNH" ? 4 : 2)}
          </div>
          <div className="index-meta num" style=${{ color: "var(--text-muted)", marginTop: 2 }}>
            <span>${item.unit === "%" ? "到期收益率" : (item.unit || "实时汇率")}</span>
          </div>
        </div>
        ${item.sparkline?.length > 1 && html`<${Sparkline} data=${item.sparkline} positive=${positive} />`}
      </div>
    </div>
  `;
}

export function DashboardPage() {
  const { openQuote, refreshTick, colorMode, theme, setDataStatus } = React.useContext(AppContext);
  const [data, setData] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");
  const [rankMarket, setRankMarket] = React.useState("a");
  const [rankType, setRankType] = React.useState("gainers");
  const prevPricesRef = React.useRef({});

  const fetchOverview = React.useCallback(async () => {
    try {
      setError("");
      const res = await apiGet("/api/market/overview");
      setData((prev) => {
        if (prev) {
          const map = {};
          [...(prev.a_indices || []), ...(prev.us_indices || []), ...(prev.commodities || [])].forEach((x) => {
            map[x.symbol] = x.price;
          });
          prevPricesRef.current = map;
        }
        return res;
      });
      setDataStatus({ source: res.source, updatedAt: res.updated_at });
    } catch (e) {
      setError(e.message || "市场看板加载失败");
    } finally {
      setLoading(false);
    }
  }, [setDataStatus]);

  React.useEffect(() => {
    fetchOverview();
  }, [fetchOverview, refreshTick]);

  const treemapOption = React.useMemo(() => {
    if (!data || !data.treemap) return null;
    const { up, down } = getUpDownColors(colorMode, theme);
    const isDark = theme === "dark";
    const mapColor = (pct) => {
      if (pct >= 3) return colorMode === "us" ? "#15803d" : "#b91c1c";
      if (pct > 0.3) return up;
      if (pct <= -3) return colorMode === "us" ? "#b91c1c" : "#15803d";
      if (pct < -0.3) return down;
      return isDark ? "#334155" : "#94a3b8";
    };

    const treeData = data.treemap.map((grp) => ({
      name: grp.name,
      children: grp.children.map((c) => ({
        name: c.name,
        symbol: c.symbol,
        price: c.price,
        pct_change: c.pct_change,
        value: c.value,
        itemStyle: { color: mapColor(c.pct_change), borderColor: isDark ? "#0b1120" : "#ffffff", borderWidth: 1.5 },
      })),
    }));

    return {
      tooltip: {
        formatter: (p) => {
          const d = p.data;
          if (!d || !d.symbol) return `<b>${p.name}</b>`;
          return `<b>${d.name} (${d.symbol})</b><br/>最新价：${fmtPrice(d.price)}<br/>涨跌幅：${fmtPct(d.pct_change)}<br/><span style="color:#94a3b8">点击查看详情</span>`;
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
          upperLabel: {
            show: true,
            height: 22,
            formatter: (p) => p.name || "",
            color: "#fff",
            backgroundColor: isDark ? "#1e293b" : "#334155",
            fontSize: 12,
            padding: [2, 6],
          },
          label: {
            show: true,
            formatter: (p) => (p.data && p.data.pct_change !== undefined ? `${p.data.name}\n${fmtPct(p.data.pct_change)}` : (p.name || "")),
            fontSize: 11,
            color: "#ffffff",
            lineHeight: 15,
          },
          data: treeData,
        },
      ],
    };
  }, [data, colorMode, theme]);

  if (loading && !data) {
    return html`
      <div className="card">
        <div className="card-title" style=${{ marginBottom: 12 }}>市场总览加载中...</div>
        <${SkeletonGrid} count=${8} height=${98} />
      </div>
    `;
  }

  const rankList = data?.rankings?.[`${rankMarket}_${rankType}`] || [];

  return html`
    <div style=${{ display: "flex", flexDirection: "column", gap: 16 }}>
      ${error && html`
        <div className="disclaimer-banner" style=${{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span>数据刷新提示：${error}</span>
          <button className="btn btn-secondary btn-sm" onClick=${fetchOverview}>重试</button>
        </div>
      `}

      <!-- 核心市场解读 -->
      ${data?.takeaways?.length > 0 && html`
        <div className="takeaway-box">
          ${data.takeaways.map((line, i) => html`<div key=${i}>• ${line}</div>`)}
        </div>
      `}

      <!-- A 股核心指数（扩展至 10 大宽基/风格/红利/国债指数） -->
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">A 股核心与风格指数 <span className="pill pill-neutral">宽基 · 大小盘 · 红利 · 国债</span></h2>
          <span className="card-subtitle">点击卡片查看 K 线与技术指标</span>
        </div>
        <div className="grid-auto-cards">
          ${(data?.a_indices || []).map(
            (item) => html`<${IndexCard} key=${item.symbol} item=${item} prevPrice=${prevPricesRef.current[item.symbol]} onSelect=${openQuote} />`
          )}
        </div>
      </div>

      <!-- 中美国债收益率与宏观汇率 -->
      ${data?.bonds_macro?.length > 0 && html`
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">中美国债收益率与宏观汇率 <span className="pill pill-accent">2Y / 10Y / 30Y · 中美利差 · 汇率</span></h2>
            <span className="card-subtitle">无风险利率锚点与跨市场资金定价风向标（变动单位 BP = 0.01%）</span>
          </div>
          <div className="grid-auto-cards">
            ${data.bonds_macro.map((item) => html`<${MacroCard} key=${item.symbol} item=${item} />`)}
          </div>
        </div>
      `}

      <!-- 美股 + 港股与亚欧全球指数 -->
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">美股核心指数 <span className="pill pill-neutral">新浪财经直连</span></h2>
            <span className="card-subtitle">道指 / 纳指 / 标普 500</span>
          </div>
          <div className="grid-auto-cards">
            ${(data?.us_indices || []).map(
              (item) => html`<${IndexCard} key=${item.symbol} item=${item} prevPrice=${prevPricesRef.current[item.symbol]} onSelect=${openQuote} />`
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">港股与亚欧核心指数 <span className="pill pill-neutral">恒生 · 日经 · 欧股</span></h2>
            <span className="card-subtitle">全球股市联动追踪</span>
          </div>
          <div className="grid-auto-cards">
            ${(data?.global_indices || []).map(
              (item) => html`<${IndexCard} key=${item.symbol} item=${item} prevPrice=${prevPricesRef.current[item.symbol]} onSelect=${item.symbol.startsWith("hk.") ? openQuote : () => {}} />`
            )}
          </div>
        </div>
      </div>

      <!-- 大宗商品实时行情 -->
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">大宗商品实时行情 <span className="pill pill-neutral">贵金属 · 能源 · 工业金属 · 农产品</span></h2>
          <span className="card-subtitle">COMEX / NYMEX / CBOT · 点击查看多年期走势</span>
        </div>
        <div className="grid-auto-cards">
          ${(data?.commodities || []).map(
            (item) => html`<${IndexCard} key=${item.symbol} item=${item} prevPrice=${prevPricesRef.current[item.symbol]} onSelect=${openQuote} />`
          )}
        </div>
      </div>

      <!-- 全球市场热力图 -->
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">全球核心资产热力图（Treemap）</h2>
          <span className="card-subtitle">面积按市值权重分布 · 颜色按涨跌幅映射 · 点击任意标的跳转详情</span>
        </div>
        <${EChartBox}
          option=${treemapOption}
          height=${360}
          onClick=${(p) => {
            if (p?.data?.symbol) openQuote(p.data.symbol);
          }}
        />
        <div className="takeaway-box" style=${{ marginTop: 10 }}>
          <div>
            <strong>市场宽度解读：</strong>
            A 股核心池上涨 <strong>${data?.breadth?.a_up || 0}/${data?.breadth?.a_total || 0}</strong>，
            美股与热门中概上涨 <strong>${data?.breadth?.us_up || 0}/${data?.breadth?.us_total || 0}</strong>，
            大宗商品上涨 <strong>${data?.breadth?.cmd_up || 0}/${data?.breadth?.cmd_total || 0}</strong>。
          </div>
        </div>
      </div>

      <!-- 涨跌幅 & 成交额排行榜 -->
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">核心标的排行榜</h2>
          <div style=${{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <div className="tabs">
              <button className=${`tab-btn ${rankMarket === "a" ? "active" : ""}`} onClick=${() => setRankMarket("a")}>A 股（沪深300核心）</button>
              <button className=${`tab-btn ${rankMarket === "us" ? "active" : ""}`} onClick=${() => setRankMarket("us")}>美股 & 中概</button>
            </div>
            <div className="tabs">
              <button className=${`tab-btn ${rankType === "gainers" ? "active" : ""}`} onClick=${() => setRankType("gainers")}>涨幅榜</button>
              <button className=${`tab-btn ${rankType === "losers" ? "active" : ""}`} onClick=${() => setRankType("losers")}>跌幅榜</button>
              <button className=${`tab-btn ${rankType === "turnover" ? "active" : ""}`} onClick=${() => setRankType("turnover")}>成交额榜</button>
            </div>
          </div>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>标的</th>
                <th>行业/分类</th>
                <th className="right">最新价</th>
                <th className="right">涨跌幅</th>
                <th className="right">涨跌额</th>
                <th className="right">成交额</th>
                <th className="right">PE(TTM)</th>
              </tr>
            </thead>
            <tbody>
              ${rankList.map(
                (row, idx) => html`
                  <tr key=${row.symbol} className="clickable" onClick=${() => openQuote(row.symbol)}>
                    <td className="num" style=${{ color: "var(--text-muted)" }}>${idx + 1}</td>
                    <td>
                      <div style=${{ fontWeight: 600 }}>${row.name}</div>
                      <div style=${{ fontSize: 11, color: "var(--text-muted)" }}>${row.symbol}</div>
                    </td>
                    <td><span className="pill pill-neutral">${row.sector || row.market}</span></td>
                    <td className=${`right num ${pctClass(row.pct_change)}`} style=${{ fontWeight: 600 }}>${fmtPrice(row.price)}</td>
                    <td className="right num"><span className=${pillClass(row.pct_change)}>${fmtPct(row.pct_change)}</span></td>
                    <td className=${`right num ${pctClass(row.pct_change)}`}>${row.change >= 0 ? "+" : ""}${fmtPrice(row.change)}</td>
                    <td className="right num">${fmtAmountYi(row.amount)}</td>
                    <td className="right num">${row.pe > 0 ? row.pe.toFixed(1) : "--"}</td>
                  </tr>
                `
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}
