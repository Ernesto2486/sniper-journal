export const MARKETS = ["Forex", "Futures", "Stocks", "Options", "Crypto"] as const;
export const DIRECTIONS = ["Long", "Short"] as const;
export const OPTION_TYPES = ["Call", "Put"] as const;
export const EXECUTION_TIMEFRAMES = ["1m", "2m", "3m", "5m", "15m", "30m", "1H", "4H", "Daily", "Swing"] as const;

export type Market = (typeof MARKETS)[number];
export type Direction = (typeof DIRECTIONS)[number];
export type OptionType = (typeof OPTION_TYPES)[number];
export type ExecutionTimeframe = (typeof EXECUTION_TIMEFRAMES)[number];

export interface SetupRecord {
  id: string;
  userId: string;
  setupName: string;
  category: string;
  preferredTimeframe: string;
  description: string;
  entryRules: string;
  riskRules: string;
  confirmationRules: string;
  avoidConditions: string;
  screenshotUrl: string;
  notes: string;
  isFavorite: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TradingAccount {
  id: string;
  userId: string;
  accountName: string;
  broker: string;
  accountType: string;
  startingBalance: number;
  currentBalance: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TradeRecord {
  id: string;
  userId: string;
  tradingAccountId: string | null;
  tradingAccountName: string;
  date: string;
  time: string;
  market: Market;
  instrument: string;
  setup: string;
  direction: Direction;
  optionType: OptionType | null;
  executionTimeframe: string;
  entryPrice: number;
  exitPrice: number;
  stopLoss: number;
  takeProfit: number;
  size: number;
  fees: number;
  resultUsd: number;
  resultPercent: number;
  notes: string;
  followedPlan: boolean;
  revengeTrade: boolean;
  fomo: boolean;
  overtrading: boolean;
  respectStopLoss: boolean;
  preEmotion: string;
  duringEmotion: string;
  postEmotion: string;
  entryReason: string;
  exitReason: string;
  targetReason: string;
  marketContext: string;
  mistake: string;
  lesson: string;
  disciplineScore: number;
  setupTags: string[];
  screenshotUrl: string | null;
  createdAt: string;
}

export type JournalChecklistKey =
  | "biasClear"
  | "inZone"
  | "liquiditySweep"
  | "weakPullback"
  | "volumeConfirms"
  | "aPlusSetup"
  | "rrMinimum";

export type DailyPreparationChecklist = {
  directionalBias: boolean;
  keyLevelsIdentified: boolean;
  setupKnown: boolean;
  riskAndLimitsDefined: boolean;
  emotionallyReady: boolean;
};

export type DailyEndOfDayReflection = {
  whatWentWell: string;
  whatCouldImprove: string;
  lessonForTomorrow: string;
};

export type DailyJournalAttachment = {
  id: string;
  type: "tradingview" | "image";
  label: string;
  url: string;
};

export type DailyTradePlanFlow = "Bullish" | "Bearish" | "Range" | "Transition";
export type DailyTradePlanEmaCloud = "Above" | "Below" | "Inside";

export type DailyTradePlanChecklist = {
  contextPermits: boolean;
  levelTested: boolean;
  levelReclaimed: boolean;
  lowVolumeRetest: boolean;
  confirmationCandle: boolean;
  emaCloudAligned: boolean;
  entryTrigger: boolean;
  twoRAvailable: boolean;
};

export type DailyJournalWatchlistRow = {
  id: string;
  symbol: string;
  bias: WeeklyPlanBias;
  keyLevels: string;
  mainSetup: string;
  chartLink: string;
  fourHourFlow: DailyTradePlanFlow;
  oneHourStructure: DailyTradePlanFlow;
  priceVsEmaCloud: DailyTradePlanEmaCloud;
  pdh: string;
  pdl: string;
  dailyOpen: string;
  premarketHigh: string;
  premarketLow: string;
  relevantSupport: string;
  relevantResistance: string;
  contextNotes: string;
  callSupportReclaimLevel: string;
  callEntryTrigger: string;
  callFirstResistanceTarget: string;
  callTechnicalInvalidation: string;
  callPlanNotes: string;
  callEntryPrice: string;
  callStopPrice: string;
  callFirstTargetPrice: string;
  callChecklist: DailyTradePlanChecklist;
  putResistanceRejectionLevel: string;
  putEntryTrigger: string;
  putFirstSupportTarget: string;
  putTechnicalInvalidation: string;
  putPlanNotes: string;
  putEntryPrice: string;
  putStopPrice: string;
  putFirstTargetPrice: string;
  putChecklist: DailyTradePlanChecklist;
  maximumRisk: string;
  maximumTrades: string;
  stopAfterConsecutiveLosses: string;
  minimumRr: string;
  riskPlan: string;
  triggerEntryPlan: string;
  invalidationLevel: string;
  notes: string;
  additionalNotes: string;
};

export interface DailyJournalRecord {
  id: string;
  userId: string;
  accountId: string | null;
  journalDate: string;
  mood: string;
  sleepHours: string;
  marketConditions: "Trending" | "Range" | "Volatile" | "News Day";
  notes: string;
  checklist: Record<JournalChecklistKey, boolean>;
  checklistScore: number;
  tradeStatus: "NO TRADE" | "A+ TRADE READY";
  preparationChecklist: DailyPreparationChecklist;
  endOfDayReflection: DailyEndOfDayReflection;
  dailyDisciplineScore: number | null;
  attachments: DailyJournalAttachment[];
  dailyWatchlist: DailyJournalWatchlistRow[];
  todaysFocus: string[];
  playbooks: string[];
}


export interface WeeklyReviewRecord {
  id: string;
  userId: string;
  accountId: string | null;
  weekStartDate: string;
  bestTrade: string;
  worstTrade: string;
  bestSetup: string;
  worstMistake: string;
  emotionalState: string;
  disciplineGrade: string;
  executionGrade: string;
  whatWorked: string;
  whatFailed: string;
  needsImprovement: string;
  followedPlan: string;
  forcedTrades: string;
  improveNextWeek: string;
}


export type WeeklyPlanBias = "Bullish" | "Bearish" | "Range" | "Neutral";

export type WeeklyPlanWatchlistRow = {
  id: string;
  symbol: string;
  bias: WeeklyPlanBias;
  keyLevels: string;
  mainSetup: string;
  riskPlan: string;
  notes: string;
  chartLink: string;
  screenshotLink: string;
  tradeIdea: string;
  invalidationLevel: string;
  triggerEntryPlan: string;
  callEntryConditions: string;
  putEntryConditions: string;
};

export interface WeeklyPlanRecord {
  id: string;
  userId: string;
  accountId: string | null;
  weekStartDate: string;
  mainGoal: string;
  maxWeeklyRisk: string;
  dailyMaxLoss: string;
  psychologyFocus: string;
  tradingRulesAndSetups: string;
  marketOutlook: string;
  rulesForWeek: string;
  allowedSetups: string;
  setupsToAvoid: string;
  stopTradingConditions: string;
  highImpactEvents: string;
  earningsToWatch: string;
  marketThemes: string;
  bullishCatalysts: string;
  bearishCatalysts: string;
  weeklyBias: WeeklyPlanBias;
  weeklyNotes: string;
  watchlist: WeeklyPlanWatchlistRow[];
}

export interface DashboardSummary {
  totalTrades: number;
  winRate: number;
  netPnl: number;
  averageWinner: number;
  averageLoser: number;
  profitFactor: number;
  expectancy: number;
  maxDrawdown: number;
  averageRr: number;
  bestSetup: string;
  worstSetup: string;
  bestAccount: string;
  worstAccount: string;
  bestTimeframe: string;
  worstTimeframe: string;
  avgDiscipline: number;
  planFollowRate: number;
  stopRespectRate: number;
}

export interface EquityPoint {
  label: string;
  dateKey: string;
  instrument: string;
  cumulativePnl: number;
  tradePnl: number;
}

export interface DistributionPoint {
  name: string;
  value: number;
  amount: number;
}

export interface PerformancePoint {
  label: string;
  dateKey?: string;
  datePeriod?: "day" | "week" | "month" | "year";
  value: number;
  trades: number;
  winRate?: number;
}

export interface AccountPerformancePoint {
  accountId: string | null;
  label: string;
  pnl: number;
  trades: number;
  winRate: number;
  averageRr: number;
}

export interface EdgePerformancePoint {
  label: string;
  isUnspecified: boolean;
  pnl: number;
  trades: number;
  winRate: number;
  averageRr: number;
  profitFactor: number;
  averageWinner: number;
  averageLoser: number;
}

export interface PeriodPerformancePoint {
  label: string;
  dateKey?: string;
  datePeriod?: "day" | "week" | "month" | "year";
  pnl: number;
  trades: number;
}

export interface CalendarDayPoint {
  date: string;
  pnl: number;
  trades: number;
}

export interface TradeFilters {
  from?: string;
  to?: string;
  market?: string;
  setup?: string;
  account?: string;
  timeframe?: string;
  direction?: string;
  search?: string;
  result?: "win" | "loss" | "all";
}

export interface DashboardAnalytics {
  summary: DashboardSummary;
  equityCurve: EquityPoint[];
  winLossDistribution: DistributionPoint[];
  performanceBySetup: PerformancePoint[];
  setupStats: EdgePerformancePoint[];
  performanceByTimeframe: EdgePerformancePoint[];
  performanceByDayOfWeek: PerformancePoint[];
  performanceByAccount: AccountPerformancePoint[];
  dailyPerformance: PeriodPerformancePoint[];
  weeklyPerformance: PeriodPerformancePoint[];
  calendarPerformance: CalendarDayPoint[];
}

export interface AuthViewState {
  user: {
    id: string;
    email: string;
    firstName: string;
  } | null;
  isDemo: boolean;
}
