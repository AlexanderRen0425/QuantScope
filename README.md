---
title: QuantScope 量化分析平台
emoji: 📈
colorFrom: blue
colorTo: indigo
sdk: docker
app_port: 7860
pinned: false
---

# QuantScope · 轻量级多市场量化分析平台

**开发者**：任根泽 ZackRen ｜ **版权所有**：© 2026 任根泽 ZackRen All Rights Reserved

面向个人研究者的轻量级多市场量化分析与回测平台，覆盖 **A 股（沪深主板/创业板/科创板核心标的）、美股（标普 500 权重与热门中概股）及全球大宗商品（黄金/白银/原油/铜/天然气/农产品）**。

> **免责声明**：本平台仅用于量化研究与学习交流，所有策略信号与回测结果不构成投资建议。市场有风险，投资需谨慎。

---

## 核心功能模块（左侧 8 大入口）

1. **看板**：A 股 10 大宽基/风格/红利/国债指数、中美国债收益率（2Y/10Y/30Y）与中美利差/汇率、美股与港股亚欧全球指数、8 大宗商品实时卡片与迷你走势图（Sparkline）、全球市场热力图（Treemap）、涨跌幅与成交额排行榜；顶部全局搜索覆盖 **全部 A 股（沪深主板/创业板/科创板/北交所）、场内 ETF、主流美股与大宗商品**（支持中文名、代码及拼音首字母检索）。
2. **行情**：TradingView Lightweight Charts 交互式 K 线图（1年/3年/5年/10年日 K 与周/月/分钟切换），支持叠加 MA / BOLL 及副图 MACD / KDJ / RSI、分时图、实时五档盘口、核心估值指标与本地持久化自选列表。
3. **策略回测**：内置 8 套经典策略（双均线交叉、MACD、RSI、布林带、动量、均值回归、网格交易、海龟交易法则）+ 完整回测与多策略对比 + **目标反推多因子组合（AI 选因子）**（按目标年化、最大回撤上限、夏普比率与调仓频次自动搜索最优因子配方）。
4. **概念行业（仅限 A 股）**：A 股核心概念板块热力图与成分股下钻；申万 16 行业涨跌幅、PE/PB 历史分位对比与轮动强度雷达图。
5. **资金流向（仅限 A 股）**：A 股个股主力净流入/净流出排行、行业板块资金流向与资金结构饼图，以及北向资金盘后日度成交总额统计。
6. **因子分析**：精选沪深 300 代表股池，支持 **6 个量价因子 + 4 个基本面因子（EP/BP/小盘/价值质量）** 的单因子 IC/RankIC/5 分组检验、**大小盘与价值成长风格择时**，以及基本面+量价多因子自定义合成。
7. **新闻情绪**：双通道实时聚合新浪财经快讯（严格区分 A 股与政策 / 美股与海外 / 大宗商品 / 宏观财经），通过 0–100 情绪仪表盘直观量化市场情绪（分数越高越积极）。
8. **使用说明**：新手 4 步快速上手指南、各模块操作教程及支持搜索筛选的量化金融专业名词词典。

---

## 环境变量配置

复制 `.env.example` 为 `.env`（所有 API Key 均为**可选**，未填写时默认直连新浪财经 / 腾讯财经公开接口并带缓存与兜底保护）：

```bash
cp .env.example .env
```

主要变量说明：

| 变量名 | 是否必填 | 说明 |
| :--- | :--- | :--- |
| `PORT` | 否 | 服务监听端口，默认 `7860`（Hugging Face Spaces 标准端口） |
| `ASHARE_API_KEY` | 否 | 扩展 A 股数据源 Key |
| `QOS_API_KEY` | 否 | 扩展美股/港股实时行情 Key |
| `NARWHAL_API_KEY` | 否 | 扩展大宗商品现货数据 Key |
| `CACHE_TTL_REALTIME` | 否 | 实时快照缓存秒数，默认 `6` |

---

## 本地运行步骤

需要 Python 3.11+（前端使用本地内置的 React 18 + Lightweight Charts + ECharts，无需 Node.js 编译）：

```bash
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS / Linux:
# source .venv/bin/activate

pip install -r backend/requirements.txt
uvicorn backend.app.main:app --host 0.0.0.0 --port 7860
```

启动后在浏览器访问：`http://127.0.0.1:7860`

---

## 免费公网部署到 Render（推荐 · 0 元免绑卡）

项目已内置 [Dockerfile](Dockerfile) 与 [render.yaml](render.yaml) 一键蓝图配置：

1. 将本仓库推送到你的 GitHub 仓库。
2. 访问 [Render](https://render.com/) 并使用 GitHub 登录。
3. 点击 **New → Blueprint**（或 **New → Web Service**），选择本 GitHub 仓库，计划选 **Free**，点击 **Deploy**。
4. 等待约 2 分钟 Docker 构建完成，即可获得永久免费的公网 HTTPS 地址（形如 `https://quantscope-zackren.onrender.com`）。

> 提示：如需扩展数据源，可在 Render 服务的 **Environment** 面板中按 `.env.example` 添加可选 API Key。
