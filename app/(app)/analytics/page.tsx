import Link from "next/link";
import { ChartCard } from "@/components/chart-card";
import { EquityCurveChart } from "@/components/equity-curve-chart";
import { PerformanceBarChart } from "@/components/performance-bar-chart";
import { SetupPerformanceSection } from "@/components/setup-performance-section";
import { applyTradeFilters, buildDashboardAnalytics } from "@/lib/analytics";
import { getDashboardData } from "@/lib/data";
import { cn, formatCurrency } from "@/lib/utils";
import { MARKETS, type EdgePerformancePoint } from "@/lib/types";

export default async function AnalyticsPage({
  searchParams
}: {
  searchParams: Promise<{ account?: string; from?: string; to?: string; market?: string; timeframe?: string }>;
}) {
  const params = await searchParams;
  const selectedAccount = params.account ?? "all";
  const { accounts, trades } = await getDashboardData();
  const filteredTrades = applyTradeFilters(trades, {
    account: selectedAccount,
    from: params.from,
    to: params.to,
    market: params.market,
    timeframe: params.timeframe
  });
  const analytics = buildDashboardAnalytics(filteredTrades);
  const { summary } = analytics;
  const timeframes = [...new Set(trades.map((trade) => trade.executionTimeframe).filter(Boolean))].sort();

  return (
    <div className="space-y-6">
      <section className="panel p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-emerald-300">Analytics</p>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight">Performance depth, not just headline stats.</h1>
            <p className="mt-3 max-w-3xl text-slate-400">
              Account rankings, expectancy, setup rankings, weekday data, weekly performance, and psychology rates all pull from the same trade journal.
            </p>
          </div>
          <form className="grid w-full gap-3 sm:grid-cols-2 xl:w-auto xl:grid-cols-5">
            <div>
              <label className="label">Account</label>
              <select className="field" name="account" defaultValue={selectedAccount}>
                <option value="all">All Accounts</option>
                {accounts.map((account) => <option key={account.id} value={account.id} data-i18n-skip>{account.accountName}</option>)}
              </select>
            </div>
            <div><label className="label">From</label><input className="field" type="date" name="from" defaultValue={params.from} /></div>
            <div><label className="label">To</label><input className="field" type="date" name="to" defaultValue={params.to} /></div>
            <div>
              <label className="label">Market</label>
              <select className="field" name="market" defaultValue={params.market ?? "all"}>
                <option value="all">All Markets</option>
                {MARKETS.map((market) => <option key={market} value={market}>{market}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Timeframe</label>
              <select className="field" name="timeframe" defaultValue={params.timeframe ?? "all"}>
                <option value="all">All Timeframes</option>
                {timeframes.map((timeframe) => <option key={timeframe} value={timeframe}>{timeframe}</option>)}
              </select>
            </div>
            <div className="flex flex-wrap gap-3 sm:col-span-2 xl:col-span-5 xl:justify-end">
              <button className="rounded-full bg-emerald-400 px-5 py-3 text-sm font-semibold text-slate-950">Apply filters</button>
              <Link href="/analytics" className="rounded-full border border-white/10 bg-white/5 px-5 py-3 text-sm font-semibold text-white">Reset</Link>
            </div>
          </form>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <div className="panel p-5"><p className="label">PnL</p><p className={`text-3xl font-semibold tabular-nums ${summary.netPnl >= 0 ? "text-profit" : "text-loss"}`}>{formatCurrency(summary.netPnl)}</p></div>
        <div className="panel p-5"><p className="label">Win rate</p><p className="text-3xl font-semibold tabular-nums">{summary.winRate.toFixed(2)}%</p></div>
        <div className="panel p-5"><p className="label">Total trades</p><p className="text-3xl font-semibold tabular-nums">{summary.totalTrades}</p></div>
        <div className="panel p-5"><p className="label">Average RR</p><p className="text-3xl font-semibold tabular-nums">{summary.averageRr.toFixed(2)}R</p></div>
        <div className="panel p-5"><p className="label">Profit factor</p><p className="text-3xl font-semibold tabular-nums">{summary.profitFactor.toFixed(2)}</p></div>
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <ChartCard title="Equity curve" description="Max drawdown is derived directly from this cumulative P/L series.">
          <EquityCurveChart data={analytics.equityCurve} />
        </ChartCard>
        <div className="panel p-6">
          <h2 className="text-xl font-semibold tracking-tight">Account edge summary</h2>
          <div className="mt-5 space-y-4">
            <div className="rounded-3xl border border-emerald-300/15 bg-emerald-400/10 p-5">
              <p className="label text-emerald-200">Best account</p>
              <p className="text-2xl font-semibold text-emerald-100" data-i18n-skip>{summary.bestAccount}</p>
            </div>
            <div className="rounded-3xl border border-rose-300/15 bg-rose-400/10 p-5">
              <p className="label text-rose-200">Worst account</p>
              <p className="text-2xl font-semibold text-rose-100" data-i18n-skip>{summary.worstAccount}</p>
            </div>
            <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-5">
              <p className="label">Max drawdown</p>
              <p className="text-2xl font-semibold">{formatCurrency(summary.maxDrawdown)}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-2">
        <ChartCard title="Performance by account" description="Account P/L, trade count, and win-rate context.">
          <div data-i18n-skip>
            <PerformanceBarChart data={analytics.performanceByAccount.map((item) => ({ label: item.label, value: item.pnl, trades: item.trades, winRate: item.winRate }))} color="var(--theme-chart-teal)" />
          </div>
        </ChartCard>
        <PerformanceStatsTable title="Performance by Timeframe" rows={analytics.performanceByTimeframe} />
      </section>

      <SetupPerformanceSection rows={analytics.setupStats} />

      <section className="grid gap-6 xl:grid-cols-2">
        <ChartCard title="Performance by timeframe" description="Execution timeframe P/L, trade count, and win-rate context.">
          <PerformanceBarChart data={analytics.performanceByTimeframe.map((item) => ({ label: item.label, value: item.pnl, trades: item.trades, winRate: item.winRate }))} color="var(--theme-chart-purple)" />
        </ChartCard>
        <ChartCard title="Daily performance" description="Day-by-day P/L reveals whether results are smooth or overly concentrated.">
          <PerformanceBarChart data={analytics.dailyPerformance.map((item) => ({ label: item.label, dateKey: item.dateKey, datePeriod: item.datePeriod, value: item.pnl, trades: item.trades }))} color="var(--theme-chart-blue)" />
        </ChartCard>
      </section>

      <section className="panel p-6">
        <h2 className="text-xl font-semibold tracking-tight">Account stats</h2>
        <div className="mt-5 overflow-hidden rounded-3xl border border-white/10">
          <table className="min-w-full divide-y divide-white/10 text-sm">
            <thead className="bg-white/5 text-left text-xs uppercase tracking-[0.22em] text-slate-400">
              <tr>
                <th className="px-4 py-4">Account</th>
                <th className="px-4 py-4">Trades</th>
                <th className="px-4 py-4">Win rate</th>
                <th className="px-4 py-4">Average RR</th>
                <th className="px-4 py-4">P/L</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 bg-slate-950/40">
              {analytics.performanceByAccount.map((account) => (
                <tr key={account.accountId ?? "unassigned"}>
                  <td className="px-4 py-4 font-medium" data-i18n-skip>{account.label}</td>
                  <td className="px-4 py-4">{account.trades}</td>
                  <td className="px-4 py-4">{account.winRate.toFixed(2)}%</td>
                  <td className="px-4 py-4">{account.averageRr.toFixed(2)}R</td>
                  <td className={`px-4 py-4 font-semibold tabular-nums ${account.pnl >= 0 ? "text-profit" : "text-loss"}`}>{formatCurrency(account.pnl)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function PerformanceStatsTable({ title, rows }: { title: string; rows: EdgePerformancePoint[] }) {
  return (
    <section className="panel p-6">
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      <div className="mt-5 overflow-hidden rounded-3xl border border-white/10">
        <table className="min-w-full divide-y divide-white/10 text-sm">
          <thead className="bg-white/5 text-left text-xs uppercase tracking-[0.22em] text-slate-400">
            <tr>
              <th className="px-4 py-4">Name</th>
              <th className="px-4 py-4">Trades</th>
              <th className="px-4 py-4">Win rate</th>
              <th className="px-4 py-4">Avg RR</th>
              <th className="px-4 py-4">Profit factor</th>
              <th className="px-4 py-4">Net P/L</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5 bg-slate-950/40">
            {rows.length ? rows.map((row) => (
              <tr key={row.label}>
                <td className="px-4 py-4 font-medium" data-i18n-skip={!row.isUnspecified ? "" : undefined}>{row.label}</td>
                <td className="px-4 py-4">{row.trades}</td>
                <td className="px-4 py-4">{row.winRate.toFixed(2)}%</td>
                <td className="px-4 py-4">{row.averageRr.toFixed(2)}R</td>
                <td className="px-4 py-4">{row.profitFactor.toFixed(2)}</td>
                <td className={cn("px-4 py-4 font-semibold tabular-nums", row.pnl >= 0 ? "text-profit" : "text-loss")}>{formatCurrency(row.pnl)}</td>
              </tr>
            )) : (
              <tr>
                <td className="px-4 py-6 text-slate-400" colSpan={6}>No trades yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
