/** 使用说明页：新手 4 步上手指南 + 8 大功能模块教程 + 可搜索量化与金融专业名词词典 */
import { html, AppContext } from "../state.js";

const React = window.React;

const MODULE_GUIDES = [
  {
    id: "dashboard",
    title: "1. 看板（全局行情与利率风向）",
    summary: "打开网站后的第一屏，10 秒扫完 A 股宽基/风格指数、中美国债收益率、美股、港股亚欧指数与大宗商品。",
    tips: [
      "点击任意股票指数、商品或热力图方块，即可直接跳转至对应标的的「行情」详情页。",
      "关注「中美国债收益率」卡片：10 年期国债收益率被称为全球资产定价之锚，利率上行通常压制高估值成长股。",
      "右上角可一键切换「红涨绿跌（A股习惯）」与「绿涨红跌（美股习惯）」，以及浅色/深色主题。",
    ],
  },
  {
    id: "quote",
    title: "2. 行情（全市场个股 K 线与技术分析）",
    summary: "支持顶部搜索全部 5,400+ 只 A 股（含北交所与 ETF）、美股与大宗商品，输入中文、代码或拼音首字母（如 zxtx）均可命中。",
    tips: [
      "日 K 模式支持切换「1年 / 3年 / 5年 / 10年」，并可用鼠标滚轮缩放、向右拖拽一路回看近 10 年前复权走势。",
      "上方可自由切换「分时 / 日K / 周K / 月K / 分钟K」，叠加 MA 均线或 BOLL 布林带，副图切换 MACD / KDJ / RSI。",
      "点击「☆ 加入自选」可将标的持久保存在本地浏览器，随时一键切换看盘。",
    ],
  },
  {
    id: "strategy",
    title: "3. 策略回测（单标的择时回测 + 目标反推多因子组合）",
    summary: "包含 3 大实用标签页：传统回测引擎、8 套经典策略 K 线买卖点预览，以及全新的「目标反推多因子组合（AI 选因子）」。",
    tips: [
      "想验证单只股票的择时思路：选好标的、策略、日期与手续费/滑点，点「运行量化回测」，查看收益曲线 vs 基准和逐笔交易。",
      "想按目标倒推策略：切到「目标反推多因子组合」，输入想要的目标年化、最大回撤上限、夏普比率和调仓周期，系统自动在 10 因子库中搜索最优配比。",
      "点击「保存本次回测结果」后，可在页面底部勾选多组历史回测，同屏叠加曲线横向对比。",
    ],
  },
  {
    id: "sector",
    title: "4. 概念行业（仅限 A 股）",
    summary: "把握 A 股当日主线与中观行业估值安全边际，分为「概念板块」与「申万行业」两大视图。",
    tips: [
      "在「概念板块分析」中，点击热力图或排行行即可下钻查看该主线下的全部成分股实时涨跌。",
      "在「申万行业分析」中，重点看 PE/PB 历史分位柱状图：分位越低（如 <30%）通常代表估值越处于历史低位区间。",
    ],
  },
  {
    id: "capital",
    title: "5. 资金流向（仅限 A 股）",
    summary: "追踪 A 股主力超大单/大单资金净流入排行、行业资金偏好与沪深股通（北向资金）日度成交总额。",
    tips: [
      "个股榜单可切换「主力净流入榜」与「主力净流出榜」，点击行直接打开该股 K 线查看量价配合。",
      "2024 年 8 月起交易所已停止盘中实时公布北向净流入，平台按合规口径展示北向盘后日度成交总额。",
    ],
  },
  {
    id: "factor",
    title: "6. 因子分析（单因子 + 风格择时 + 多因子合成）",
    summary: "进阶量化研究工作台，涵盖 6 个量价因子 + 4 个基本面因子（EP/BP/小盘/价值质量），并支持大小盘/价值成长风格择时与多因子自定义权重合成。",
    tips: [
      "单因子检验中，重点看 RankIC 均值绝对值（通常 >0.03 具有一定预测力）以及 Q1→Q5 分组收益是否单调递增。",
      "「风格择时」页实时对比沪深300 vs 中证1000（大小盘）以及中证红利 vs 创业板指（价值成长），并给出基于 MA20 的风格占优信号。",
    ],
  },
  {
    id: "news",
    title: "7. 新闻情绪（快讯聚合与 0–100 情绪仪表盘）",
    summary: "聚合实时 7×24 财经快讯，结合舆情正负面词典与跨市场涨跌宽度，给出直观的 0–100 市场情绪评分。",
    tips: [
      "分数越高代表市场情绪越积极（65 以上偏积极乐观，35–65 中性震荡，35 以下偏悲观谨慎）。",
      "可按「A股与政策 / 美股与海外 / 大宗商品」和情绪极性快速筛选当下最重要的市场催化信息。",
    ],
  },
];

const GLOSSARY = [
  { term: "前复权（QFQ）", cat: "行情与技术", plain: "把历史上因为分红、送股导致的股价“断层缺口”向前平滑修正，保持最新价格不变。做技术分析和回测时必须用前复权，否则收益率会被分红除权算错。" },
  { term: "MA（移动平均线）", cat: "行情与技术", plain: "过去 N 个交易日收盘价的算术平均值（如 MA5、MA20）。短期均线上穿长期均线称“金叉”（偏多），下穿称“死叉”（偏空）。" },
  { term: "MACD（指数平滑异同移动平均）", cat: "行情与技术", plain: "由快线 DIF、慢线 DEA 和红绿柱组成，用来衡量趋势方向和动能强弱。DIF 上穿 DEA（红柱放大）代表多头动能增强。" },
  { term: "RSI（相对强弱指数）", cat: "行情与技术", plain: "取值 0–100，衡量近期上涨力度占总波动的比例。通常 RSI > 70 视为短期超买（注意回调风险），RSI < 30 视为短期超卖（关注反弹机会）。" },
  { term: "KDJ（随机指标）", cat: "行情与技术", plain: "反映当前收盘价在近期最高/最低区间中的相对位置，比 MACD 更灵敏，适合短线震荡行情参考，但在单边牛熊市中容易钝化。" },
  { term: "BOLL（布林带）", cat: "行情与技术", plain: "由中轨（20 日均线）与上下轨（中轨 ± 2 倍标准差）构成的价格通道。通道收窄往往预示即将变盘，突破上轨可能开启趋势加速。" },
  { term: "五档盘口 / 分时均价线", cat: "行情与技术", plain: "五档盘口展示当前买一到买五、卖一到卖五的挂单价和手数；分时黄色均价线代表当日成交平均成本，股价站稳均价线上方通常说明日内承接较强。" },
  { term: "市盈率 PE / 盈利收益率 EP", cat: "估值与基本面", plain: "PE = 股价 ÷ 每股收益（回本所需年数，越低越便宜）；EP = 1 / PE（盈利收益率），在量化因子中常用 EP 避免亏损股 PE 为负导致排序失真。" },
  { term: "市净率 PB / 账面市值比 BP", cat: "估值与基本面", plain: "PB = 股价 ÷ 每股净资产（PB < 1 俗称“破净”）；BP = 1 / PB，是 Fama-French 经典价值因子的核心指标，衡量净资产安全边际。" },
  { term: "PE / PB 历史分位", cat: "估值与基本面", plain: "当前估值在过去多年历史中所处的百分比位置。例如 PE 分位为 18%，表示历史上只有 18% 的时间比现在更便宜，说明处于相对低估区间。" },
  { term: "年化收益率（CAGR）", cat: "回测与风控", plain: "把任意回测区间的总收益折算成“平均每年复利赚多少”，方便把 3 个月和 3 年的回测结果放在同一标准下公平比较。" },
  { term: "最大回撤（Max Drawdown）", cat: "回测与风控", plain: "策略净值从历史最高点跌到随后最低点的最大跌幅（如 -12.5%）。它衡量“最倒霉在高点买入时最多会亏多少”，是量化风控最核心的指标。" },
  { term: "夏普比率（Sharpe Ratio）", cat: "回测与风控", plain: "(年化收益 - 无风险利率) ÷ 年化波动率。衡量“每承受 1 份风险换来多少超额收益”。一般 > 1.0 算较优秀，> 2.0 非常稀缺。" },
  { term: "胜率 与 盈亏比", cat: "回测与风控", plain: "胜率 = 盈利交易笔数 ÷ 总交易笔数；盈亏比 = 平均每笔盈利 ÷ 平均每笔亏损。趋势策略往往胜率不高（40%），但靠高盈亏比（>2）赚钱。" },
  { term: "Alpha（阿尔法）与 Beta（贝塔）", cat: "回测与风控", plain: "Beta 衡量策略随大盘同涨同跌的敏感度；Alpha 则是剔除大盘波动后，真正靠选股或择时能力赚到的超额收益。" },
  { term: "手续费 与 滑点（Slippage）", cat: "回测与风控", plain: "手续费是券商佣金与印花税；滑点是下单预期价与实际成交价之间的偏差。回测时必须计入两者，否则高频策略会产生虚假高收益。" },
  { term: "ATR 波动率止损", cat: "回测与风控", plain: "海龟交易法则核心风控工具：ATR 衡量股票近期平均每天波动幅度，当价格跌破“买入价 - K×ATR”时果断止损，避免小亏拖成大亏。" },
  { term: "IC / RankIC 与 ICIR", cat: "因子与风格", plain: "IC 是本期因子得分与下期股票收益率的相关系数，RankIC 是排序相关性（抗异常值干扰）。ICIR = IC 均值 ÷ IC 标准差，衡量因子预测力的稳定性。" },
  { term: "5 分组收益（Q1–Q5）与多空对冲", cat: "因子与风格", plain: "每期把股票池按因子得分从低到高均分为 Q1 到 Q5 五组。如果有效，通常呈现 Q5 > Q4 > Q3 > Q2 > Q1 的单调递增；多空组合（Q5 - Q1）剥离大盘涨跌，纯粹衡量因子选股能力。" },
  { term: "风格择时（大小盘 / 价值成长）", cat: "因子与风格", plain: "A 股常出现明显的风格轮动（如大盘红利占优 vs 中小盘成长占优）。通过对比沪深300/中证1000、中证红利/创业板指的相对强弱比值与均线，可辅助判断当前占优市场风格。" },
  { term: "目标反推多因子组合（样本内优化）", cat: "因子与风格", plain: "先设定目标年化、最大回撤上限与夏普要求，系统自动在量价与基本面因子库中搜索最优权重组合。注意：历史最优不代表未来必然达标，需防范过拟合。" },
  { term: "10 年期国债收益率 与 中美利差", cat: "宏观与情绪", plain: "国债收益率代表一国无风险资金成本，变动常以 BP（1 BP = 0.01%）计。美债收益率飙升常对全球成长股估值形成压力；中美利差则影响跨国资金流向与汇率预期。" },
  { term: "市场情绪综合评分（0–100）", cat: "宏观与情绪", plain: "由财经快讯正负面词典统计（55%）与跨市场上涨家数宽度（45%）加权合成，分值越高代表情绪越积极。极端高分时需留意短期过热，极端低分时可关注逆向机会。" },
];

export function GuidePage() {
  const { setPage } = React.useContext(AppContext);
  const [tab, setTab] = React.useState("tutorial"); // tutorial | glossary
  const [kw, setKw] = React.useState("");
  const [cat, setCat] = React.useState("全部");

  const filteredGlossary = React.useMemo(() => {
    const q = kw.trim().toLowerCase();
    return GLOSSARY.filter((item) => {
      const okCat = cat === "全部" || item.cat === cat;
      const okKw = !q || item.term.toLowerCase().includes(q) || item.plain.toLowerCase().includes(q);
      return okCat && okKw;
    });
  }, [kw, cat]);

  return html`
    <div style=${{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="card" style=${{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <h2 className="card-title">QuantScope 新手使用说明与量化词典</h2>
          <div className="card-subtitle">快速掌握平台 8 大功能模块操作方法，并随时查阅常见量化指标与金融专业名词</div>
        </div>
        <div className="tabs">
          <button className=${`tab-btn ${tab === "tutorial" ? "active" : ""}`} onClick=${() => setTab("tutorial")}>新手教程与模块指南</button>
          <button className=${`tab-btn ${tab === "glossary" ? "active" : ""}`} onClick=${() => setTab("glossary")}>量化专业名词词典（${GLOSSARY.length}）</button>
        </div>
      </div>

      ${tab === "tutorial" && html`
        <!-- 4 步快速上手流程 -->
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">新手 4 步快速上手路径</h3>
            <span className="card-subtitle">点击卡片下方按钮可直接前往对应模块体验</span>
          </div>
          <div className="grid-4">
            ${[
              ["步骤 1 · 看全局", "在「看板」浏览 A 股/美股/港股亚欧指数、中美国债收益率与大宗商品，同时去「新闻情绪」看市场温度评分。", "dashboard", "前往看板"],
              ["步骤 2 · 查个股", "在顶部搜索框输入中文/代码/拼音（如 万科、zxtx、AAPL），打开「行情」看 5–10 年 K 线、技术指标并加自选。", "quote", "前往行情"],
              ["步骤 3 · 跑策略", "进入「策略回测」试用 8 套经典策略，或切到「目标反推多因子组合」按理想年化/回撤倒推因子配方。", "strategy", "前往策略回测"],
              ["步骤 4 · 挖主线", "去「概念行业」「资金流向」追踪 A 股主线与主力资金，再到「因子分析」研究风格择时与基本面多因子。", "factor", "前往因子分析"],
            ].map(
              ([title, desc, target, btnLbl]) => html`
                <div key=${title} className="kpi-box" style=${{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 10 }}>
                  <div>
                    <div style=${{ fontWeight: 700, fontSize: 14, color: "var(--accent)", marginBottom: 6 }}>${title}</div>
                    <div style=${{ fontSize: 12.5, color: "var(--text-secondary)", lineHeight: 1.6 }}>${desc}</div>
                  </div>
                  <button className="btn btn-secondary btn-sm" onClick=${() => setPage(target)}>${btnLbl} →</button>
                </div>
              `
            )}
          </div>
        </div>

        <!-- 各模块详细操作说明 -->
        <div className="grid-2">
          ${MODULE_GUIDES.map(
            (m) => html`
              <div key=${m.id} className="card" style=${{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style=${{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <h3 className="card-title" style=${{ fontSize: 14.5 }}>${m.title}</h3>
                  <button className="btn btn-secondary btn-sm" onClick=${() => setPage(m.id)}>打开 →</button>
                </div>
                <div style=${{ fontSize: 13, color: "var(--text-secondary)" }}>${m.summary}</div>
                <div className="takeaway-box" style=${{ marginTop: 2 }}>
                  ${m.tips.map((tip, idx) => html`<div key=${idx}>• ${tip}</div>`)}
                </div>
              </div>
            `
          )}
        </div>
      `}

      ${tab === "glossary" && html`
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">量化与金融专业名词通俗解释</h3>
            <div style=${{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <input
                className="search-input"
                style=${{ width: 220, paddingLeft: 12 }}
                placeholder="筛选名词（如 夏普、IC、回撤）"
                value=${kw}
                onChange=${(e) => setKw(e.target.value)}
              />
              <div className="tabs">
                ${["全部", "行情与技术", "估值与基本面", "回测与风控", "因子与风格", "宏观与情绪"].map(
                  (c) => html`
                    <button key=${c} className=${`tab-btn ${cat === c ? "active" : ""}`} onClick=${() => setCat(c)}>${c}</button>
                  `
                )}
              </div>
            </div>
          </div>

          <div className="grid-2">
            ${filteredGlossary.map(
              (g) => html`
                <div
                  key=${g.term}
                  style=${{
                    padding: "12px 14px",
                    borderRadius: 8,
                    border: "1px solid var(--border)",
                    background: "var(--bg-subtle)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                  }}
                >
                  <div style=${{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    <strong style=${{ fontSize: 14, color: "var(--text-primary)" }}>${g.term}</strong>
                    <span className="pill pill-accent">${g.cat}</span>
                  </div>
                  <div style=${{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6 }}>${g.plain}</div>
                </div>
              `
            )}
          </div>
          ${!filteredGlossary.length && html`<div style=${{ padding: 20, textAlign: "center", color: "var(--text-muted)" }}>未找到匹配名词，请换个关键词试试。</div>`}
        </div>
      `}
    </div>
  `;
}
