"""Backtest engine with commission, slippage, benchmark comparison, trades & attribution."""
from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Optional
import numpy as np
import pandas as pd

from .strategies import STRATEGY_MAP, generate_signals, merge_params


def run_backtest(
    bars: List[Dict[str, Any]],
    benchmark_bars: List[Dict[str, Any]],
    symbol: str,
    symbol_name: str,
    benchmark_symbol: str,
    benchmark_name: str,
    strategy_id: str,
    params: Optional[Dict[str, Any]] = None,
    initial_capital: float = 100000.0,
    commission_rate: float = 0.0005,
    slippage_rate: float = 0.0005,
) -> Dict[str, Any]:
    if not bars or len(bars) < 15:
        raise ValueError("所选时间区间 K 线数据不足（至少需要 15 个交易日）")

    merged_params = merge_params(strategy_id, params)
    signals = generate_signals(bars, strategy_id, merged_params)
    sig_by_index = {s["index"]: s for s in signals}

    # Align benchmark close prices by date
    bench_map = {b["date"]: float(b["close"]) for b in benchmark_bars} if benchmark_bars else {}
    first_bench_price: Optional[float] = None
    last_bench_price: Optional[float] = None

    cash = float(initial_capital)
    shares = 0.0
    entry_price_net = 0.0
    entry_date = ""
    entry_fee = 0.0
    entry_idx = 0
    total_fees = 0.0

    trades: List[Dict[str, Any]] = []
    equity_curve: List[Dict[str, Any]] = []
    peak_equity = float(initial_capital)

    for i, bar in enumerate(bars):
        date = bar["date"]
        close = float(bar["close"])
        sig = sig_by_index.get(i)

        if sig and sig["type"] == "BUY" and shares == 0.0 and cash > 0:
            exec_price = close * (1.0 + slippage_rate)
            # Allocate 98% of cash to leave tiny buffer for fee precision
            gross_cost = cash / (1.0 + commission_rate)
            shares = gross_cost / exec_price
            fee = gross_cost * commission_rate
            cash = max(0.0, cash - gross_cost - fee)
            total_fees += fee
            entry_price_net = exec_price
            entry_date = date
            entry_fee = fee
            entry_idx = i

        elif sig and sig["type"] == "SELL" and shares > 0.0:
            exec_price = close * (1.0 - slippage_rate)
            gross_proceeds = shares * exec_price
            fee = gross_proceeds * commission_rate
            net_proceeds = gross_proceeds - fee
            cost_basis = shares * entry_price_net + entry_fee
            pnl = net_proceeds - cost_basis
            pnl_pct = (pnl / cost_basis * 100.0) if cost_basis > 0 else 0.0
            total_fees += fee
            trades.append({
                "id": len(trades) + 1,
                "entry_date": entry_date,
                "exit_date": date,
                "entry_price": round(entry_price_net, 3),
                "exit_price": round(exec_price, 3),
                "shares": round(shares, 2),
                "pnl": round(pnl, 2),
                "pnl_pct": round(pnl_pct, 2),
                "fee": round(entry_fee + fee, 2),
                "holding_days": max(1, i - entry_idx),
                "reason": sig["reason"],
            })
            cash += net_proceeds
            shares = 0.0

        equity = cash + shares * close
        if equity > peak_equity:
            peak_equity = equity
        dd_pct = (equity / peak_equity - 1.0) * 100.0 if peak_equity > 0 else 0.0

        b_price = bench_map.get(date, last_bench_price)
        if b_price is not None:
            last_bench_price = b_price
            if first_bench_price is None:
                first_bench_price = b_price
        bench_equity = (
            initial_capital * (last_bench_price / first_bench_price)
            if (first_bench_price and last_bench_price and first_bench_price > 0)
            else initial_capital
        )

        equity_curve.append({
            "date": date,
            "equity": round(equity, 2),
            "benchmark_equity": round(bench_equity, 2),
            "return_pct": round((equity / initial_capital - 1.0) * 100.0, 2),
            "benchmark_pct": round((bench_equity / initial_capital - 1.0) * 100.0, 2),
            "drawdown_pct": round(dd_pct, 2),
        })

    # If still holding at end, record unrealized position summary (mark-to-market)
    if shares > 0.0:
        last_bar = bars[-1]
        close = float(last_bar["close"])
        gross_proceeds = shares * close
        cost_basis = shares * entry_price_net + entry_fee
        pnl = gross_proceeds - cost_basis
        pnl_pct = (pnl / cost_basis * 100.0) if cost_basis > 0 else 0.0
        trades.append({
            "id": len(trades) + 1,
            "entry_date": entry_date,
            "exit_date": f"{last_bar['date']} (持仓中)",
            "entry_price": round(entry_price_net, 3),
            "exit_price": round(close, 3),
            "shares": round(shares, 2),
            "pnl": round(pnl, 2),
            "pnl_pct": round(pnl_pct, 2),
            "fee": round(entry_fee, 2),
            "holding_days": max(1, len(bars) - 1 - entry_idx),
            "reason": "期末持仓按收盘价估值",
        })

    # Compute core performance metrics
    eq_series = pd.Series([p["equity"] for p in equity_curve], dtype=float)
    daily_rets = eq_series.pct_change().dropna()
    n_days = len(equity_curve)
    final_equity = float(eq_series.iloc[-1])
    total_return = final_equity / initial_capital - 1.0
    bench_final = float(equity_curve[-1]["benchmark_equity"])
    bench_return = bench_final / initial_capital - 1.0
    years = max(n_days / 252.0, 1.0 / 252.0)
    annual_return = (1.0 + total_return) ** (1.0 / years) - 1.0 if total_return > -0.99 else -1.0
    max_drawdown = float(min(p["drawdown_pct"] for p in equity_curve))

    ann_vol = float(daily_rets.std() * np.sqrt(252)) if len(daily_rets) > 1 else 0.0
    rf = 0.02
    sharpe = (annual_return - rf) / ann_vol if ann_vol > 1e-8 else 0.0
    downside = daily_rets[daily_rets < 0]
    down_vol = float(downside.std() * np.sqrt(252)) if len(downside) > 1 else 0.0
    sortino = (annual_return - rf) / down_vol if down_vol > 1e-8 else sharpe
    calmar = (annual_return * 100.0) / abs(max_drawdown) if abs(max_drawdown) > 0.01 else 0.0

    wins = [t for t in trades if t["pnl"] > 0]
    losses = [t for t in trades if t["pnl"] <= 0]
    win_rate = (len(wins) / len(trades) * 100.0) if trades else 0.0
    avg_win = float(np.mean([t["pnl"] for t in wins])) if wins else 0.0
    avg_loss = abs(float(np.mean([t["pnl"] for t in losses]))) if losses else 0.0
    profit_loss_ratio = (avg_win / avg_loss) if avg_loss > 1e-6 else (avg_win if avg_win > 0 else 0.0)

    # Basic Performance Attribution: Monthly returns & Return decomposition
    eq_df = pd.DataFrame(equity_curve)
    eq_df["ym"] = eq_df["date"].str.slice(0, 7)
    monthly_rows = []
    prev_eq = initial_capital
    prev_bm = initial_capital
    for ym, grp in eq_df.groupby("ym", sort=True):
        end_eq = float(grp["equity"].iloc[-1])
        end_bm = float(grp["benchmark_equity"].iloc[-1])
        m_ret = (end_eq / prev_eq - 1.0) * 100.0 if prev_eq > 0 else 0.0
        b_ret = (end_bm / prev_bm - 1.0) * 100.0 if prev_bm > 0 else 0.0
        monthly_rows.append({
            "month": ym,
            "strategy_pct": round(m_ret, 2),
            "benchmark_pct": round(b_ret, 2),
            "excess_pct": round(m_ret - b_ret, 2),
        })
        prev_eq = end_eq
        prev_bm = end_bm

    # Beta & Alpha approximation vs benchmark
    bm_series = pd.Series([p["benchmark_equity"] for p in equity_curve], dtype=float)
    bm_rets = bm_series.pct_change().dropna()
    beta = 0.0
    if len(daily_rets) > 5 and len(bm_rets) == len(daily_rets) and float(bm_rets.var()) > 1e-10:
        beta = float(np.cov(daily_rets, bm_rets)[0, 1] / bm_rets.var())
    alpha_pct = round((total_return - beta * bench_return) * 100.0, 2)

    strat_name = STRATEGY_MAP[strategy_id]["name"]
    excess_pct = round((total_return - bench_return) * 100.0, 2)

    takeaways = [
        f"区间总收益 {round(total_return * 100.0, 2):+.2f}%（年化 {round(annual_return * 100.0, 2):+.2f}%），相对{benchmark_name}超额 {excess_pct:+.2f}%。",
        f"最大回撤 {max_drawdown:.2f}%，夏普比率 {sharpe:.2f}，年化波动率 {round(ann_vol * 100.0, 2):.2f}%。",
        f"共完成 {len(trades)} 笔交易，胜率 {win_rate:.1f}%，盈亏比 {profit_loss_ratio:.2f}，估算 Alpha {alpha_pct:+.2f}%（Beta {beta:.2f}）。",
    ]

    return {
        "run_id": f"{symbol}_{strategy_id}_{datetime.now().strftime('%H%M%S')}",
        "symbol": symbol,
        "symbol_name": symbol_name,
        "benchmark_symbol": benchmark_symbol,
        "benchmark_name": benchmark_name,
        "strategy_id": strategy_id,
        "strategy_name": strat_name,
        "params": merged_params,
        "start_date": bars[0]["date"],
        "end_date": bars[-1]["date"],
        "initial_capital": initial_capital,
        "commission_rate": commission_rate,
        "slippage_rate": slippage_rate,
        "metrics": {
            "total_return_pct": round(total_return * 100.0, 2),
            "annual_return_pct": round(annual_return * 100.0, 2),
            "benchmark_return_pct": round(bench_return * 100.0, 2),
            "excess_return_pct": excess_pct,
            "max_drawdown_pct": round(max_drawdown, 2),
            "sharpe_ratio": round(sharpe, 2),
            "sortino_ratio": round(sortino, 2),
            "calmar_ratio": round(calmar, 2),
            "volatility_pct": round(ann_vol * 100.0, 2),
            "win_rate_pct": round(win_rate, 1),
            "profit_loss_ratio": round(profit_loss_ratio, 2),
            "trade_count": len(trades),
            "final_equity": round(final_equity, 2),
            "total_fees": round(total_fees, 2),
            "beta": round(beta, 2),
            "alpha_pct": alpha_pct,
        },
        "equity_curve": equity_curve,
        "trades": trades,
        "signals": signals,
        "attribution": {
            "monthly_returns": monthly_rows[-18:],
            "win_count": len(wins),
            "loss_count": len(losses),
            "avg_win": round(avg_win, 2),
            "avg_loss": round(-avg_loss, 2),
            "beta": round(beta, 2),
            "alpha_pct": alpha_pct,
        },
        "takeaways": takeaways,
    }
