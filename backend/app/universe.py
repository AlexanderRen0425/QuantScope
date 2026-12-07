"""Curated multi-market universe: A-shares (CSI300 core), US stocks, Commodities, Concepts & SW Industries."""
from __future__ import annotations

from typing import Dict, List, Optional

# Unified symbol format:
# A-shares: sh600519, sz000858, sh000001
# US stocks/indices: us.AAPL, us.NVDA, us.DJI, us.IXIC, us.INX
# Commodities: cmd.GC, cmd.SI, cmd.CL, cmd.OIL, cmd.HG, cmd.NG, cmd.S, cmd.C, cmd.W

INDICES: List[Dict] = [
    # A-Share Indices (Broad + Style + Dividend)
    {"symbol": "sh000001", "name": "上证指数", "market": "A股", "sina": "sh000001", "em": "1.000001", "tencent": "sh000001", "base_price": 3618.0, "unit": "点"},
    {"symbol": "sz399001", "name": "深证成指", "market": "A股", "sina": "sz399001", "em": "0.399001", "tencent": "sz399001", "base_price": 10700.0, "unit": "点"},
    {"symbol": "sz399006", "name": "创业板指", "market": "A股", "sina": "sz399006", "em": "0.399006", "tencent": "sz399006", "base_price": 2350.0, "unit": "点"},
    {"symbol": "sh000300", "name": "沪深300", "market": "A股", "sina": "sh000300", "em": "1.000300", "tencent": "sh000300", "base_price": 4005.0, "unit": "点"},
    {"symbol": "sh000688", "name": "科创50", "market": "A股", "sina": "sh000688", "em": "1.000688", "tencent": "sh000688", "base_price": 1360.0, "unit": "点"},
    {"symbol": "sh000016", "name": "上证50", "market": "A股", "sina": "sh000016", "em": "1.000016", "tencent": "sh000016", "base_price": 2822.0, "unit": "点"},
    {"symbol": "sh000905", "name": "中证500", "market": "A股", "sina": "sh000905", "em": "1.000905", "tencent": "sh000905", "base_price": 6355.0, "unit": "点"},
    {"symbol": "sh000852", "name": "中证1000", "market": "A股", "sina": "sh000852", "em": "1.000852", "tencent": "sh000852", "base_price": 6800.0, "unit": "点"},
    {"symbol": "sh000922", "name": "中证红利", "market": "A股", "sina": "sh000922", "em": "1.000922", "tencent": "sh000922", "base_price": 5450.0, "unit": "点"},
    {"symbol": "sh000012", "name": "上证国债指数", "market": "A股", "sina": "sh000012", "em": "1.000012", "tencent": "sh000012", "base_price": 232.9, "unit": "点"},
    # US & Global Equity Indices
    {"symbol": "us.DJI", "name": "道琼斯工业", "market": "美股", "sina": "gb_dji", "em": "100.DJIA", "tencent": "usDJI", "base_price": 50760.0, "unit": "点"},
    {"symbol": "us.IXIC", "name": "纳斯达克", "market": "美股", "sina": "gb_ixic", "em": "100.NDX", "tencent": "usIXIC", "base_price": 24186.0, "unit": "点"},
    {"symbol": "us.INX", "name": "标普500", "market": "美股", "sina": "gb_inx", "em": "100.SPX", "tencent": "usINX", "base_price": 7297.0, "unit": "点"},
    {"symbol": "hk.HSI", "name": "恒生指数", "market": "全球指数", "sina": "rt_hkHSI", "tencent": "hkHSI", "base_price": 22500.0, "unit": "点"},
    {"symbol": "hk.HSTECH", "name": "恒生科技", "market": "全球指数", "sina": "rt_hkHSTECH", "tencent": "hkHSTECH", "base_price": 5200.0, "unit": "点"},
    {"symbol": "glb.NKY", "name": "日经225", "market": "全球指数", "sina": "znb_NKY", "base_price": 59623.0, "unit": "点"},
    {"symbol": "glb.DAX", "name": "德国DAX30", "market": "全球指数", "sina": "znb_DAX", "base_price": 25920.0, "unit": "点"},
    {"symbol": "glb.UKX", "name": "英国富时100", "market": "全球指数", "sina": "znb_UKX", "base_price": 10989.0, "unit": "点"},
    # Global Commodities
    {"symbol": "cmd.GC", "name": "COMEX黄金", "market": "大宗商品", "sina": "hf_GC", "sina_hist": "GC", "base_price": 3820.0, "unit": "美元/盎司"},
    {"symbol": "cmd.SI", "name": "COMEX白银", "market": "大宗商品", "sina": "hf_SI", "sina_hist": "SI", "base_price": 46.5, "unit": "美元/盎司"},
    {"symbol": "cmd.CL", "name": "WTI原油", "market": "大宗商品", "sina": "hf_CL", "sina_hist": "CL", "base_price": 82.9, "unit": "美元/桶"},
    {"symbol": "cmd.OIL", "name": "布伦特原油", "market": "大宗商品", "sina": "hf_OIL", "sina_hist": "OIL", "base_price": 90.8, "unit": "美元/桶"},
    {"symbol": "cmd.HG", "name": "COMEX铜", "market": "大宗商品", "sina": "hf_HG", "sina_hist": "HG", "base_price": 567.8, "unit": "美分/磅"},
    {"symbol": "cmd.NG", "name": "NYMEX天然气", "market": "大宗商品", "sina": "hf_NG", "sina_hist": "NG", "base_price": 3.55, "unit": "美元/百万英热"},
    {"symbol": "cmd.S", "name": "CBOT大豆", "market": "大宗商品", "sina": "hf_S", "sina_hist": "S", "base_price": 1258.0, "unit": "美分/蒲式耳"},
    {"symbol": "cmd.C", "name": "CBOT玉米", "market": "大宗商品", "sina": "hf_C", "sina_hist": "C", "base_price": 460.0, "unit": "美分/蒲式耳"},
]

A_SHARES: List[Dict] = [
    {"symbol": "sh600519", "name": "贵州茅台", "sector": "食品饮料", "cap": 19500, "pe": 22.8, "pb": 8.4, "base_price": 1545.0},
    {"symbol": "sz300750", "name": "宁德时代", "sector": "电力设备", "cap": 11600, "pe": 24.5, "pb": 5.2, "base_price": 265.0},
    {"symbol": "sh601318", "name": "中国平安", "sector": "非银金融", "cap": 9800, "pe": 8.9, "pb": 1.05, "base_price": 54.5},
    {"symbol": "sh600036", "name": "招商银行", "sector": "银行", "cap": 9600, "pe": 6.4, "pb": 0.96, "base_price": 38.2},
    {"symbol": "sz002594", "name": "比亚迪", "sector": "汽车", "cap": 8400, "pe": 23.6, "pb": 5.4, "base_price": 288.0},
    {"symbol": "sz000858", "name": "五粮液", "sector": "食品饮料", "cap": 5600, "pe": 17.5, "pb": 4.2, "base_price": 146.0},
    {"symbol": "sz000333", "name": "美的集团", "sector": "家用电器", "cap": 5500, "pe": 14.3, "pb": 3.1, "base_price": 73.5},
    {"symbol": "sh601899", "name": "紫金矿业", "sector": "有色金属", "cap": 4500, "pe": 15.2, "pb": 3.6, "base_price": 16.8},
    {"symbol": "sh600900", "name": "长江电力", "sector": "公用事业", "cap": 7200, "pe": 22.1, "pb": 3.4, "base_price": 29.4},
    {"symbol": "sh600276", "name": "恒瑞医药", "sector": "医药生物", "cap": 3100, "pe": 52.4, "pb": 7.1, "base_price": 48.6},
    {"symbol": "sh601398", "name": "工商银行", "sector": "银行", "cap": 21800, "pe": 6.1, "pb": 0.62, "base_price": 6.15},
    {"symbol": "sh601288", "name": "农业银行", "sector": "银行", "cap": 17200, "pe": 6.3, "pb": 0.68, "base_price": 4.92},
    {"symbol": "sh601857", "name": "中国石油", "sector": "石油石化", "cap": 15200, "pe": 9.4, "pb": 1.03, "base_price": 8.35},
    {"symbol": "sh600938", "name": "中国海油", "sector": "石油石化", "cap": 12800, "pe": 8.8, "pb": 1.78, "base_price": 27.1},
    {"symbol": "sh601088", "name": "中国神华", "sector": "煤炭", "cap": 8300, "pe": 13.8, "pb": 2.04, "base_price": 41.8},
    {"symbol": "sh688981", "name": "中芯国际", "sector": "电子", "cap": 7400, "pe": 128.0, "pb": 4.9, "base_price": 92.5},
    {"symbol": "sh688256", "name": "寒武纪", "sector": "电子", "cap": 2400, "pe": -1.0, "pb": 42.0, "base_price": 568.0},
    {"symbol": "sh601138", "name": "工业富联", "sector": "电子", "cap": 4600, "pe": 19.6, "pb": 3.2, "base_price": 23.4},
    {"symbol": "sz002475", "name": "立讯精密", "sector": "电子", "cap": 2950, "pe": 22.8, "pb": 4.7, "base_price": 41.2},
    {"symbol": "sz300760", "name": "迈瑞医疗", "sector": "医药生物", "cap": 3250, "pe": 25.4, "pb": 8.6, "base_price": 268.0},
    {"symbol": "sz300059", "name": "东方财富", "sector": "非银金融", "cap": 4050, "pe": 46.2, "pb": 5.3, "base_price": 25.6},
    {"symbol": "sh600030", "name": "中信证券", "sector": "非银金融", "cap": 4450, "pe": 21.3, "pb": 1.65, "base_price": 30.1},
    {"symbol": "sz002415", "name": "海康威视", "sector": "计算机", "cap": 2980, "pe": 21.5, "pb": 4.0, "base_price": 32.1},
    {"symbol": "sz300274", "name": "阳光电源", "sector": "电力设备", "cap": 1780, "pe": 16.4, "pb": 5.1, "base_price": 86.2},
    {"symbol": "sh601012", "name": "隆基绿能", "sector": "电力设备", "cap": 1350, "pe": -1.0, "pb": 2.0, "base_price": 17.8},
    {"symbol": "sh600309", "name": "万华化学", "sector": "基础化工", "cap": 2360, "pe": 14.8, "pb": 2.5, "base_price": 75.3},
    {"symbol": "sz002714", "name": "牧原股份", "sector": "农林牧渔", "cap": 2250, "pe": 15.6, "pb": 3.1, "base_price": 41.2},
    {"symbol": "sz002352", "name": "顺丰控股", "sector": "交通运输", "cap": 2080, "pe": 21.2, "pb": 2.2, "base_price": 42.8},
    {"symbol": "sh603259", "name": "药明康德", "sector": "医药生物", "cap": 1620, "pe": 16.9, "pb": 2.8, "base_price": 55.6},
    {"symbol": "sz000651", "name": "格力电器", "sector": "家用电器", "cap": 2480, "pe": 8.1, "pb": 2.0, "base_price": 44.1},
    {"symbol": "sh603501", "name": "韦尔股份", "sector": "电子", "cap": 1280, "pe": 43.0, "pb": 5.6, "base_price": 106.5},
    {"symbol": "sz002230", "name": "科大讯飞", "sector": "计算机", "cap": 1180, "pe": 185.0, "pb": 6.8, "base_price": 51.2},
    {"symbol": "sh688111", "name": "金山办公", "sector": "计算机", "cap": 1420, "pe": 96.0, "pb": 13.5, "base_price": 308.0},
    {"symbol": "sh600031", "name": "三一重工", "sector": "机械设备", "cap": 1450, "pe": 24.1, "pb": 2.1, "base_price": 17.2},
    {"symbol": "sh600887", "name": "伊利股份", "sector": "食品饮料", "cap": 1850, "pe": 15.4, "pb": 3.4, "base_price": 29.1},
    {"symbol": "sh603288", "name": "海天味业", "sector": "食品饮料", "cap": 2420, "pe": 39.2, "pb": 8.1, "base_price": 43.6},
    {"symbol": "sz000568", "name": "泸州老窖", "sector": "食品饮料", "cap": 2050, "pe": 14.6, "pb": 4.5, "base_price": 139.5},
    {"symbol": "sh601225", "name": "陕西煤业", "sector": "煤炭", "cap": 2380, "pe": 11.4, "pb": 2.5, "base_price": 24.5},
    {"symbol": "sh601668", "name": "中国建筑", "sector": "建筑装饰", "cap": 2520, "pe": 4.7, "pb": 0.58, "base_price": 6.08},
    {"symbol": "sh601888", "name": "中国中免", "sector": "商贸零售", "cap": 1420, "pe": 25.8, "pb": 2.6, "base_price": 68.5},
    {"symbol": "sz000725", "name": "京东方A", "sector": "电子", "cap": 1680, "pe": 35.0, "pb": 1.28, "base_price": 4.46},
    {"symbol": "sz002371", "name": "北方华创", "sector": "电子", "cap": 2180, "pe": 38.5, "pb": 7.6, "base_price": 409.0},
    {"symbol": "sz300308", "name": "中际旭创", "sector": "通信", "cap": 1520, "pe": 31.4, "pb": 8.9, "base_price": 136.0},
    {"symbol": "sz300502", "name": "新易盛", "sector": "通信", "cap": 880, "pe": 42.1, "pb": 11.5, "base_price": 124.0},
    {"symbol": "sh601127", "name": "赛力斯", "sector": "汽车", "cap": 2050, "pe": 38.0, "pb": 14.2, "base_price": 135.5},
    {"symbol": "sz000977", "name": "浪潮信息", "sector": "计算机", "cap": 780, "pe": 35.6, "pb": 4.1, "base_price": 52.8},
    {"symbol": "sh600941", "name": "中国移动", "sector": "通信", "cap": 23100, "pe": 16.5, "pb": 1.68, "base_price": 107.8},
    {"symbol": "sh601166", "name": "兴业银行", "sector": "银行", "cap": 3980, "pe": 5.3, "pb": 0.54, "base_price": 19.2},
]

US_STOCKS: List[Dict] = [
    {"symbol": "us.AAPL", "name": "苹果", "sina": "gb_aapl", "sector": "科技硬件", "cap": 34800, "pe": 35.2, "pb": 54.0, "base_price": 234.5},
    {"symbol": "us.NVDA", "name": "英伟达", "sina": "gb_nvda", "sector": "半导体AI", "cap": 34200, "pe": 54.8, "pb": 51.0, "base_price": 141.2},
    {"symbol": "us.MSFT", "name": "微软", "sina": "gb_msft", "sector": "云计算软件", "cap": 31800, "pe": 34.6, "pb": 11.8, "base_price": 428.0},
    {"symbol": "us.GOOGL", "name": "谷歌", "sina": "gb_googl", "sector": "互联网AI", "cap": 21500, "pe": 23.1, "pb": 6.9, "base_price": 175.4},
    {"symbol": "us.AMZN", "name": "亚马逊", "sina": "gb_amzn", "sector": "电商云服务", "cap": 22400, "pe": 44.5, "pb": 8.7, "base_price": 212.8},
    {"symbol": "us.META", "name": "Meta", "sina": "gb_meta", "sector": "互联网AI", "cap": 15100, "pe": 28.4, "pb": 9.3, "base_price": 596.0},
    {"symbol": "us.TSLA", "name": "特斯拉", "sina": "gb_tsla", "sector": "新能源车", "cap": 11200, "pe": 96.0, "pb": 16.2, "base_price": 352.0},
    {"symbol": "us.AVGO", "name": "博通", "sina": "gb_avgo", "sector": "半导体AI", "cap": 8200, "pe": 68.0, "pb": 11.4, "base_price": 174.5},
    {"symbol": "us.TSM", "name": "台积电", "sina": "gb_tsm", "sector": "半导体AI", "cap": 9900, "pe": 29.8, "pb": 7.8, "base_price": 192.4},
    {"symbol": "us.AMD", "name": "AMD", "sina": "gb_amd", "sector": "半导体AI", "cap": 2250, "pe": 48.0, "pb": 4.0, "base_price": 139.2},
    {"symbol": "us.JPM", "name": "摩根大通", "sina": "gb_jpm", "sector": "金融银行", "cap": 6850, "pe": 13.4, "pb": 2.1, "base_price": 244.0},
    {"symbol": "us.LLY", "name": "礼来", "sina": "gb_lly", "sector": "医药生物", "cap": 7650, "pe": 78.5, "pb": 52.0, "base_price": 806.0},
    {"symbol": "us.XOM", "name": "埃克森美孚", "sina": "gb_xom", "sector": "能源石油", "cap": 5200, "pe": 14.5, "pb": 1.9, "base_price": 118.4},
    {"symbol": "us.NFLX", "name": "奈飞", "sina": "gb_nflx", "sector": "流媒体", "cap": 3850, "pe": 49.5, "pb": 16.8, "base_price": 898.0},
    {"symbol": "us.BABA", "name": "阿里巴巴", "sina": "gb_baba", "sector": "热门中概", "cap": 2120, "pe": 15.8, "pb": 1.5, "base_price": 88.6},
    {"symbol": "us.PDD", "name": "拼多多", "sina": "gb_pdd", "sector": "热门中概", "cap": 1480, "pe": 10.6, "pb": 4.1, "base_price": 106.5},
    {"symbol": "us.JD", "name": "京东", "sina": "gb_jd", "sector": "热门中概", "cap": 560, "pe": 11.4, "pb": 1.6, "base_price": 36.8},
    {"symbol": "us.BIDU", "name": "百度", "sina": "gb_bidu", "sector": "热门中概", "cap": 310, "pe": 10.2, "pb": 0.85, "base_price": 88.2},
    {"symbol": "us.LI", "name": "理想汽车", "sina": "gb_li", "sector": "热门中概", "cap": 250, "pe": 18.2, "pb": 2.9, "base_price": 23.8},
    {"symbol": "us.NIO", "name": "蔚来", "sina": "gb_nio", "sector": "热门中概", "cap": 102, "pe": -1.0, "pb": 3.4, "base_price": 4.85},
    {"symbol": "us.BILI", "name": "哔哩哔哩", "sina": "gb_bili", "sector": "热门中概", "cap": 86, "pe": -1.0, "pb": 4.2, "base_price": 20.6},
]

CONCEPTS: List[Dict] = [
    {"code": "BK_AI", "name": "AI算力与大模型", "stocks": ["sh688256", "sz300308", "sz300502", "sz000977", "sh601138", "sz002230", "sh688111"]},
    {"code": "BK_SEMI", "name": "国产半导体芯片", "stocks": ["sh688981", "sz002371", "sh603501", "sh688256", "sz002475", "sz000725"]},
    {"code": "BK_NEV", "name": "新能源汽车与智驾", "stocks": ["sz002594", "sz300750", "sh601127", "sz002415", "sz002475"]},
    {"code": "BK_PV", "name": "光伏与新型储能", "stocks": ["sz300274", "sh601012", "sz300750", "sh600900"]},
    {"code": "BK_DIV", "name": "高股息央企红利", "stocks": ["sh601398", "sh601288", "sh601857", "sh600938", "sh601088", "sh600900", "sh600941", "sh601668"]},
    {"code": "BK_FIN", "name": "大金融与券商", "stocks": ["sz300059", "sh600030", "sh601318", "sh600036", "sh601166"]},
    {"code": "BK_CONS", "name": "核心大消费", "stocks": ["sh600519", "sz000858", "sz000568", "sh600887", "sh603288", "sh601888", "sz000333", "sz000651"]},
    {"code": "BK_MED", "name": "创新药与医疗器械", "stocks": ["sh600276", "sz300760", "sh603259"]},
    {"code": "BK_RES", "name": "有色黄金与能源", "stocks": ["sh601899", "sh601088", "sh601225", "sh601857", "sh600938", "sh600309"]},
    {"code": "BK_CE", "name": "消费电子与果链", "stocks": ["sz002475", "sh601138", "sz000725", "sh603501"]},
]

SW_INDUSTRIES: List[Dict] = [
    {"code": "SW_BANK", "name": "银行", "pe": 6.1, "pe_pct": 42, "pb": 0.65, "pb_pct": 28, "stocks": ["sh600036", "sh601398", "sh601288", "sh601166"]},
    {"code": "SW_NBFIN", "name": "非银金融", "pe": 18.4, "pe_pct": 58, "pb": 1.62, "pb_pct": 52, "stocks": ["sh601318", "sh600030", "sz300059"]},
    {"code": "SW_FOOD", "name": "食品饮料", "pe": 21.6, "pe_pct": 18, "pb": 5.1, "pb_pct": 24, "stocks": ["sh600519", "sz000858", "sz000568", "sh600887", "sh603288"]},
    {"code": "SW_ELEC", "name": "电子", "pe": 46.8, "pe_pct": 76, "pb": 3.85, "pb_pct": 68, "stocks": ["sh688981", "sh688256", "sh601138", "sz002475", "sh603501", "sz002371", "sz000725"]},
    {"code": "SW_PWR", "name": "电力设备", "pe": 26.2, "pe_pct": 34, "pb": 2.9, "pb_pct": 31, "stocks": ["sz300750", "sz300274", "sh601012"]},
    {"code": "SW_COMP", "name": "计算机", "pe": 58.4, "pe_pct": 81, "pb": 4.2, "pb_pct": 65, "stocks": ["sz002415", "sz002230", "sh688111", "sz000977"]},
    {"code": "SW_COMM", "name": "通信", "pe": 29.5, "pe_pct": 62, "pb": 2.7, "pb_pct": 59, "stocks": ["sh600941", "sz300308", "sz300502"]},
    {"code": "SW_AUTO", "name": "汽车", "pe": 25.8, "pe_pct": 54, "pb": 2.8, "pb_pct": 61, "stocks": ["sz002594", "sh601127"]},
    {"code": "SW_MED", "name": "医药生物", "pe": 28.1, "pe_pct": 22, "pb": 2.9, "pb_pct": 19, "stocks": ["sh600276", "sz300760", "sh603259"]},
    {"code": "SW_HOME", "name": "家用电器", "pe": 13.8, "pe_pct": 35, "pb": 2.6, "pb_pct": 44, "stocks": ["sz000333", "sz000651"]},
    {"code": "SW_COAL", "name": "煤炭", "pe": 11.9, "pe_pct": 64, "pb": 1.65, "pb_pct": 72, "stocks": ["sh601088", "sh601225"]},
    {"code": "SW_OIL", "name": "石油石化", "pe": 10.8, "pe_pct": 48, "pb": 1.15, "pb_pct": 45, "stocks": ["sh601857", "sh600938"]},
    {"code": "SW_METAL", "name": "有色金属", "pe": 18.6, "pe_pct": 38, "pb": 2.4, "pb_pct": 51, "stocks": ["sh601899"]},
    {"code": "SW_UTIL", "name": "公用事业", "pe": 17.5, "pe_pct": 49, "pb": 1.85, "pb_pct": 55, "stocks": ["sh600900"]},
    {"code": "SW_CHEM", "name": "基础化工", "pe": 19.2, "pe_pct": 29, "pb": 1.9, "pb_pct": 26, "stocks": ["sh600309"]},
    {"code": "SW_TRANS", "name": "交通运输", "pe": 15.1, "pe_pct": 41, "pb": 1.5, "pb_pct": 38, "stocks": ["sz002352"]},
]

# Build fast lookup maps
SYMBOL_MAP: Dict[str, Dict] = {}

for item in INDICES:
    SYMBOL_MAP[item["symbol"]] = {**item, "is_index": item["market"] != "大宗商品", "sector": item["market"]}

for item in A_SHARES:
    code = item["symbol"]
    em_prefix = "1" if code.startswith("sh") else "0"
    SYMBOL_MAP[code] = {
        **item,
        "market": "A股",
        "sina": code,
        "tencent": code,
        "em": f"{em_prefix}.{code[2:]}",
        "unit": "元",
        "is_index": False,
    }

for item in US_STOCKS:
    SYMBOL_MAP[item["symbol"]] = {
        **item,
        "market": "美股",
        "tencent": f"us{item['symbol'][3:]}",
        "unit": "美元",
        "is_index": False,
    }


# Dynamic runtime registry for any searched A-share / ETF / US symbol outside the core curated pool
DYNAMIC_SYMBOLS: Dict[str, Dict] = {}


def register_dynamic_symbol(symbol: str, name: str, market: str = "A股", sector: str = "") -> Dict:
    s = symbol.strip()
    if s in SYMBOL_MAP:
        return SYMBOL_MAP[s]
    low = s.lower()
    if low.startswith(("sh", "sz", "bj")) and len(low) == 8 and low[2:].isdigit():
        em_prefix = "1" if low.startswith("sh") else "0"
        entry = {
            "symbol": low,
            "name": name or low.upper(),
            "market": market or "A股",
            "sector": sector or ("北交所" if low.startswith("bj") else ("ETF/基金" if low[2:4] in ("51", "56", "58", "15", "16") else "A股")),
            "sina": low,
            "tencent": low,
            "em": f"{em_prefix}.{low[2:]}",
            "unit": "元",
            "cap": 0,
            "pe": 0,
            "pb": 0,
            "base_price": 20.0,
            "is_index": False,
        }
        DYNAMIC_SYMBOLS[low] = entry
        return entry
    if s.startswith("us."):
        ticker = s[3:].upper()
        key = f"us.{ticker}"
        entry = {
            "symbol": key,
            "name": name or ticker,
            "market": "美股",
            "sector": sector or "美股",
            "sina": f"gb_{ticker.lower()}",
            "tencent": f"us{ticker}",
            "unit": "美元",
            "cap": 0,
            "pe": 0,
            "pb": 0,
            "base_price": 100.0,
            "is_index": False,
        }
        DYNAMIC_SYMBOLS[key] = entry
        return entry
    return DYNAMIC_SYMBOLS.get(s) or {}


def get_symbol_info(symbol: str) -> Optional[Dict]:
    s = symbol.strip()
    if s in SYMBOL_MAP:
        return SYMBOL_MAP[s]
    if s in DYNAMIC_SYMBOLS:
        return DYNAMIC_SYMBOLS[s]

    low = s.lower()
    if low in SYMBOL_MAP:
        return SYMBOL_MAP[low]
    if low in DYNAMIC_SYMBOLS:
        return DYNAMIC_SYMBOLS[low]

    # Explicit A-share / BSE / ETF prefixed symbol: sh600438, sz000002, bj920799, sh510300
    if low.startswith(("sh", "sz", "bj")) and len(low) == 8 and low[2:].isdigit():
        return register_dynamic_symbol(low, low.upper(), "A股")

    # Raw 6-digit A-share / BSE / ETF code
    if len(s) == 6 and s.isdigit():
        if s.startswith(("92", "8", "4")):
            pref = f"bj{s}"
        elif s.startswith(("6", "5", "9")):
            pref = f"sh{s}"
        else:
            pref = f"sz{s}"
        if pref in SYMBOL_MAP:
            return SYMBOL_MAP[pref]
        if pref in DYNAMIC_SYMBOLS:
            return DYNAMIC_SYMBOLS[pref]
        return register_dynamic_symbol(pref, pref.upper(), "A股")

    # Try raw US ticker (e.g. AAPL or us.aapl)
    up = s.upper()
    if up.startswith("US."):
        up = up[3:]
    if up.isascii() and up.isalpha() and 1 <= len(up) <= 6:
        key = f"us.{up}"
        if key in SYMBOL_MAP:
            return SYMBOL_MAP[key]
        if key in DYNAMIC_SYMBOLS:
            return DYNAMIC_SYMBOLS[key]
        return register_dynamic_symbol(key, up, "美股")
    return None
