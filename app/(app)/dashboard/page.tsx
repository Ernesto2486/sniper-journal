import Link from "next/link";
import { format, parseISO, startOfWeek } from "date-fns";
import { AccountFilter } from "@/components/account-filter";
import { DashboardCollapsibleSection } from "@/components/dashboard-collapsible-section";
import { HorizontalPerformanceBars } from "@/components/horizontal-performance-bars";
import { LocalizedDashboardDate, LocalizedDashboardGreeting } from "@/components/localized-dashboard-date";
import { AdvancedEquityCurveSection, PeriodPerformanceSection } from "@/components/dashboard-advanced-sections";
import { ChartCard } from "@/components/chart-card";
import { DistributionChart } from "@/components/distribution-chart";
import { KpiCard, kpiValue } from "@/components/kpi-card";
import { ShareTodaysPnlButton } from "@/components/share-todays-pnl-button";
import UpgradeButton from "@/components/upgrade-button";
import { applyTradeFilters, buildDashboardAnalytics } from "@/lib/analytics";
import { getDashboardData } from "@/lib/data";
import { addDaysToDateKey, addMonthsToDateKey, DEFAULT_TIME_ZONE, monthStartKey, quarterStartKey, yearStartKey, zonedDateKey, zonedHour } from "@/lib/timezone";
import { cn, formatCurrency, formatPercent } from "@/lib/utils";
import type { EquityPoint, PerformancePoint, TradeRecord, TradingAccount } from "@/lib/types";

type DateRangeKey = "all" | "30d" | "90d" | "mtd" | "qtd" | "ytd" | "12mo" | "custom";

type DashboardSearchParams = {
  account?: string;
  range?: string;
  from?: string;
  to?: string;
};

const dateRangeOptions: { value: DateRangeKey; label: string }[] = [
  { value: "all", label: "All time" },
  { value: "30d", label: "Last 30d" },
  { value: "90d", label: "Last 90d" },
  { value: "mtd", label: "MTD" },
  { value: "qtd", label: "QTD" },
  { value: "ytd", label: "YTD" },
  { value: "12mo", label: "Last 12mo" },
  { value: "custom", label: "Custom" }
];

function greetingFor(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function normalizeRange(value?: string): DateRangeKey {
  return dateRangeOptions.some((option) => option.value === value) ? (value as DateRangeKey) : "all";
}


function resolveDateRange(range: DateRangeKey, from: string | undefined, to: string | undefined, today: string) {
  if (range === "custom") {
    return { from: from || undefined, to: to || undefined };
  }

  if (range === "30d") return { from: addDaysToDateKey(today, -29), to: today };
  if (range === "90d") return { from: addDaysToDateKey(today, -89), to: today };
  if (range === "mtd") return { from: monthStartKey(today), to: today };
  if (range === "qtd") return { from: quarterStartKey(today), to: today };
  if (range === "ytd") return { from: yearStartKey(today), to: today };
  if (range === "12mo") return { from: addMonthsToDateKey(today, -12), to: today };

  return { from: undefined, to: undefined };
}

function dashboardHref(params: DashboardSearchParams, updates: Partial<DashboardSearchParams>) {
  const next = { ...params, ...updates };
  const query = new URLSearchParams();

  if (next.account && next.account !== "all") query.set("account", next.account);
  if (next.range && next.range !== "all") query.set("range", next.range);
  if (next.range === "custom") {
    if (next.from) query.set("from", next.from);
    if (next.to) query.set("to", next.to);
  }

  const search = query.toString();
  return search ? `/dashboard?${search}` : "/dashboard";
}

function DateRangeFilterBar({
  params,
  activeRange,
  fromValue,
  toValue
}: {
  params: DashboardSearchParams;
  activeRange: DateRangeKey;
  fromValue?: string;
  toValue?: string;
}) {
  return (
    <section className="panel p-4">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-400">Date range</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {dateRangeOptions.map((option) => {
              const isActive = option.value === activeRange;
              return (
                <Link
                  key={option.value}
                  href={dashboardHref(params, { range: option.value, from: option.value === "custom" ? params.from : undefined, to: option.value === "custom" ? params.to : undefined })}
                  className={cn(
                    "rounded-full border px-4 py-2 text-sm font-semibold transition",
                    isActive
                      ? "border-emerald-300 bg-emerald-400 text-slate-950"
                      : "border-white/10 bg-white/[0.03] text-slate-300 hover:border-emerald-400/40 hover:bg-emerald-400/10 hover:text-emerald-100"
                  )}
                >
                  {option.label}
                </Link>
              );
            })}
          </div>
        </div>

        <form className="grid gap-3 sm:grid-cols-[minmax(150px,1fr)_minmax(150px,1fr)_auto] xl:min-w-[520px]" action="/dashboard">
          {params.account && params.account !== "all" ? <input type="hidden" name="account" value={params.account} /> : null}
          <input type="hidden" name="range" value="custom" />
          <div>
            <label className="label">From date</label>
            <input className="field" type="date" name="from" defaultValue={fromValue ?? ""} />
          </div>
          <div>
            <label className="label">To date</label>
            <input className="field" type="date" name="to" defaultValue={toValue ?? ""} />
          </div>
          <button className="rounded-full bg-emerald-400 px-5 py-3 text-sm font-semibold text-slate-950 sm:self-end">
            Apply
          </button>
        </form>
      </div>
    </section>
  );
}

function buildEquityDrawdown(equityCurve: EquityPoint[]) {
  let peak = 0;
  let maxDrawdown = 0;
  let currentUnderwater = 0;
  let longestUnderwater = 0;

  const data = equityCurve.map((point) => {
    peak = Math.max(peak, point.cumulativePnl);
    const drawdown = Math.max(0, peak - point.cumulativePnl);
    maxDrawdown = Math.max(maxDrawdown, drawdown);

    if (drawdown > 0) {
      currentUnderwater += 1;
      longestUnderwater = Math.max(longestUnderwater, currentUnderwater);
    } else {
      currentUnderwater = 0;
    }

    return {
      ...point,
      drawdown: -drawdown
    };
  });

  const lastPoint = equityCurve.at(-1);
  const finalPeak = equityCurve.reduce((highest, point) => Math.max(highest, point.cumulativePnl), 0);

  return {
    data,
    metrics: {
      peakPnl: finalPeak,
      maxDrawdown,
      currentDrawdown: lastPoint ? Math.max(0, finalPeak - lastPoint.cumulativePnl) : 0,
      longestUnderwater
    }
  };
}

function groupTradesByPeriod(trades: TradeRecord[]) {
  const configs = {
    daily: {
      key: (trade: TradeRecord) => trade.date,
      datePeriod: "day" as const,
      label: (key: string) => format(parseISO(key), "MMM d")
    },
    weekly: {
      key: (trade: TradeRecord) => format(startOfWeek(parseISO(trade.date), { weekStartsOn: 1 }), "yyyy-MM-dd"),
      datePeriod: "week" as const,
      label: (key: string) => `Week of ${format(parseISO(key), "MMM d")}`
    },
    monthly: {
      key: (trade: TradeRecord) => format(parseISO(trade.date), "yyyy-MM"),
      datePeriod: "month" as const,
      label: (key: string) => format(parseISO(`${key}-01`), "MMM yyyy")
    },
    yearly: {
      key: (trade: TradeRecord) => format(parseISO(trade.date), "yyyy"),
      datePeriod: "year" as const,
      label: (key: string) => key
    }
  };

  return Object.fromEntries(
    Object.entries(configs).map(([period, config]) => {
      const grouped = new Map<string, { value: number; trades: number }>();

      for (const trade of trades) {
        const key = config.key(trade);
        const current = grouped.get(key) ?? { value: 0, trades: 0 };
        current.value += trade.resultUsd;
        current.trades += 1;
        grouped.set(key, current);
      }

      const points = [...grouped.entries()]
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, item]) => ({
          label: config.label(key),
          dateKey: key,
          datePeriod: config.datePeriod,
          value: item.value,
          trades: item.trades
        }));

      return [period, points];
    })
  ) as Record<"daily" | "weekly" | "monthly" | "yearly", PerformancePoint[]>;
}

function buildSymbolPerformance(trades: TradeRecord[]) {
  const grouped = new Map<string, { pnl: number; wins: number; trades: TradeRecord[] }>();

  for (const trade of trades) {
    const current = grouped.get(trade.instrument) ?? { pnl: 0, wins: 0, trades: [] };
    current.pnl += trade.resultUsd;
    current.wins += trade.resultUsd > 0 ? 1 : 0;
    current.trades.push(trade);
    grouped.set(trade.instrument, current);
  }

  return [...grouped.entries()]
    .map(([symbol, item]) => ({
      symbol,
      pnl: item.pnl,
      winRate: item.trades.length ? (item.wins / item.trades.length) * 100 : 0,
      trades: item.trades.length,
      averagePnl: item.trades.length ? item.pnl / item.trades.length : 0
    }))
    .sort((left, right) => right.pnl - left.pnl);
}

function buildAccountBalanceSummary({
  accounts,
  trades,
  selectedAccount
}: {
  accounts: TradingAccount[];
  trades: TradeRecord[];
  selectedAccount: string;
}) {
  const scopedAccounts = selectedAccount === "all"
    ? accounts.filter((account) => account.isActive)
    : accounts.filter((account) => account.id === selectedAccount);
  const accountIds = new Set(scopedAccounts.map((account) => account.id));
  const startingBalance = scopedAccounts.reduce((sum, account) => sum + account.startingBalance, 0);
  const scopedTrades = selectedAccount === "all"
    ? trades.filter((trade) => trade.tradingAccountId ? accountIds.has(trade.tradingAccountId) : false)
    : trades;
  const netPnl = scopedTrades.reduce((sum, trade) => sum + trade.resultUsd, 0);
  const currentBalance = startingBalance + netPnl;
  let runningBalance = startingBalance;
  let peakBalance = startingBalance;
  let balanceDrawdown = 0;

  for (const trade of scopedTrades) {
    runningBalance += trade.resultUsd;
    peakBalance = Math.max(peakBalance, runningBalance);
    balanceDrawdown = Math.max(balanceDrawdown, peakBalance - runningBalance);
  }

  return {
    hasStartingBalance: startingBalance > 0,
    startingBalance,
    currentBalance,
    growthPercent: startingBalance > 0 ? (netPnl / startingBalance) * 100 : null,
    peakBalance,
    balanceDrawdown
  };
}
export default async function DashboardPage({
  searchParams
}: {
  searchParams: Promise<DashboardSearchParams>;
}) {
  const params = await searchParams;
  const selectedAccount = params.account ?? "all";
  const selectedRange = normalizeRange(params.range);
  const now = new Date();
  const today = zonedDateKey(now);
  const resolvedRange = resolveDateRange(selectedRange, params.from, params.to, today);
  const { accounts, trades, subscription, auth } = await getDashboardData();
  const filteredTrades = applyTradeFilters(trades, {
    account: selectedAccount,
    from: resolvedRange.from,
    to: resolvedRange.to
  });
  const accountFilteredTrades = applyTradeFilters(trades, { account: selectedAccount });
  const analytics = buildDashboardAnalytics(filteredTrades);
  const { summary } = analytics;
  const todaysPnl = accountFilteredTrades
    .filter((trade) => trade.date === today)
    .reduce((sum, trade) => sum + trade.resultUsd, 0);
  const name = auth.user?.firstName ?? "";
  const greeting = greetingFor(zonedHour(now));
  const filterParams = {
    account: selectedAccount,
    range: selectedRange,
    from: params.from,
    to: params.to
  };
  const accountHiddenParams = {
    range: selectedRange !== "all" ? selectedRange : undefined,
    from: selectedRange === "custom" ? params.from : undefined,
    to: selectedRange === "custom" ? params.to : undefined
  };
  const customFromValue = selectedRange === "custom" ? params.from : resolvedRange.from;
  const customToValue = selectedRange === "custom" ? params.to : resolvedRange.to;
  const todayTrades = accountFilteredTrades
    .filter((trade) => trade.date === today)
    .sort((left, right) => `${left.time} ${left.instrument}`.localeCompare(`${right.time} ${right.instrument}`));
  const equityDrawdown = buildEquityDrawdown(analytics.equityCurve);
  const periodPerformance = groupTradesByPeriod(filteredTrades);
  const symbolPerformance = buildSymbolPerformance(filteredTrades);
  const balanceSummary = buildAccountBalanceSummary({ accounts, trades: filteredTrades, selectedAccount });
  const bestTimeframe = analytics.performanceByTimeframe.find((item) => item.label === summary.bestTimeframe);
  const worstTimeframe = analytics.performanceByTimeframe.find((item) => item.label === summary.worstTimeframe);
  const bestSetup = analytics.setupStats[0] ?? null;
  const worstSetup = analytics.setupStats.length
    ? [...analytics.setupStats].sort((left, right) => left.pnl - right.pnl)[0]
    : null;
  const mostTradedSetup = analytics.setupStats.length
    ? [...analytics.setupStats].sort((left, right) => right.trades - left.trades || right.pnl - left.pnl)[0]
    : null;

  return (
    <div className="space-y-6">
      {subscription?.is_pro ? (
        <div className="flex justify-end">
          <div className="font-semibold text-green-400">Pro Active</div>
        </div>
      ) : (
        <div className="flex items-center justify-between rounded-xl border border-yellow-500/30 bg-yellow-500/10 p-4">
          <div>
            <p className="font-semibold">Free Plan: Limited to 5 trades</p>
            <p className="text-sm text-gray-400">Upgrade to unlock unlimited trades and full analytics</p>
          </div>
          <UpgradeButton />
        </div>
      )}

      <section className="panel p-6">
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-emerald-300">
              <LocalizedDashboardDate date={now.toISOString()} timeZone={DEFAULT_TIME_ZONE} />
            </p>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight md:text-5xl"><LocalizedDashboardGreeting greeting={greeting} name={name} /></h1>
            <p className="mt-3 text-slate-400">Stay consistent and trust your process.</p>
            <div className="mt-6 max-w-xl">
              <AccountFilter accounts={accounts} selectedAccount={selectedAccount} hidden={accountHiddenParams} compact />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
            <div className="rounded-3xl border border-white/10 bg-slate-950/50 p-5">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-400">Today&apos;s P&amp;L</p>
              <p className={cn("mt-3 text-3xl font-semibold tabular-nums", todaysPnl > 0 ? "text-profit" : todaysPnl < 0 ? "text-loss" : "text-slate-200")}>{formatCurrency(todaysPnl)}</p>
              <p className="mt-2 text-sm text-slate-500">Based on today and the selected account filter.</p>
            </div>
            <ShareTodaysPnlButton todaysPnl={todaysPnl} />
          </div>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <div className="min-w-0 rounded-3xl border border-white/10 bg-slate-950/50 p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-400">Best account</p>
            <p className="mt-3 truncate text-2xl font-semibold" title={summary.bestAccount} data-i18n-skip>{summary.bestAccount}</p>
          </div>
          <div className="rounded-3xl border border-white/10 bg-slate-950/50 p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-400">Average RR</p>
            <p className="mt-3 text-2xl font-semibold tabular-nums">{summary.averageRr.toFixed(2)}R</p>
          </div>
          <div className="rounded-3xl border border-white/10 bg-slate-950/50 p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-400">Plan follow rate</p>
            <p className="mt-3 text-2xl font-semibold tabular-nums">{summary.planFollowRate.toFixed(1)}%</p>
          </div>
          <div className="rounded-3xl border border-white/10 bg-slate-950/50 p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-400">Trades logged</p>
            <p className="mt-3 text-2xl font-semibold tabular-nums">{filteredTrades.length}</p>
          </div>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded-3xl border border-emerald-300/15 bg-emerald-400/10 p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-emerald-200">Best timeframe</p>
            <p className="mt-3 text-2xl font-semibold text-emerald-100" data-i18n-skip={bestTimeframe && !bestTimeframe.isUnspecified ? "" : undefined}>{summary.bestTimeframe}</p>
          </div>
          <div className="rounded-3xl border border-rose-300/15 bg-rose-400/10 p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-rose-200">Worst timeframe</p>
            <p className="mt-3 text-2xl font-semibold text-rose-100" data-i18n-skip={worstTimeframe && !worstTimeframe.isUnspecified ? "" : undefined}>{summary.worstTimeframe}</p>
          </div>
        </div>
        <div className="mt-4 rounded-3xl border border-white/10 bg-slate-950/50 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-400">Account Balance</p>
              <p className="mt-2 text-sm text-slate-500">Starting balance plus realized P/L for the selected account and date range.</p>
            </div>
            {!balanceSummary.hasStartingBalance ? (
              <span className="rounded-full border border-amber-300/30 bg-amber-300/10 px-3 py-1 text-xs font-semibold text-amber-100">
                Starting balance required
              </span>
            ) : null}
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <BalanceMetric label="Starting Balance" value={balanceSummary.hasStartingBalance ? formatCurrency(balanceSummary.startingBalance) : "Required"} />
            <BalanceMetric label="Current Balance" value={balanceSummary.hasStartingBalance ? formatCurrency(balanceSummary.currentBalance) : "Required"} tone={balanceSummary.currentBalance >= balanceSummary.startingBalance ? "profit" : "loss"} />
            <BalanceMetric label="Account Growth" value={balanceSummary.growthPercent === null ? "N/A" : `${balanceSummary.growthPercent.toFixed(2)}%`} tone={balanceSummary.growthPercent === null ? "neutral" : balanceSummary.growthPercent >= 0 ? "profit" : "loss"} />
            <BalanceMetric label="Peak Balance" value={balanceSummary.hasStartingBalance ? formatCurrency(balanceSummary.peakBalance) : "Required"} />
            <BalanceMetric label="Balance Drawdown" value={balanceSummary.hasStartingBalance ? formatCurrency(balanceSummary.balanceDrawdown) : "Required"} tone={balanceSummary.balanceDrawdown > 0 ? "loss" : "neutral"} />
          </div>
        </div>
      </section>

      <DateRangeFilterBar params={filterParams} activeRange={selectedRange} fromValue={customFromValue} toValue={customToValue} />

      {subscription?.is_pro ? (
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <KpiCard label="Total Trades" value={kpiValue("integer", summary.totalTrades)} />
          <KpiCard label="Win Rate" value={kpiValue("percent", summary.winRate)} tone={summary.winRate >= 50 ? "profit" : "loss"} />
          <KpiCard label="Net P/L" value={kpiValue("currency", summary.netPnl)} tone={summary.netPnl >= 0 ? "profit" : "loss"} />
          <KpiCard label="Average RR" value={`${summary.averageRr.toFixed(2)}R`} tone={summary.averageRr >= 2 ? "profit" : "neutral"} />
          <KpiCard label="Average Winner" value={kpiValue("currency", summary.averageWinner)} tone="profit" />
          <KpiCard label="Average Loser" value={kpiValue("currency", summary.averageLoser)} tone="loss" />
          <KpiCard label="Profit Factor" value={kpiValue("number", summary.profitFactor)} tone={summary.profitFactor >= 1.5 ? "profit" : "neutral"} />
          <KpiCard label="Max Drawdown" value={kpiValue("currency", summary.maxDrawdown)} tone="loss" />
        </section>
      ) : (
        <div className="relative">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4 blur-sm pointer-events-none">
            <KpiCard label="Total Trades" value={kpiValue("integer", summary.totalTrades)} />
            <KpiCard label="Win Rate" value={kpiValue("percent", summary.winRate)} tone={summary.winRate >= 50 ? "profit" : "loss"} />
            <KpiCard label="Net P/L" value={kpiValue("currency", summary.netPnl)} tone={summary.netPnl >= 0 ? "profit" : "loss"} />
            <KpiCard label="Average RR" value={`${summary.averageRr.toFixed(2)}R`} />
          </div>
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="rounded-2xl border border-yellow-500/30 bg-slate-950/80 p-6 text-center shadow-xl">
              <p className="text-lg font-semibold text-white">Upgrade to Pro to unlock full analytics</p>
              <p className="mt-2 text-sm text-slate-300">See advanced account performance metrics and unlock the full journal experience.</p>
              <div className="mt-4"><UpgradeButton /></div>
            </div>
          </div>
        </div>
      )}

      <section className="grid gap-6 xl:grid-cols-[1.25fr_0.75fr]">
        <AdvancedEquityCurveSection data={equityDrawdown.data} metrics={equityDrawdown.metrics} />
        <ChartCard title="Win vs loss distribution" description="Trade count broken into winners and losers with gross amount context.">
          <DistributionChart data={analytics.winLossDistribution} />
        </ChartCard>
      </section>

      <PeriodPerformanceSection data={periodPerformance} />

      <DashboardCollapsibleSection
        title="Today's Trades"
        description="Trades logged today for the selected account filter."
        badge={<span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-semibold text-slate-300">{todayTrades.length} trades</span>}
      >
        {todayTrades.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="text-xs uppercase tracking-[0.2em] text-slate-500">
                <tr className="border-b border-white/10">
                  <th className="py-3 pr-4 font-semibold">Instrument</th>
                  <th className="py-3 pr-4 font-semibold">Direction</th>
                  <th className="py-3 pr-4 font-semibold">P/L</th>
                  <th className="py-3 pr-4 font-semibold">Setup</th>
                  <th className="py-3 pr-4 font-semibold">Account</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {todayTrades.map((trade) => (
                  <tr key={trade.id} className="text-slate-200">
                    <td className="py-4 pr-4 font-semibold" data-i18n-skip>{trade.instrument}</td>
                    <td className="py-4 pr-4 text-slate-300" data-i18n-skip>{trade.optionType ? `${trade.direction} ${trade.optionType}` : trade.direction}</td>
                    <td className={cn("py-4 pr-4 font-semibold tabular-nums", trade.resultUsd > 0 ? "text-profit" : trade.resultUsd < 0 ? "text-loss" : "text-slate-300")}>{formatCurrency(trade.resultUsd)}</td>
                    <td className="py-4 pr-4 text-slate-300" data-i18n-skip>{trade.setup}</td>
                    <td className="py-4 pr-4 text-slate-300" data-i18n-skip>{trade.tradingAccountName || "Unassigned"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="rounded-2xl border border-white/10 bg-slate-950/50 p-6 text-sm text-slate-400">No trades today</div>
        )}
      </DashboardCollapsibleSection>

      <DashboardCollapsibleSection
        title="Symbol Performance"
        description="Instrument-level results for the selected account and date range."
      >
        <HorizontalPerformanceBars
          items={symbolPerformance.map((symbol) => ({
            label: symbol.symbol,
            value: symbol.pnl,
            details: `${symbol.trades} trades | ${formatPercent(symbol.winRate)} win rate | Avg P/L ${formatCurrency(symbol.averagePnl)}`
          }))}
          emptyMessage="No symbol performance yet."
        />
      </DashboardCollapsibleSection>

      <section className="grid gap-6">
        <DashboardCollapsibleSection
          title="Performance by Setup"
          description="See which setups are actually paying you, not just the ones you like taking."
        >
          <div className="mb-5 grid gap-3 sm:grid-cols-3">
            <CompactSetupSummary label="Best setup" setup={bestSetup} tone="profit" />
            <CompactSetupSummary label="Worst setup" setup={worstSetup} tone="loss" />
            <CompactSetupSummary label="Most traded setup" setup={mostTradedSetup} />
          </div>
          <HorizontalPerformanceBars
            items={analytics.performanceBySetup.map((setup) => ({
              label: setup.label,
              value: setup.value,
              details: `${setup.trades} trades | ${formatPercent(setup.winRate ?? 0)} win rate`
            }))}
            emptyMessage="No setup performance yet."
          />
          <div className="mt-5 overflow-x-auto rounded-2xl border border-white/10">
            <table className="min-w-full divide-y divide-white/10 text-sm">
              <thead className="bg-white/5 text-left text-xs uppercase tracking-[0.16em] text-slate-400">
                <tr>
                  <th className="whitespace-nowrap px-3 py-3">Setup</th>
                  <th className="whitespace-nowrap px-3 py-3">Trades</th>
                  <th className="whitespace-nowrap px-3 py-3">Win Rate</th>
                  <th className="whitespace-nowrap px-3 py-3">Net P/L</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 bg-slate-950/40">
                {analytics.setupStats.length ? analytics.setupStats.slice(0, 6).map((setup) => (
                  <tr key={setup.label}>
                    <td className="whitespace-nowrap px-3 py-3 font-medium" data-i18n-skip={!setup.isUnspecified ? "" : undefined}>{setup.label}</td>
                    <td className="px-3 py-3">{setup.trades}</td>
                    <td className="px-3 py-3">{formatPercent(setup.winRate)}</td>
                    <td className={cn("px-3 py-3 font-semibold tabular-nums", setup.pnl >= 0 ? "text-profit" : "text-loss")}>{formatCurrency(setup.pnl)}</td>
                  </tr>
                )) : (
                  <tr><td className="px-3 py-5 text-slate-400" colSpan={4}>No setup performance yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </DashboardCollapsibleSection>
        <DashboardCollapsibleSection
          title="Performance by Account"
          description="Compare account P/L and trade frequency for the selected date range."
        >
          <HorizontalPerformanceBars
            items={analytics.performanceByAccount.map((account) => ({
              label: account.label,
              value: account.pnl,
              details: `${account.trades} trades | ${formatPercent(account.winRate)} win rate | Avg RR ${account.averageRr.toFixed(2)}R`
            }))}
            emptyMessage="No account performance yet."
          />
        </DashboardCollapsibleSection>
      </section>
      <div className="flex justify-end">
        <Link href={`/trades/new${selectedAccount !== "all" ? `?account=${selectedAccount}` : ""}`} className="rounded-full bg-emerald-400 px-6 py-3 text-sm font-semibold text-slate-950">
          Log new trade
        </Link>
      </div>
    </div>
  );
}

function CompactSetupSummary({
  label,
  setup,
  tone = "neutral"
}: {
  label: string;
  setup: ReturnType<typeof buildDashboardAnalytics>["setupStats"][number] | null;
  tone?: "profit" | "loss" | "neutral";
}) {
  const setupLabel = setup?.label ?? "No data";
  return (
    <div className="rounded-2xl border border-white/10 bg-slate-950/50 p-3">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">{label}</p>
      <p className="mt-2 truncate font-semibold text-slate-100" data-i18n-skip={setup && !setup.isUnspecified ? "" : undefined}>{setupLabel}</p>
      <div className="mt-2 flex items-center justify-between gap-2 text-xs">
        <span className="text-slate-500">{setup?.trades ?? 0} trades</span>
        <span className={cn("font-semibold tabular-nums", tone === "profit" && "text-profit", tone === "loss" && "text-loss")}>
          {formatCurrency(setup?.pnl ?? 0)}
        </span>
      </div>
    </div>
  );
}

function BalanceMetric({
  label,
  value,
  tone = "neutral"
}: {
  label: string;
  value: string;
  tone?: "profit" | "loss" | "neutral";
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">{label}</p>
      <p className={cn("mt-2 text-lg font-semibold tabular-nums", tone === "profit" && "text-profit", tone === "loss" && "text-loss")}>
        {value}
      </p>
    </div>
  );
}
