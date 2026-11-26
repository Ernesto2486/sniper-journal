import {
  eachDayOfInterval,
  endOfWeek,
  format,
  getDay,
  parseISO,
  startOfWeek
} from "date-fns";
import type {
  AccountPerformancePoint,
  CalendarDayPoint,
  DashboardAnalytics,
  DashboardSummary,
  EdgePerformancePoint,
  PerformancePoint,
  PeriodPerformancePoint,
  TradeFilters,
  TradeRecord
} from "@/lib/types";

const weekdayLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function tradeDateTime(trade: TradeRecord) {
  return new Date(`${trade.date}T${trade.time || "00:00"}:00`);
}

export function sortTrades(trades: TradeRecord[]) {
  return [...trades].sort((left, right) => tradeDateTime(left).getTime() - tradeDateTime(right).getTime());
}

export function applyTradeFilters(trades: TradeRecord[], filters: TradeFilters) {
  return trades.filter((trade) => {
    if (filters.from && trade.date < filters.from) return false;
    if (filters.to && trade.date > filters.to) return false;
    if (filters.market && filters.market !== "all" && trade.market !== filters.market) return false;
    if (filters.setup && filters.setup !== "all" && trade.setup !== filters.setup) return false;
    if (filters.account && filters.account !== "all" && trade.tradingAccountId !== filters.account) return false;
    if (filters.timeframe && filters.timeframe !== "all" && trade.executionTimeframe !== filters.timeframe) return false;
    if (filters.direction && filters.direction !== "all" && trade.direction !== filters.direction) return false;
    if (filters.result === "win" && trade.resultUsd <= 0) return false;
    if (filters.result === "loss" && trade.resultUsd >= 0) return false;
    if (filters.search) {
      const search = filters.search.toLowerCase();
      const searchable = [
        trade.instrument,
        trade.setup,
        trade.market,
        trade.direction,
        trade.tradingAccountName,
        trade.notes
      ].join(" ").toLowerCase();
      if (!searchable.includes(search)) return false;
    }
    return true;
  });
}

function average(values: number[]) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function tradeRr(trade: TradeRecord) {
  const riskPerUnit = Math.abs(trade.entryPrice - trade.stopLoss);
  const rewardPerUnit = Math.abs(trade.takeProfit - trade.entryPrice);

  if (!riskPerUnit || !Number.isFinite(riskPerUnit)) {
    return 0;
  }

  return rewardPerUnit / riskPerUnit;
}

function groupedCalendarPoints(trades: TradeRecord[]): CalendarDayPoint[] {
  const map = new Map<string, CalendarDayPoint>();

  for (const trade of trades) {
    const current = map.get(trade.date) ?? { date: trade.date, pnl: 0, trades: 0 };
    current.pnl += trade.resultUsd;
    current.trades += 1;
    map.set(trade.date, current);
  }

  return [...map.values()].sort((left, right) => left.date.localeCompare(right.date));
}

function buildAccountPerformance(trades: TradeRecord[]): AccountPerformancePoint[] {
  const grouped = new Map<string, { accountId: string | null; label: string; pnl: number; wins: number; trades: TradeRecord[] }>();

  for (const trade of trades) {
    const key = trade.tradingAccountId ?? "unassigned";
    const current = grouped.get(key) ?? {
      accountId: trade.tradingAccountId,
      label: trade.tradingAccountName || "Unassigned",
      pnl: 0,
      wins: 0,
      trades: []
    };
    current.pnl += trade.resultUsd;
    current.wins += trade.resultUsd > 0 ? 1 : 0;
    current.trades.push(trade);
    grouped.set(key, current);
  }

  return [...grouped.values()]
    .map((item) => ({
      accountId: item.accountId,
      label: item.label,
      pnl: item.pnl,
      trades: item.trades.length,
      winRate: item.trades.length ? (item.wins / item.trades.length) * 100 : 0,
      averageRr: average(item.trades.map((trade) => tradeRr(trade)))
    }))
    .sort((left, right) => right.pnl - left.pnl);
}

function buildSummary(
  trades: TradeRecord[],
  accountPerformance: AccountPerformancePoint[],
  timeframePerformance: EdgePerformancePoint[]
): DashboardSummary {
  const wins = trades.filter((trade) => trade.resultUsd > 0);
  const losses = trades.filter((trade) => trade.resultUsd < 0);
  const grossProfit = wins.reduce((sum, trade) => sum + trade.resultUsd, 0);
  const grossLoss = Math.abs(losses.reduce((sum, trade) => sum + trade.resultUsd, 0));
  const winRate = trades.length ? (wins.length / trades.length) * 100 : 0;
  const avgWin = average(wins.map((trade) => trade.resultUsd));
  const avgLoss = Math.abs(average(losses.map((trade) => trade.resultUsd)));
  const lossRate = 1 - winRate / 100;
  const expectancy = (winRate / 100) * avgWin - lossRate * avgLoss;

  let cumulative = 0;
  let peak = 0;
  let maxDrawdown = 0;

  for (const trade of trades) {
    cumulative += trade.resultUsd;
    peak = Math.max(peak, cumulative);
    maxDrawdown = Math.max(maxDrawdown, peak - cumulative);
  }

  const setupPerformance = new Map<string, { total: number; trades: number }>();
  for (const trade of trades) {
    const current = setupPerformance.get(trade.setup) ?? { total: 0, trades: 0 };
    current.total += trade.resultUsd;
    current.trades += 1;
    setupPerformance.set(trade.setup, current);
  }

  const rankedSetups = [...setupPerformance.entries()].sort((left, right) => right[1].total - left[1].total);
  const rankedAccounts = [...accountPerformance].sort((left, right) => right.pnl - left.pnl);
  const rankedTimeframes = [...timeframePerformance].sort((left, right) => right.pnl - left.pnl);

  return {
    totalTrades: trades.length,
    winRate,
    netPnl: trades.reduce((sum, trade) => sum + trade.resultUsd, 0),
    averageWinner: avgWin,
    averageLoser: avgLoss,
    profitFactor: grossLoss === 0 ? (grossProfit > 0 ? grossProfit : 0) : grossProfit / grossLoss,
    expectancy,
    maxDrawdown,
    averageRr: average(trades.map((trade) => tradeRr(trade))),
    bestSetup: rankedSetups[0]?.[0] ?? "No data",
    worstSetup: rankedSetups.at(-1)?.[0] ?? "No data",
    bestAccount: rankedAccounts[0]?.label ?? "No data",
    worstAccount: rankedAccounts.at(-1)?.label ?? "No data",
    bestTimeframe: rankedTimeframes[0]?.label ?? "No data",
    worstTimeframe: rankedTimeframes.at(-1)?.label ?? "No data",
    avgDiscipline: average(trades.map((trade) => trade.disciplineScore)),
    planFollowRate: trades.length ? (trades.filter((trade) => trade.followedPlan).length / trades.length) * 100 : 0,
    stopRespectRate: trades.length ? (trades.filter((trade) => trade.respectStopLoss).length / trades.length) * 100 : 0
  };
}

function buildPerformanceBySetup(trades: TradeRecord[]): PerformancePoint[] {
  const grouped = new Map<string, { pnl: number; wins: number; trades: number }>();

  for (const trade of trades) {
    const current = grouped.get(trade.setup) ?? { pnl: 0, wins: 0, trades: 0 };
    current.pnl += trade.resultUsd;
    current.trades += 1;
    current.wins += trade.resultUsd > 0 ? 1 : 0;
    grouped.set(trade.setup, current);
  }

  return [...grouped.entries()]
    .map(([label, data]) => ({
      label,
      value: data.pnl,
      trades: data.trades,
      winRate: data.trades ? (data.wins / data.trades) * 100 : 0
    }))
    .sort((left, right) => right.value - left.value);
}

function buildEdgePerformance(
  trades: TradeRecord[],
  labelForTrade: (trade: TradeRecord) => string
): EdgePerformancePoint[] {
  const grouped = new Map<string, { trades: TradeRecord[]; hasSpecifiedLabel: boolean }>();

  for (const trade of trades) {
    const rawLabel = labelForTrade(trade).trim();
    const label = rawLabel || "Unspecified";
    const current = grouped.get(label) ?? { trades: [], hasSpecifiedLabel: false };
    current.trades.push(trade);
    current.hasSpecifiedLabel ||= Boolean(rawLabel);
    grouped.set(label, current);
  }

  return [...grouped.entries()]
    .map(([label, group]) => {
      const groupTrades = group.trades;
      const wins = groupTrades.filter((trade) => trade.resultUsd > 0);
      const losses = groupTrades.filter((trade) => trade.resultUsd < 0);
      const grossProfit = wins.reduce((sum, trade) => sum + trade.resultUsd, 0);
      const grossLoss = Math.abs(losses.reduce((sum, trade) => sum + trade.resultUsd, 0));

      return {
        label,
        isUnspecified: !group.hasSpecifiedLabel,
        pnl: groupTrades.reduce((sum, trade) => sum + trade.resultUsd, 0),
        trades: groupTrades.length,
        winRate: groupTrades.length ? (wins.length / groupTrades.length) * 100 : 0,
        averageRr: average(groupTrades.map((trade) => tradeRr(trade))),
        profitFactor: grossLoss === 0 ? (grossProfit > 0 ? grossProfit : 0) : grossProfit / grossLoss,
        averageWinner: average(wins.map((trade) => trade.resultUsd)),
        averageLoser: average(losses.map((trade) => trade.resultUsd))
      };
    })
    .sort((left, right) => right.pnl - left.pnl);
}

function buildPerformanceByDayOfWeek(trades: TradeRecord[]): PerformancePoint[] {
  const base = weekdayLabels.map((label) => ({ label, value: 0, trades: 0, wins: 0 }));

  for (const trade of trades) {
    const index = getDay(parseISO(trade.date));
    base[index].value += trade.resultUsd;
    base[index].trades += 1;
    base[index].wins += trade.resultUsd > 0 ? 1 : 0;
  }

  return base.map((item) => ({
    label: item.label,
    value: item.value,
    trades: item.trades,
    winRate: item.trades ? (item.wins / item.trades) * 100 : 0
  }));
}

function buildDailyPerformance(trades: TradeRecord[]): PeriodPerformancePoint[] {
  return groupedCalendarPoints(trades).map((point) => ({
    label: format(parseISO(point.date), "MMM d"),
    dateKey: point.date,
    datePeriod: "day",
    pnl: point.pnl,
    trades: point.trades
  }));
}

function buildWeeklyPerformance(trades: TradeRecord[]): PeriodPerformancePoint[] {
  const grouped = new Map<string, PeriodPerformancePoint>();

  for (const trade of trades) {
    const weekStart = startOfWeek(parseISO(trade.date), { weekStartsOn: 1 });
    const weekEnd = endOfWeek(parseISO(trade.date), { weekStartsOn: 1 });
    const label = `${format(weekStart, "MMM d")} - ${format(weekEnd, "MMM d")}`;
    const current = grouped.get(label) ?? { label, pnl: 0, trades: 0 };
    current.pnl += trade.resultUsd;
    current.trades += 1;
    grouped.set(label, current);
  }

  return [...grouped.values()];
}

export function buildDashboardAnalytics(trades: TradeRecord[]): DashboardAnalytics {
  const orderedTrades = sortTrades(trades);
  const accountPerformance = buildAccountPerformance(orderedTrades);
  const timeframePerformance = buildEdgePerformance(orderedTrades, (trade) => trade.executionTimeframe);
  const setupStats = buildEdgePerformance(orderedTrades, (trade) => trade.setup);
  let running = 0;

  const equityCurve = orderedTrades.map((trade) => {
    running += trade.resultUsd;
    return {
      label: `${format(parseISO(trade.date), "MMM d")} ${trade.instrument}`,
      dateKey: trade.date,
      instrument: trade.instrument,
      cumulativePnl: running,
      tradePnl: trade.resultUsd
    };
  });

  const wins = orderedTrades.filter((trade) => trade.resultUsd > 0);
  const losses = orderedTrades.filter((trade) => trade.resultUsd < 0);

  return {
    summary: buildSummary(orderedTrades, accountPerformance, timeframePerformance),
    equityCurve,
    winLossDistribution: [
      { name: "Wins", value: wins.length, amount: wins.reduce((sum, trade) => sum + trade.resultUsd, 0) },
      { name: "Losses", value: losses.length, amount: Math.abs(losses.reduce((sum, trade) => sum + trade.resultUsd, 0)) }
    ],
    performanceBySetup: buildPerformanceBySetup(orderedTrades),
    setupStats,
    performanceByTimeframe: timeframePerformance,
    performanceByDayOfWeek: buildPerformanceByDayOfWeek(orderedTrades),
    performanceByAccount: accountPerformance,
    dailyPerformance: buildDailyPerformance(orderedTrades),
    weeklyPerformance: buildWeeklyPerformance(orderedTrades),
    calendarPerformance: groupedCalendarPoints(orderedTrades)
  };
}

export function buildMonthCalendar(month: Date, dayPoints: CalendarDayPoint[]) {
  const start = startOfWeek(new Date(month.getFullYear(), month.getMonth(), 1), { weekStartsOn: 1 });
  const end = endOfWeek(new Date(month.getFullYear(), month.getMonth() + 1, 0), { weekStartsOn: 1 });
  const pointMap = new Map(dayPoints.map((point) => [point.date, point]));

  return eachDayOfInterval({ start, end }).map((day) => {
    const key = format(day, "yyyy-MM-dd");
    return {
      date: key,
      dayNumber: format(day, "d"),
      isCurrentMonth: day.getMonth() === month.getMonth(),
      point: pointMap.get(key) ?? { date: key, pnl: 0, trades: 0 }
    };
  });
}
