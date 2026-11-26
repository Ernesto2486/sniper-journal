"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { addMonths, addWeeks, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, parseISO, startOfMonth, startOfWeek, subMonths, subWeeks } from "date-fns";
import { es as spanishLocale } from "date-fns/locale";
import { Activity, AlertTriangle, BatteryLow, ChevronDown, Crosshair, Save, Target, Waves } from "lucide-react";
import { useEffect, useMemo, useState, useTransition, type ReactNode } from "react";
import { loadJournalAction, loadWeeklyPlanAction, loadWeeklyReviewAction, saveJournalAction, saveWeeklyPlanAction, saveWeeklyReviewAction } from "@/app/(app)/journal/actions";
import { TradeTable } from "@/components/trade-table";
import { useLanguage } from "@/components/language-provider";
import { browserDateKey } from "@/lib/timezone";
import { cn, formatCurrency, formatPercent } from "@/lib/utils";
import { translateExact, type Language } from "@/lib/i18n";
import type { DailyJournalRecord, DailyJournalWatchlistRow, TradeRecord, TradingAccount, WeeklyPlanBias, WeeklyPlanRecord, WeeklyPlanWatchlistRow, WeeklyReviewRecord } from "@/lib/types";

const moods = [
  { label: "Calm", icon: Waves },
  { label: "Focused", icon: Target },
  { label: "Tired", icon: BatteryLow },
  { label: "Anxious", icon: Activity },
  { label: "Locked in", icon: Crosshair }
];
const planBiasOptions: WeeklyPlanBias[] = ["Bullish", "Bearish", "Range", "Neutral"];
const legacyChecklistKeys = [
  "biasClear",
  "inZone",
  "liquiditySweep",
  "weakPullback",
  "volumeConfirms",
  "aPlusSetup",
  "rrMinimum"
] as const;
const preparationChecklistItems = [
  ["directionalBias", "I have a clear directional bias."],
  ["keyLevelsIdentified", "My key levels are identified."],
  ["setupKnown", "I know what setup I am waiting for."],
  ["riskAndLimitsDefined", "My risk and daily limits are defined."],
  ["emotionallyReady", "I am emotionally ready to trade."]
] as const;

function emptyWatchlistRow(): WeeklyPlanWatchlistRow {
  return {
    id: crypto.randomUUID(),
    symbol: "",
    bias: "Neutral",
    keyLevels: "",
    mainSetup: "",
    riskPlan: "",
    notes: "",
    chartLink: "",
    screenshotLink: "",
    tradeIdea: "",
    invalidationLevel: "",
    triggerEntryPlan: "",
    callEntryConditions: "",
    putEntryConditions: ""
  };
}

function emptyWeeklyPlan(weekStartDate: string, accountId: string | null): WeeklyPlanRecord {
  return {
    id: "",
    userId: "",
    accountId,
    weekStartDate,
    mainGoal: "",
    maxWeeklyRisk: "",
    dailyMaxLoss: "",
    psychologyFocus: "",
    tradingRulesAndSetups: "",
    marketOutlook: "",
    rulesForWeek: "",
    allowedSetups: "",
    setupsToAvoid: "",
    stopTradingConditions: "",
    highImpactEvents: "",
    earningsToWatch: "",
    marketThemes: "",
    bullishCatalysts: "",
    bearishCatalysts: "",
    weeklyBias: "Neutral",
    weeklyNotes: "",
    watchlist: []
  };
}

function emptyDailyChecklist() {
  return {
    contextPermits: false,
    levelTested: false,
    levelReclaimed: false,
    lowVolumeRetest: false,
    confirmationCandle: false,
    emaCloudAligned: false,
    entryTrigger: false,
    twoRAvailable: false
  };
}

function emptyDailyWatchlistRow(): DailyJournalWatchlistRow {
  return {
    id: crypto.randomUUID(),
    symbol: "",
    bias: "Neutral",
    keyLevels: "",
    mainSetup: "",
    chartLink: "",
    fourHourFlow: "Range",
    oneHourStructure: "Range",
    priceVsEmaCloud: "Inside",
    pdh: "",
    pdl: "",
    dailyOpen: "",
    premarketHigh: "",
    premarketLow: "",
    relevantSupport: "",
    relevantResistance: "",
    contextNotes: "",
    callSupportReclaimLevel: "",
    callEntryTrigger: "",
    callFirstResistanceTarget: "",
    callTechnicalInvalidation: "",
    callPlanNotes: "",
    callEntryPrice: "",
    callStopPrice: "",
    callFirstTargetPrice: "",
    callChecklist: emptyDailyChecklist(),
    putResistanceRejectionLevel: "",
    putEntryTrigger: "",
    putFirstSupportTarget: "",
    putTechnicalInvalidation: "",
    putPlanNotes: "",
    putEntryPrice: "",
    putStopPrice: "",
    putFirstTargetPrice: "",
    putChecklist: emptyDailyChecklist(),
    maximumRisk: "",
    maximumTrades: "3",
    stopAfterConsecutiveLosses: "2",
    minimumRr: "2.0",
    riskPlan: "",
    triggerEntryPlan: "",
    invalidationLevel: "",
    notes: "",
    additionalNotes: ""
  };
}

function emptyWeeklyReview(weekStartDate: string, accountId: string | null): WeeklyReviewRecord {
  return {
    id: "",
    userId: "",
    accountId,
    weekStartDate,
    bestTrade: "",
    worstTrade: "",
    bestSetup: "",
    worstMistake: "",
    emotionalState: "",
    disciplineGrade: "",
    executionGrade: "",
    whatWorked: "",
    whatFailed: "",
    needsImprovement: "",
    followedPlan: "",
    forcedTrades: "",
    improveNextWeek: ""
  };
}

function weekKey(date: Date | string) {
  return format(startOfWeek(typeof date === "string" ? parseISO(date) : date, { weekStartsOn: 1 }), "yyyy-MM-dd");
}

function formatJournalDate(date: Date, englishPattern: string, spanishPattern: string, language: Language) {
  return format(date, language === "es" ? spanishPattern : englishPattern, language === "es" ? { locale: spanishLocale } : {});
}

function formatWeekRange(startDate: string, endDate: string, language: Language) {
  return `${formatJournalDate(parseISO(startDate), "MMM d", "d MMM", language)} - ${formatJournalDate(parseISO(endDate), "MMM d, yyyy", "d MMM yyyy", language)}`;
}

function buildWeeklyStats(trades: TradeRecord[], weekStartDate: string, language: Language) {
  const weekStart = parseISO(weekStartDate);
  const weekEnd = endOfWeek(weekStart, { weekStartsOn: 1 });
  const weekTrades = trades.filter((trade) => trade.date >= weekStartDate && trade.date <= format(weekEnd, "yyyy-MM-dd"));
  const wins = weekTrades.filter((trade) => trade.resultUsd > 0).length;
  const weeklyPnl = weekTrades.reduce((sum, trade) => sum + trade.resultUsd, 0);
  const dayMap = new Map<string, number>();
  const setupMap = new Map<string, number>();

  for (const trade of weekTrades) {
    dayMap.set(trade.date, (dayMap.get(trade.date) ?? 0) + trade.resultUsd);
    setupMap.set(trade.setup, (setupMap.get(trade.setup) ?? 0) + trade.resultUsd);
  }

  const days = [...dayMap.entries()].sort((left, right) => right[1] - left[1]);
  const setupsByPnl = [...setupMap.entries()].sort((left, right) => right[1] - left[1]);

  return {
    weeklyPnl,
    totalTrades: weekTrades.length,
    winRate: weekTrades.length ? (wins / weekTrades.length) * 100 : 0,
    bestDay: days[0] ? `${formatJournalDate(parseISO(days[0][0]), "EEE MMM d", "EEE, d MMM", language)} (${formatCurrency(days[0][1])})` : "No trades",
    worstDay: days.at(-1) ? `${formatJournalDate(parseISO(days.at(-1)![0]), "EEE MMM d", "EEE, d MMM", language)} (${formatCurrency(days.at(-1)![1])})` : "No trades",
    bestSetup: setupsByPnl[0]?.[0] ?? "No setup",
    hasBestSetup: setupsByPnl.length > 0
  };
}
function emptyJournal(journalDate: string, accountId: string | null): DailyJournalRecord {
  return {
    id: "",
    userId: "",
    accountId,
    journalDate,
    mood: "Focused",
    sleepHours: "",
    marketConditions: "Trending",
    notes: "",
    checklist: Object.fromEntries(legacyChecklistKeys.map((key) => [key, false])) as DailyJournalRecord["checklist"],
    checklistScore: 0,
    tradeStatus: "NO TRADE",
    preparationChecklist: {
      directionalBias: false,
      keyLevelsIdentified: false,
      setupKnown: false,
      riskAndLimitsDefined: false,
      emotionallyReady: false
    },
    endOfDayReflection: {
      whatWentWell: "",
      whatCouldImprove: "",
      lessonForTomorrow: ""
    },
    dailyDisciplineScore: null,
    attachments: [],
    dailyWatchlist: [],
    todaysFocus: [],
    playbooks: []
  };
}

export function JournalClient({
  initialJournal,
  trades,
  accounts,
  selectedAccountId,
  isDemo
}: {
  initialJournal: DailyJournalRecord | null;
  trades: TradeRecord[];
  accounts: TradingAccount[];
  selectedAccountId: string;
  isDemo: boolean;
}) {
  const { language } = useLanguage();
  const router = useRouter();
  const localToday = browserDateKey();
  const localWeekStart = weekKey(localToday);
  const [selectedDate, setSelectedDate] = useState(initialJournal?.journalDate ?? localToday);
  const [visibleMonth, setVisibleMonth] = useState(startOfMonth(parseISO(selectedDate)));
  const dailyAccountId = selectedAccountId === "all" ? null : selectedAccountId;
  const [journal, setJournal] = useState<DailyJournalRecord>(initialJournal ?? emptyJournal(selectedDate, dailyAccountId));
  const [isReflectionExpanded, setIsReflectionExpanded] = useState(false);
  const [saveState, setSaveState] = useState(isDemo ? "Demo mode" : "Ready");
  const [tradeWarning, setTradeWarning] = useState("");
  const [journalMode, setJournalMode] = useState<"daily" | "weekly" | "plan">("daily");
  const [selectedWeekStart, setSelectedWeekStart] = useState(localWeekStart);
  const [weeklySelectedAccountId, setWeeklySelectedAccountId] = useState(selectedAccountId);
  const [weeklyReview, setWeeklyReview] = useState<WeeklyReviewRecord>(emptyWeeklyReview(localWeekStart, selectedAccountId === "all" ? null : selectedAccountId));
  const [weeklySaveState, setWeeklySaveState] = useState(isDemo ? "Demo mode" : "Ready");
  const [planSelectedAccountId, setPlanSelectedAccountId] = useState(selectedAccountId);
  const [weeklyPlan, setWeeklyPlan] = useState<WeeklyPlanRecord>(emptyWeeklyPlan(localWeekStart, selectedAccountId === "all" ? null : selectedAccountId));
  const [planSaveState, setPlanSaveState] = useState(isDemo ? "Demo mode" : "Ready");
  const [isPending, startTransition] = useTransition();

  const preparationChecklistScore = useMemo(
    () => preparationChecklistItems.filter(([key]) => journal.preparationChecklist[key]).length,
    [journal.preparationChecklist]
  );
  const filteredTrades = useMemo(() => selectedAccountId === "all" ? trades : trades.filter((trade) => trade.tradingAccountId === selectedAccountId), [selectedAccountId, trades]);
  const selectedDayTrades = useMemo(() => filteredTrades.filter((trade) => trade.date === selectedDate), [filteredTrades, selectedDate]);
  const weeklyAccountId = weeklySelectedAccountId === "all" ? null : weeklySelectedAccountId;
  const weeklyFilteredTrades = useMemo(() => weeklySelectedAccountId === "all" ? trades : trades.filter((trade) => trade.tradingAccountId === weeklySelectedAccountId), [trades, weeklySelectedAccountId]);
  const weeklyStats = useMemo(() => buildWeeklyStats(weeklyFilteredTrades, selectedWeekStart, language), [weeklyFilteredTrades, selectedWeekStart, language]);
  const planAccountId = planSelectedAccountId === "all" ? null : planSelectedAccountId;
  const renderPreparationChecklistItem = ([key, label]: typeof preparationChecklistItems[number]) => {
    const checked = journal.preparationChecklist[key];
    return (
      <label key={key} className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-sm ${checked ? "border-emerald-400/25 bg-emerald-400/10 text-emerald-100" : "border-white/10 bg-white/[0.03] text-slate-300"}`}>
        <span>{label}</span>
        <input type="checkbox" checked={checked} onChange={() => updateJournal({ preparationChecklist: { ...journal.preparationChecklist, [key]: !checked } })} className="h-4 w-4 accent-emerald-400" />
      </label>
    );
  };
  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(visibleMonth);
    return eachDayOfInterval({
      start: startOfWeek(monthStart, { weekStartsOn: 1 }),
      end: endOfWeek(endOfMonth(monthStart), { weekStartsOn: 1 })
    });
  }, [visibleMonth]);

  useEffect(() => {
    startTransition(async () => {
      const loaded = await loadWeeklyPlanAction(selectedWeekStart, planAccountId);
      setWeeklyPlan(loaded ?? emptyWeeklyPlan(selectedWeekStart, planAccountId));
      setPlanSaveState(isDemo ? "Demo mode" : loaded ? "Loaded" : "New plan");
    });
  }, [isDemo, selectedWeekStart, planAccountId]);

  useEffect(() => {
    if (isDemo || journalMode !== "plan") {
      return;
    }

    const handle = window.setTimeout(() => {
      setPlanSaveState("Saving...");
      startTransition(async () => {
        const result = await saveWeeklyPlanAction(weeklyPlan);
        setPlanSaveState(result.ok ? "Saved" : result.message);
      });
    }, 700);

    return () => window.clearTimeout(handle);
  }, [isDemo, journalMode, weeklyPlan]);
  useEffect(() => {
    startTransition(async () => {
      const loaded = await loadWeeklyReviewAction(selectedWeekStart, weeklyAccountId);
      setWeeklyReview(loaded ?? emptyWeeklyReview(selectedWeekStart, weeklyAccountId));
      setWeeklySaveState(isDemo ? "Demo mode" : loaded ? "Loaded" : "New review");
    });
  }, [isDemo, selectedWeekStart, weeklyAccountId]);

  useEffect(() => {
    if (isDemo || journalMode !== "weekly") {
      return;
    }

    const handle = window.setTimeout(() => {
      setWeeklySaveState("Saving...");
      startTransition(async () => {
        const result = await saveWeeklyReviewAction(weeklyReview);
        setWeeklySaveState(result.ok ? "Saved" : result.message);
      });
    }, 700);

    return () => window.clearTimeout(handle);
  }, [isDemo, journalMode, weeklyReview]);
  useEffect(() => {
    startTransition(async () => {
      const loaded = await loadJournalAction(selectedDate, dailyAccountId);
      setJournal(loaded ?? emptyJournal(selectedDate, dailyAccountId));
      setSaveState(isDemo ? "Demo mode" : loaded ? "Loaded" : "New entry");
      setTradeWarning("");
    });
  }, [dailyAccountId, isDemo, selectedDate]);

  useEffect(() => {
    if (isDemo) {
      return;
    }

    const handle = window.setTimeout(() => {
      setSaveState("Saving...");
      startTransition(async () => {
        const result = await saveJournalAction({ ...journal, accountId: dailyAccountId });
        setSaveState(result.ok ? "Saved" : result.message);
      });
    }, 700);

    return () => window.clearTimeout(handle);
  }, [dailyAccountId, isDemo, journal]);

  function updateJournal(patch: Partial<DailyJournalRecord>) {
    setJournal((current) => ({ ...current, ...patch }));
  }

  function updateWeeklyReview(patch: Partial<WeeklyReviewRecord>) {
    setWeeklyReview((current) => ({
      ...current,
      ...patch,
      weekStartDate: selectedWeekStart,
      accountId: weeklyAccountId
    }));
  }

  function updateWeeklyPlan(patch: Partial<WeeklyPlanRecord>) {
    setWeeklyPlan((current) => ({
      ...current,
      ...patch,
      weekStartDate: selectedWeekStart,
      accountId: planAccountId
    }));
  }

  function updateWatchlistRow(rowId: string, patch: Partial<WeeklyPlanWatchlistRow>) {
    updateWeeklyPlan({
      watchlist: weeklyPlan.watchlist.map((row) => row.id === rowId ? { ...row, ...patch } : row)
    });
  }

  function addWatchlistRow() {
    const row = emptyWatchlistRow();
    updateWeeklyPlan({ watchlist: [...weeklyPlan.watchlist, row] });
    return row.id;
  }

  function removeWatchlistRow(rowId: string) {
    const row = weeklyPlan.watchlist.find((item) => item.id === rowId);
    if (row && Object.entries(row).some(([key, value]) => key !== "id" && typeof value === "string" && value.trim())) {
      if (!window.confirm(translateExact("Remove this asset and its saved details from the weekly plan?", language))) return;
    }
    updateWeeklyPlan({ watchlist: weeklyPlan.watchlist.filter((row) => row.id !== rowId) });
  }

  function updateDailyWatchlistRow(rowId: string, patch: Partial<DailyJournalWatchlistRow>) {
    updateJournal({
      dailyWatchlist: journal.dailyWatchlist.map((row) => row.id === rowId ? { ...row, ...patch } : row)
    });
  }

  function addDailyWatchlistRow() {
    updateJournal({ dailyWatchlist: [...journal.dailyWatchlist, emptyDailyWatchlistRow()] });
  }

  function removeDailyWatchlistRow(rowId: string) {
    updateJournal({ dailyWatchlist: journal.dailyWatchlist.filter((row) => row.id !== rowId) });
  }

  function handleLogTrade() {
    if (preparationChecklistScore < preparationChecklistItems.length) {
      setTradeWarning("Complete all five preparation checks before logging a trade.");
    }
  }

  return (
    <div className="space-y-6">
      <section className="panel p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-emerald-300">Daily journal</p>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight">Plan the day. Grade your discipline.</h1>
            <p className="mt-3 text-slate-400">Focus on execution, consistency and personal growth.</p>
            <div className="mt-5 flex flex-wrap gap-2">
              {(["daily", "weekly", "plan"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setJournalMode(mode)}
                  className={cn(
                    "rounded-full border px-4 py-2 text-sm font-semibold transition",
                    journalMode === mode
                      ? "border-emerald-300 bg-emerald-400 text-slate-950"
                      : "border-white/10 bg-white/[0.04] text-slate-200 hover:border-emerald-400/40 hover:bg-emerald-400/10"
                  )}
                >
                  {mode === "daily" ? "Daily Journal" : mode === "weekly" ? "Weekly Review" : "Weekly Plan"}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <label className="sr-only" htmlFor="journal-account">Account</label>
              <select
                id="journal-account"
                className="field h-11 min-w-56"
                value={selectedAccountId}
                onChange={(event) => router.push(event.target.value === "all" ? "/journal" : `/journal?account=${event.target.value}`)}
              >
                <option value="all">All Accounts</option>
                {accounts.map((account) => (
                  <option key={account.id} value={account.id} data-i18n-skip>{account.accountName}</option>
                ))}
              </select>
            </div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-200">
              <Save className="h-4 w-4 text-emerald-300" />
              {isPending ? "Syncing..." : saveState}
            </span>
            {preparationChecklistScore === preparationChecklistItems.length ? (
              <Link href={`/trades/new?date=${selectedDate}${selectedAccountId !== "all" ? `&account=${selectedAccountId}` : ""}`} className="rounded-full bg-emerald-400 px-5 py-3 text-sm font-semibold text-slate-950">
                Log trade
              </Link>
            ) : (
              <button onClick={handleLogTrade} className="rounded-full border border-rose-300/30 bg-rose-400/10 px-5 py-3 text-sm font-semibold text-rose-100">
                Log trade
              </button>
            )}
          </div>
        </div>
        {tradeWarning ? (
          <div className="mt-5 flex items-center gap-3 rounded-2xl border border-rose-300/25 bg-rose-400/10 px-4 py-3 text-sm text-rose-100">
            <AlertTriangle className="h-4 w-4" />
            {tradeWarning}
          </div>
        ) : null}
      </section>

      {journalMode === "daily" ? (
      <div className="space-y-6">
        <div className="grid items-start gap-6 xl:grid-cols-[380px_minmax(0,1fr)]">
          <aside className="panel h-fit p-5">
          <div className="flex items-center justify-between gap-3">
            <button className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm" onClick={() => setVisibleMonth(subMonths(visibleMonth, 1))}>Previous</button>
            <h2 className="text-xl font-semibold">{formatJournalDate(visibleMonth, "MMMM yyyy", "MMMM yyyy", language)}</h2>
            <button className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm" onClick={() => setVisibleMonth(addMonths(visibleMonth, 1))}>Next</button>
          </div>
          <div className="mt-5 grid grid-cols-7 gap-2 text-center text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
            {calendarDays.slice(0, 7).map((day) => {
              const label = formatJournalDate(day, "EEE", "EEE", language);
              return <span key={label}>{label}</span>;
            })}
          </div>
          <div className="mt-3 grid grid-cols-7 gap-2">
            {calendarDays.map((day) => {
              const dateKey = format(day, "yyyy-MM-dd");
              const dayTrades = filteredTrades.filter((trade) => trade.date === dateKey).length;
              const selected = isSameDay(day, parseISO(selectedDate));
              return (
                <button
                  key={dateKey}
                  onClick={() => setSelectedDate(dateKey)}
                  className={`min-h-16 rounded-2xl border px-2 py-2 text-left transition ${
                    selected
                      ? "border-emerald-300 bg-emerald-400/15 text-white"
                      : isSameMonth(day, visibleMonth)
                        ? "border-white/10 bg-white/[0.04] text-slate-200 hover:border-emerald-400/30"
                        : "border-white/[0.05] bg-slate-950/30 text-slate-600"
                  }`}
                >
                  <span className="block text-sm font-semibold">{format(day, "d")}</span>
                  <span className="mt-2 block text-[11px] uppercase tracking-[0.16em] text-slate-500">{dayTrades}T</span>
                </button>
              );
            })}
          </div>
          </aside>

          <section className="space-y-4">
          <div className="panel p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="label">Selected date</p>
                <h2 className="text-3xl font-semibold tracking-tight">{formatJournalDate(parseISO(selectedDate), "EEEE, MMMM d", "EEEE, d 'de' MMMM", language)}</h2>
              </div>
            </div>

            <div className="mt-6">
              <div>
                <label className="label">Mood</label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {moods.map((mood) => {
                    const MoodIcon = mood.icon;
                    const selected = journal.mood === mood.label || (mood.label === "Locked in" && journal.mood === "Locked");
                    return (
                      <button
                        key={mood.label}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => updateJournal({ mood: mood.label })}
                        className={`rounded-2xl border px-2 py-3 text-sm font-semibold ${selected ? "border-emerald-300 bg-emerald-400/15 text-white" : "border-white/10 bg-white/[0.04] text-slate-300"}`}
                      >
                        <MoodIcon aria-hidden="true" className="mx-auto h-5 w-5" />
                        <span className="mt-2 block text-[11px]">{mood.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="mt-5">
                <label className="label" htmlFor="daily-focus">Today&apos;s Focus</label>
                <textarea
                  id="daily-focus"
                  className="field min-h-32 resize-y"
                  value={journal.todaysFocus.join("\n")}
                  onChange={(event) => updateJournal({ todaysFocus: event.target.value ? event.target.value.split(/\r?\n/) : [] })}
                  placeholder="Be patient. Wait for confirmation. Do not chase price."
                />
              </div>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="panel p-6 lg:col-span-2">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-xl font-semibold">Pre-trade checklist</h3>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${preparationChecklistScore === preparationChecklistItems.length ? "bg-emerald-400/15 text-emerald-200" : "bg-white/[0.06] text-slate-300"}`}>
                  {preparationChecklistScore}/5
                </span>
              </div>
              <div
                className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10"
                role="progressbar"
                aria-label="Pre-trade checklist completion"
                aria-valuemin={0}
                aria-valuemax={5}
                aria-valuenow={preparationChecklistScore}
              >
                <div className="h-full rounded-full bg-emerald-400 transition-[width]" style={{ width: `${(preparationChecklistScore / 5) * 100}%` }} />
              </div>
              <div className="mt-4 grid items-start gap-3 md:grid-cols-2">
                <div className="grid content-start gap-2">
                  {preparationChecklistItems.slice(0, 3).map(renderPreparationChecklistItem)}
                </div>
                <div className="grid content-start gap-2">
                  {preparationChecklistItems.slice(3).map(renderPreparationChecklistItem)}
                </div>
              </div>
            </section>

            <section className="panel p-6 lg:col-span-2">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="text-xl font-semibold">End-of-Day Reflection</h3>
                  <p className="mt-1 text-sm text-slate-400">Evaluate your process, not just your P/L.</p>
                </div>
                <button
                  type="button"
                  className="inline-flex shrink-0 items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-sm font-semibold text-slate-200 transition hover:border-emerald-400/30 hover:bg-emerald-400/10"
                  aria-expanded={isReflectionExpanded}
                  aria-controls="end-of-day-reflection-fields"
                  onClick={() => setIsReflectionExpanded((expanded) => !expanded)}
                >
                  {isReflectionExpanded ? "Collapse" : "Expand"}
                  <ChevronDown className={cn("h-4 w-4 transition-transform", isReflectionExpanded && "rotate-180")} />
                </button>
              </div>

              {isReflectionExpanded ? (
                <div id="end-of-day-reflection-fields">
                  <div className="mt-4 grid gap-4">
                    <div>
                      <label className="label" htmlFor="reflection-well">What did I do well today?</label>
                      <textarea id="reflection-well" className="field h-[120px] min-h-[120px] resize-y" value={journal.endOfDayReflection.whatWentWell} onChange={(event) => updateJournal({ endOfDayReflection: { ...journal.endOfDayReflection, whatWentWell: event.target.value } })} />
                    </div>
                    <div>
                      <label className="label" htmlFor="reflection-improve">What could I have done better?</label>
                      <textarea id="reflection-improve" className="field h-[120px] min-h-[120px] resize-y" value={journal.endOfDayReflection.whatCouldImprove} onChange={(event) => updateJournal({ endOfDayReflection: { ...journal.endOfDayReflection, whatCouldImprove: event.target.value } })} />
                    </div>
                    <div>
                      <label className="label" htmlFor="reflection-lesson">What is my main lesson for tomorrow?</label>
                      <textarea id="reflection-lesson" className="field h-[120px] min-h-[120px] resize-y" value={journal.endOfDayReflection.lessonForTomorrow} onChange={(event) => updateJournal({ endOfDayReflection: { ...journal.endOfDayReflection, lessonForTomorrow: event.target.value } })} />
                    </div>
                  </div>
                  <div className="mt-5">
                    <div className="flex items-center justify-between gap-3">
                      <label className="label mb-0" htmlFor="daily-discipline-score">Daily Discipline Score</label>
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-semibold text-emerald-200">
                          {journal.dailyDisciplineScore === null ? "Not rated" : `${journal.dailyDisciplineScore}/10`}
                        </span>
                        <button
                          type="button"
                          className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-semibold text-slate-300 transition hover:border-rose-300/30 hover:text-rose-100 disabled:cursor-not-allowed disabled:opacity-40"
                          disabled={journal.dailyDisciplineScore === null}
                          onClick={() => updateJournal({ dailyDisciplineScore: null })}
                        >
                          Clear score
                        </button>
                      </div>
                    </div>
                    <div className="mt-2 flex items-center gap-3">
                      <span className="text-xs text-slate-500">1</span>
                      <input
                        id="daily-discipline-score"
                        className="w-full accent-emerald-400"
                        type="range"
                        min="1"
                        max="10"
                        step="1"
                        value={journal.dailyDisciplineScore ?? 5}
                        aria-valuetext={journal.dailyDisciplineScore === null ? "Not rated" : `${journal.dailyDisciplineScore} out of 10`}
                        onChange={(event) => updateJournal({ dailyDisciplineScore: Number(event.target.value) })}
                        onPointerUp={(event) => {
                          if (journal.dailyDisciplineScore === null) {
                            updateJournal({ dailyDisciplineScore: Number(event.currentTarget.value) });
                          }
                        }}
                      />
                      <span className="text-xs text-slate-500">10</span>
                    </div>
                  </div>
                </div>
              ) : null}
            </section>
          </div>

          <section className="panel p-6">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-xl font-semibold">Trades for selected day</h3>
              <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-semibold text-slate-300">{selectedDayTrades.length} trades</span>
            </div>
            {selectedDayTrades.length ? (
              <TradeTable trades={selectedDayTrades} />
            ) : (
              <div className="rounded-3xl border border-dashed border-white/10 p-8 text-center text-sm text-slate-400">
                No trades logged for {selectedDate}.
              </div>
            )}
          </section>

          </section>
        </div>

        <DailyWatchlistSection
          watchlist={journal.dailyWatchlist}
          onAddRow={addDailyWatchlistRow}
          onUpdateRow={updateDailyWatchlistRow}
          onRemoveRow={removeDailyWatchlistRow}
        />
      </div>
      ) : journalMode === "weekly" ? (
        <WeeklyReviewPanel
          accounts={accounts}
          selectedAccountId={weeklySelectedAccountId}
          selectedWeekStart={selectedWeekStart}
          weeklyReview={weeklyReview}
          weeklySaveState={weeklySaveState}
          weeklyStats={weeklyStats}
          isPending={isPending}
          onAccountChange={setWeeklySelectedAccountId}
          onPreviousWeek={() => setSelectedWeekStart(weekKey(subWeeks(parseISO(selectedWeekStart), 1)))}
          onNextWeek={() => setSelectedWeekStart(weekKey(addWeeks(parseISO(selectedWeekStart), 1)))}
          onWeekChange={(date) => setSelectedWeekStart(weekKey(date))}
          onUpdate={updateWeeklyReview}
        />
      ) : (
        <WeeklyPlanPanel
          accounts={accounts}
          selectedAccountId={planSelectedAccountId}
          selectedWeekStart={selectedWeekStart}
          weeklyPlan={weeklyPlan}
          planSaveState={planSaveState}
          isPending={isPending}
          onAccountChange={setPlanSelectedAccountId}
          onPreviousWeek={() => setSelectedWeekStart(weekKey(subWeeks(parseISO(selectedWeekStart), 1)))}
          onNextWeek={() => setSelectedWeekStart(weekKey(addWeeks(parseISO(selectedWeekStart), 1)))}
          onWeekChange={(date) => setSelectedWeekStart(weekKey(date))}
          onUpdate={updateWeeklyPlan}
          onAddWatchlistRow={addWatchlistRow}
          onUpdateWatchlistRow={updateWatchlistRow}
          onRemoveWatchlistRow={removeWatchlistRow}
        />
      )}
    </div>
  );
}

type DailyScenarioKind = "call" | "put";

function DailyWatchlistSection({
  watchlist,
  onAddRow,
  onUpdateRow,
  onRemoveRow
}: {
  watchlist: DailyJournalWatchlistRow[];
  onAddRow: () => void;
  onUpdateRow: (rowId: string, patch: Partial<DailyJournalWatchlistRow>) => void;
  onRemoveRow: (rowId: string) => void;
}) {
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());

  function toggleExpanded(rowId: string) {
    setExpandedRows((current) => {
      const next = new Set(current);
      if (next.has(rowId)) {
        next.delete(rowId);
      } else {
        next.add(rowId);
      }
      return next;
    });
  }

  return (
    <section className="panel p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xl font-semibold">Daily Trade Plan</h3>
          <p className="mt-2 text-sm text-slate-400">Build a focused plan for each asset you are watching today.</p>
        </div>
        <button type="button" className="rounded-full bg-emerald-400 px-5 py-3 text-sm font-semibold text-slate-950" onClick={onAddRow}>+ Add Asset</button>
      </div>

      {watchlist.length ? (
        <div className="mt-5 space-y-3">
          {watchlist.map((row) => {
            const isExpanded = expandedRows.has(row.id);

            return (
              <div key={row.id} className="rounded-3xl border border-white/10 bg-white/[0.03] p-4 transition hover:border-emerald-400/25">
                <div className="grid gap-3 sm:grid-cols-2">
                  <TextField label="Asset / Symbol" value={row.symbol} onChange={(value) => onUpdateRow(row.id, { symbol: value })} />
                  <SelectField label="Daily Bias" value={row.bias} options={planBiasOptions} onChange={(value) => onUpdateRow(row.id, { bias: value as WeeklyPlanBias })} />
                  <SelectField label="4H Flow" value={row.fourHourFlow} options={["Bullish", "Bearish", "Range", "Transition"]} onChange={(value) => onUpdateRow(row.id, { fourHourFlow: value as DailyJournalWatchlistRow["fourHourFlow"] })} />
                  <SelectField label="1H Structure" value={row.oneHourStructure} options={["Bullish", "Bearish", "Range", "Transition"]} onChange={(value) => onUpdateRow(row.id, { oneHourStructure: value as DailyJournalWatchlistRow["oneHourStructure"] })} />
                  <TextField label="Main Setup" value={row.mainSetup} onChange={(value) => onUpdateRow(row.id, { mainSetup: value })} />
                  <div>
                    <TextField label="TradingView Link" value={row.chartLink} onChange={(value) => onUpdateRow(row.id, { chartLink: value })} />
                    {row.chartLink ? <a className="mt-2 block text-xs font-semibold text-emerald-300" href={row.chartLink} target="_blank" rel="noreferrer">Open TradingView</a> : null}
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-slate-100 transition hover:border-emerald-400/30 hover:bg-emerald-400/10"
                    onClick={() => toggleExpanded(row.id)}
                    aria-expanded={isExpanded}
                  >
                    <ChevronDown className={cn("h-4 w-4 text-emerald-300 transition-transform duration-300", isExpanded && "rotate-180")} />
                    Details
                  </button>
                  <button type="button" className="rounded-full border border-rose-300/30 bg-rose-400/10 px-4 py-2 text-sm font-semibold text-rose-100" onClick={() => onRemoveRow(row.id)}>Remove</button>
                </div>

                <div className={cn("grid overflow-hidden transition-[grid-template-rows,opacity] duration-300 ease-out", isExpanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}>
                  <div className="min-h-0">
                    <div className="mt-4 space-y-4 rounded-3xl border border-white/10 bg-slate-950/30 p-4 dark:bg-black/20">
                      <TextareaField label="Key Levels" value={row.keyLevels} className="h-[190px] min-h-[190px] resize-y" onChange={(value) => onUpdateRow(row.id, { keyLevels: value })} />
                      <TextareaField label="Market Context" value={row.contextNotes} className="h-[190px] min-h-[190px] resize-y" onChange={(value) => onUpdateRow(row.id, { contextNotes: value })} />

                      <DailyTradePlanSection title="Conditional Trade Scenarios">
                        <div className="grid gap-4 md:grid-cols-2">
                          <DailyScenarioPanel tone="call" title="CALL / LONG">
                            <TextareaField label="Entry Condition" value={row.callEntryTrigger} className="h-[190px] min-h-[190px] resize-y" onChange={(value) => onUpdateRow(row.id, { callEntryTrigger: value })} />
                            <TextField label="Invalidation" value={row.callTechnicalInvalidation} onChange={(value) => onUpdateRow(row.id, { callTechnicalInvalidation: value })} />
                          </DailyScenarioPanel>

                          <DailyScenarioPanel tone="put" title="PUT / SHORT">
                            <TextareaField label="Entry Condition" value={row.putEntryTrigger} className="h-[190px] min-h-[190px] resize-y" onChange={(value) => onUpdateRow(row.id, { putEntryTrigger: value })} />
                            <TextField label="Invalidation" value={row.putTechnicalInvalidation} onChange={(value) => onUpdateRow(row.id, { putTechnicalInvalidation: value })} />
                          </DailyScenarioPanel>
                        </div>
                      </DailyTradePlanSection>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="mt-5 rounded-3xl border border-dashed border-white/10 p-8 text-center text-sm text-slate-400">
          No daily trade plan assets yet. Add an asset to frame today&apos;s best opportunities.
        </div>
      )}
    </section>
  );
}

function DailyTradePlanSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-3xl border border-white/10 bg-white/[0.03] p-4">
      <h4 className="text-sm font-bold uppercase tracking-[0.18em] text-slate-300">{title}</h4>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function DailyScenarioPanel({ tone, title, children }: { tone: DailyScenarioKind; title: string; children: ReactNode }) {
  return (
    <div className={cn("rounded-3xl border p-4", tone === "call" ? "border-emerald-300/20 bg-emerald-400/[0.04]" : "border-rose-300/20 bg-rose-400/[0.04]")}>
      <h5 className={cn("text-sm font-semibold", tone === "call" ? "text-emerald-200" : "text-rose-100")}>{title}</h5>
      <div className="mt-4 grid gap-4">{children}</div>
    </div>
  );
}

function SelectField({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (value: string) => void }) {
  return (
    <div>
      <label className="label">{label}</label>
      <select className="field" value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    </div>
  );
}

function TextField({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (value: string) => void; placeholder?: string }) {
  return (
    <div>
      <label className="label">{label}</label>
      <input className="field" value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}

function TextareaField({ label, value, onChange, className }: { label: string; value: string; onChange: (value: string) => void; className?: string }) {
  return (
    <div>
      <label className="label">{label}</label>
      <textarea className={cn("field min-h-28 resize-y", className)} value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}

type WeeklyStats = ReturnType<typeof buildWeeklyStats>;

type WeeklyReviewPanelProps = {
  accounts: TradingAccount[];
  selectedAccountId: string;
  selectedWeekStart: string;
  weeklyReview: WeeklyReviewRecord;
  weeklySaveState: string;
  weeklyStats: WeeklyStats;
  isPending: boolean;
  onAccountChange: (accountId: string) => void;
  onPreviousWeek: () => void;
  onNextWeek: () => void;
  onWeekChange: (date: string) => void;
  onUpdate: (patch: Partial<WeeklyReviewRecord>) => void;
};

const performanceFields: { key: keyof WeeklyReviewRecord; label: string; textarea?: boolean }[] = [
  { key: "bestTrade", label: "Best Trade" },
  { key: "worstTrade", label: "Worst Trade" },
  { key: "bestSetup", label: "Best Setup" },
  { key: "worstMistake", label: "Worst Mistake" },
  { key: "emotionalState", label: "Emotional State" },
  { key: "disciplineGrade", label: "Discipline Grade" },
  { key: "executionGrade", label: "Execution Grade" }
];

const questionFields: { key: keyof WeeklyReviewRecord; label: string }[] = [
  { key: "whatWorked", label: "What worked this week?" },
  { key: "whatFailed", label: "What failed?" },
  { key: "needsImprovement", label: "What needs improvement?" },
  { key: "followedPlan", label: "Did I follow my plan?" },
  { key: "forcedTrades", label: "Did I force trades?" },
  { key: "improveNextWeek", label: "What can I improve next week?" }
];

function WeeklyReviewPanel({
  accounts,
  selectedAccountId,
  selectedWeekStart,
  weeklyReview,
  weeklySaveState,
  weeklyStats,
  isPending,
  onAccountChange,
  onPreviousWeek,
  onNextWeek,
  onWeekChange,
  onUpdate
}: WeeklyReviewPanelProps) {
  const { language } = useLanguage();
  const weekEnd = format(endOfWeek(parseISO(selectedWeekStart), { weekStartsOn: 1 }), "yyyy-MM-dd");

  return (
    <div className="space-y-6">
      <section className="panel p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-emerald-300">Weekly review</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight">{formatWeekRange(selectedWeekStart, weekEnd, language)}</h2>
            <p className="mt-3 text-slate-400">Review the week, grade execution, and set a better plan for next week.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <select className="field h-11 min-w-56" value={selectedAccountId} onChange={(event) => onAccountChange(event.target.value)}>
              <option value="all">All Accounts</option>
              {accounts.map((account) => <option key={account.id} value={account.id} data-i18n-skip>{account.accountName}</option>)}
            </select>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-200">
              <Save className="h-4 w-4 text-emerald-300" />
              {isPending ? "Syncing..." : weeklySaveState}
            </span>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="button" className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm" onClick={onPreviousWeek}>Previous week</button>
          <input className="field max-w-56" type="date" value={selectedWeekStart} onChange={(event) => onWeekChange(event.target.value)} />
          <button type="button" className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm" onClick={onNextWeek}>Next week</button>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
        <WeeklyStatCard label="Weekly P/L" value={formatCurrency(weeklyStats.weeklyPnl)} tone={weeklyStats.weeklyPnl > 0 ? "profit" : weeklyStats.weeklyPnl < 0 ? "loss" : "neutral"} />
        <WeeklyStatCard label="Total trades" value={weeklyStats.totalTrades.toString()} />
        <WeeklyStatCard label="Win rate" value={formatPercent(weeklyStats.winRate)} />
        <WeeklyStatCard label="Best day" value={weeklyStats.bestDay} />
        <WeeklyStatCard label="Worst day" value={weeklyStats.worstDay} />
        <WeeklyStatCard label="Best setup" value={weeklyStats.bestSetup} preserveValue={weeklyStats.hasBestSetup} />
      </section>

      <section className="panel p-6">
        <h3 className="text-xl font-semibold">Performance Review</h3>
        <div className="mt-5 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {performanceFields.map((field) => (
            <div key={field.key}>
              <label className="label">{field.label}</label>
              <input className="field" value={String(weeklyReview[field.key] ?? "")} onChange={(event) => onUpdate({ [field.key]: event.target.value } as Partial<WeeklyReviewRecord>)} />
            </div>
          ))}
        </div>
      </section>

      <section className="panel p-6">
        <h3 className="text-xl font-semibold">Questions</h3>
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          {questionFields.map((field) => (
            <div key={field.key}>
              <label className="label">{field.label}</label>
              <textarea className="field min-h-32" value={String(weeklyReview[field.key] ?? "")} onChange={(event) => onUpdate({ [field.key]: event.target.value } as Partial<WeeklyReviewRecord>)} />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function WeeklyStatCard({ label, value, tone = "neutral", preserveValue = false }: { label: string; value: string; tone?: "profit" | "loss" | "neutral"; preserveValue?: boolean }) {
  return (
    <div className="panel p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">{label}</p>
      <p className={cn("mt-2 text-lg font-semibold tabular-nums", tone === "profit" && "text-profit", tone === "loss" && "text-loss")} data-i18n-skip={preserveValue ? "" : undefined}>{value}</p>
    </div>
  );
}
type WeeklyPlanPanelProps = {
  accounts: TradingAccount[];
  selectedAccountId: string;
  selectedWeekStart: string;
  weeklyPlan: WeeklyPlanRecord;
  planSaveState: string;
  isPending: boolean;
  onAccountChange: (accountId: string) => void;
  onPreviousWeek: () => void;
  onNextWeek: () => void;
  onWeekChange: (date: string) => void;
  onUpdate: (patch: Partial<WeeklyPlanRecord>) => void;
  onAddWatchlistRow: () => string;
  onUpdateWatchlistRow: (rowId: string, patch: Partial<WeeklyPlanWatchlistRow>) => void;
  onRemoveWatchlistRow: (rowId: string) => void;
};

function WeeklyPlanCollapsibleSection({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const contentId = `weekly-plan-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

  return (
    <section className="panel self-start p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="text-xl font-semibold">{title}</h3>
          <p className="mt-2 text-sm text-slate-400">{description}</p>
        </div>
        <button
          type="button"
          className="inline-flex shrink-0 items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-slate-200 transition hover:border-emerald-400/30 hover:bg-emerald-400/10"
          aria-expanded={isExpanded}
          aria-controls={contentId}
          onClick={() => setIsExpanded((expanded) => !expanded)}
        >
          {isExpanded ? "Collapse" : "Expand"}
          <ChevronDown className={cn("h-4 w-4 text-emerald-300 transition-transform", isExpanded && "rotate-180")} />
        </button>
      </div>
      {isExpanded ? <div id={contentId} className="mt-5">{children}</div> : null}
    </section>
  );
}

function WeeklyPlanPanel({
  accounts,
  selectedAccountId,
  selectedWeekStart,
  weeklyPlan,
  planSaveState,
  isPending,
  onAccountChange,
  onPreviousWeek,
  onNextWeek,
  onWeekChange,
  onUpdate,
  onAddWatchlistRow,
  onUpdateWatchlistRow,
  onRemoveWatchlistRow
}: WeeklyPlanPanelProps) {
  const { language } = useLanguage();
  const weekEnd = format(endOfWeek(parseISO(selectedWeekStart), { weekStartsOn: 1 }), "yyyy-MM-dd");
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const focusAssetNames = weeklyPlan.watchlist.map((row) => row.symbol.trim()).filter(Boolean).slice(0, 4);
  const focusAssets = focusAssetNames.join(", ") || "No assets yet";
  const watchlistMainSetup = weeklyPlan.watchlist.find((row) => row.mainSetup.trim())?.mainSetup;
  const hasMainSetup = Boolean(watchlistMainSetup || weeklyPlan.allowedSetups);
  const mainSetup = watchlistMainSetup || weeklyPlan.allowedSetups || "Not set";
  const hasLegacyNews = Boolean(
    weeklyPlan.marketThemes.trim() ||
    weeklyPlan.bullishCatalysts.trim() ||
    weeklyPlan.bearishCatalysts.trim() ||
    weeklyPlan.weeklyNotes.trim()
  );
  const hasLegacyPlan = Boolean(
    weeklyPlan.rulesForWeek.trim() ||
    weeklyPlan.allowedSetups.trim() ||
    weeklyPlan.setupsToAvoid.trim()
  );

  function toggleExpanded(rowId: string) {
    setExpandedRows((current) => {
      const next = new Set(current);
      if (next.has(rowId)) {
        next.delete(rowId);
      } else {
        next.add(rowId);
      }
      return next;
    });
  }

  return (
    <div className="space-y-6">
      <section className="panel p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-emerald-300">Weekly plan</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight">{formatWeekRange(selectedWeekStart, weekEnd, language)}</h2>
            <p className="mt-3 text-slate-400">Plan the week. Trade with discipline.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <select className="field h-11 min-w-56" value={selectedAccountId} onChange={(event) => onAccountChange(event.target.value)}>
              <option value="all">All Accounts</option>
              {accounts.map((account) => <option key={account.id} value={account.id} data-i18n-skip>{account.accountName}</option>)}
            </select>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-200">
              <Save className="h-4 w-4 text-emerald-300" />
              {isPending ? "Syncing..." : planSaveState}
            </span>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="button" className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm" onClick={onPreviousWeek}>Previous week</button>
          <input className="field max-w-56" type="date" value={selectedWeekStart} onChange={(event) => onWeekChange(event.target.value)} />
          <button type="button" className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm" onClick={onNextWeek}>Next week</button>
        </div>
      </section>

      <section className="panel p-6">
        <h3 className="text-xl font-semibold">Weekly Plan Summary</h3>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
          <PlanSummaryItem label="Weekly Goal" value={weeklyPlan.mainGoal || "Not set"} preserveValue={Boolean(weeklyPlan.mainGoal)} />
          <PlanSummaryItem label="Focus Assets" value={focusAssets} preserveValue={focusAssetNames.length > 0} />
          <PlanSummaryItem label="Main Setup" value={mainSetup} preserveValue={hasMainSetup} />
          <PlanSummaryItem label="Weekly Bias" value={weeklyPlan.weeklyBias} />
          <PlanSummaryItem label="Max Weekly Risk" value={weeklyPlan.maxWeeklyRisk || "Not set"} preserveValue={Boolean(weeklyPlan.maxWeeklyRisk)} />
          <PlanSummaryItem label="Psychology Focus" value={weeklyPlan.psychologyFocus || "Not set"} preserveValue={Boolean(weeklyPlan.psychologyFocus)} />
        </div>
      </section>

      <section className="panel p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-xl font-semibold">Weekly Watchlist</h3>
            <p className="mt-2 text-sm text-slate-400">Plan key levels, setups, and conditional entries for each focus asset.</p>
          </div>
          <button
            type="button"
            className="rounded-full bg-emerald-400 px-5 py-3 text-sm font-semibold text-slate-950"
            onClick={() => {
              const rowId = onAddWatchlistRow();
              setExpandedRows((current) => new Set(current).add(rowId));
            }}
          >
            + Add Asset
          </button>
        </div>

        {weeklyPlan.watchlist.length ? (
          <div className="mt-5 space-y-3">
            {weeklyPlan.watchlist.map((row) => {
              const isExpanded = expandedRows.has(row.id);
              const biasTone = row.bias === "Bullish"
                ? "border-emerald-300/25 bg-emerald-400/10 text-emerald-200"
                : row.bias === "Bearish"
                  ? "border-rose-300/25 bg-rose-400/10 text-rose-200"
                  : "border-white/10 bg-white/5 text-slate-300";
              const hasLegacyDetails = Boolean(
                row.riskPlan.trim() ||
                row.notes.trim() ||
                row.screenshotLink.trim() ||
                row.invalidationLevel.trim() ||
                row.triggerEntryPlan.trim()
              );

              return (
                <article key={row.id} className="rounded-3xl border border-white/10 bg-white/[0.03] p-4 transition hover:border-emerald-400/25">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-wrap items-center gap-3">
                      <span className="truncate text-base font-semibold text-slate-100" data-i18n-skip={row.symbol ? "" : undefined}>{row.symbol || "New Asset"}</span>
                      <span className={cn("rounded-full border px-3 py-1 text-xs font-semibold", biasTone)}>{row.bias}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-slate-100 transition hover:border-emerald-400/30 hover:bg-emerald-400/10"
                        onClick={() => toggleExpanded(row.id)}
                        aria-expanded={isExpanded}
                      >
                        <ChevronDown className={cn("h-4 w-4 text-emerald-300 transition-transform duration-300", isExpanded && "rotate-180")} />
                        {isExpanded ? "Collapse" : "Expand"}
                      </button>
                      <button type="button" className="rounded-full border border-rose-300/30 bg-rose-400/10 px-4 py-2 text-sm font-semibold text-rose-100" onClick={() => onRemoveWatchlistRow(row.id)}>Remove</button>
                    </div>
                  </div>

                  {isExpanded ? (
                    <div className="mt-5 space-y-5">
                      <div className="grid gap-4 md:grid-cols-3">
                        <TextField label="Asset / Symbol" value={row.symbol} onChange={(symbol) => onUpdateWatchlistRow(row.id, { symbol })} />
                        <SelectField label="Bias" value={row.bias} options={planBiasOptions} onChange={(bias) => onUpdateWatchlistRow(row.id, { bias: bias as WeeklyPlanBias })} />
                        <TextField label="Main Setup" value={row.mainSetup} onChange={(mainSetup) => onUpdateWatchlistRow(row.id, { mainSetup })} />
                      </div>

                      <TextareaField
                        label="Key Levels / Zones"
                        value={row.keyLevels}
                        className="min-h-[150px]"
                        onChange={(keyLevels) => onUpdateWatchlistRow(row.id, { keyLevels })}
                      />
                      <TextareaField
                        label="Notes"
                        value={row.tradeIdea}
                        className="min-h-[300px]"
                        onChange={(tradeIdea) => onUpdateWatchlistRow(row.id, { tradeIdea })}
                      />

                      <div className="grid gap-4 lg:grid-cols-2">
                        <DailyScenarioPanel tone="call" title="CALL / LONG">
                          <TextareaField
                            label="Entry Conditions"
                            value={row.callEntryConditions}
                            className="min-h-[150px]"
                            onChange={(callEntryConditions) => onUpdateWatchlistRow(row.id, { callEntryConditions })}
                          />
                          <p className="text-xs text-slate-400">Include entry conditions, confirmation, and invalidation.</p>
                        </DailyScenarioPanel>
                        <DailyScenarioPanel tone="put" title="PUT / SHORT">
                          <TextareaField
                            label="Entry Conditions"
                            value={row.putEntryConditions}
                            className="min-h-[150px]"
                            onChange={(putEntryConditions) => onUpdateWatchlistRow(row.id, { putEntryConditions })}
                          />
                          <p className="text-xs text-slate-400">Include entry conditions, confirmation, and invalidation.</p>
                        </DailyScenarioPanel>
                      </div>

                      <div>
                        <TextField label="TradingView Link" value={row.chartLink} onChange={(chartLink) => onUpdateWatchlistRow(row.id, { chartLink })} />
                        {row.chartLink ? <a className="mt-2 inline-block text-xs font-semibold text-emerald-300" href={row.chartLink} target="_blank" rel="noreferrer">Open TradingView</a> : null}
                      </div>

                      {hasLegacyDetails ? (
                        <details className="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
                          <summary className="cursor-pointer text-sm font-semibold text-slate-300">Legacy Details</summary>
                          <div className="mt-4 grid gap-4 md:grid-cols-2">
                            {row.riskPlan.trim() ? <TextareaField label="Risk Plan" value={row.riskPlan} onChange={(riskPlan) => onUpdateWatchlistRow(row.id, { riskPlan })} /> : null}
                            {row.screenshotLink.trim() ? <TextField label="Screenshot Link" value={row.screenshotLink} onChange={(screenshotLink) => onUpdateWatchlistRow(row.id, { screenshotLink })} /> : null}
                            {row.triggerEntryPlan.trim() ? <TextareaField label="Trigger / Entry Plan" value={row.triggerEntryPlan} onChange={(triggerEntryPlan) => onUpdateWatchlistRow(row.id, { triggerEntryPlan })} /> : null}
                            {row.invalidationLevel.trim() ? <TextField label="Invalidation Level" value={row.invalidationLevel} onChange={(invalidationLevel) => onUpdateWatchlistRow(row.id, { invalidationLevel })} /> : null}
                            {row.notes.trim() ? <TextareaField label="Additional Notes" value={row.notes} onChange={(notes) => onUpdateWatchlistRow(row.id, { notes })} /> : null}
                          </div>
                        </details>
                      ) : null}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        ) : (
          <div className="mt-5 rounded-3xl border border-dashed border-white/10 p-8 text-center text-sm text-slate-400">
            No watchlist assets yet. Add the first asset to build this week&apos;s plan.
          </div>
        )}
      </section>

      <WeeklyPlanCollapsibleSection
        title="Weekly News & Catalysts"
        description="Track key events and your outlook for the selected week."
      >
        <div className="grid gap-5 md:grid-cols-2">
          <TextareaField label="High-Impact Events" value={weeklyPlan.highImpactEvents} onChange={(highImpactEvents) => onUpdate({ highImpactEvents })} />
          <TextareaField label="Earnings to Watch" value={weeklyPlan.earningsToWatch} onChange={(earningsToWatch) => onUpdate({ earningsToWatch })} />
          <div className="md:col-span-2">
            <TextareaField label="Market Outlook" value={weeklyPlan.marketOutlook} className="min-h-[150px]" onChange={(marketOutlook) => onUpdate({ marketOutlook })} />
          </div>
          <div className="md:col-span-2">
            <label className="label">Weekly Bias</label>
            <select className="field" value={weeklyPlan.weeklyBias} onChange={(event) => onUpdate({ weeklyBias: event.target.value as WeeklyPlanBias })}>
              {planBiasOptions.map((bias) => <option key={bias} value={bias}>{bias}</option>)}
            </select>
          </div>
        </div>
        {hasLegacyNews ? (
          <details className="mt-5 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
            <summary className="cursor-pointer text-sm font-semibold text-slate-300">Legacy Details</summary>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {weeklyPlan.marketThemes.trim() ? <TextareaField label="Market Themes" value={weeklyPlan.marketThemes} onChange={(marketThemes) => onUpdate({ marketThemes })} /> : null}
              {weeklyPlan.bullishCatalysts.trim() ? <TextareaField label="Bullish Catalysts" value={weeklyPlan.bullishCatalysts} onChange={(bullishCatalysts) => onUpdate({ bullishCatalysts })} /> : null}
              {weeklyPlan.bearishCatalysts.trim() ? <TextareaField label="Bearish Catalysts" value={weeklyPlan.bearishCatalysts} onChange={(bearishCatalysts) => onUpdate({ bearishCatalysts })} /> : null}
              {weeklyPlan.weeklyNotes.trim() ? <TextareaField label="Weekly Notes" value={weeklyPlan.weeklyNotes} onChange={(weeklyNotes) => onUpdate({ weeklyNotes })} /> : null}
            </div>
          </details>
        ) : null}
      </WeeklyPlanCollapsibleSection>

      <WeeklyPlanCollapsibleSection
        title="Trading Plan"
        description="Set clear goals, risk limits, and rules before the week begins."
      >
        <div className="grid gap-5 md:grid-cols-2">
          <TextField label="Main Weekly Goal" value={weeklyPlan.mainGoal} onChange={(mainGoal) => onUpdate({ mainGoal })} />
          <TextField label="Psychology Focus" value={weeklyPlan.psychologyFocus} onChange={(psychologyFocus) => onUpdate({ psychologyFocus })} />
          <TextField label="Max Weekly Risk" value={weeklyPlan.maxWeeklyRisk} onChange={(maxWeeklyRisk) => onUpdate({ maxWeeklyRisk })} />
          <TextField label="Daily Max Loss" value={weeklyPlan.dailyMaxLoss} onChange={(dailyMaxLoss) => onUpdate({ dailyMaxLoss })} />
          <div className="md:col-span-2">
            <TextareaField label="Trading Rules & Allowed Setups" value={weeklyPlan.tradingRulesAndSetups} className="min-h-[150px]" onChange={(tradingRulesAndSetups) => onUpdate({ tradingRulesAndSetups })} />
          </div>
          <div className="md:col-span-2">
            <TextareaField label="When Should I Stop Trading?" value={weeklyPlan.stopTradingConditions} className="min-h-[150px]" onChange={(stopTradingConditions) => onUpdate({ stopTradingConditions })} />
          </div>
        </div>
        {hasLegacyPlan ? (
          <details className="mt-5 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
            <summary className="cursor-pointer text-sm font-semibold text-slate-300">Legacy Details</summary>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {weeklyPlan.rulesForWeek.trim() ? <TextareaField label="Rules for the Week" value={weeklyPlan.rulesForWeek} onChange={(rulesForWeek) => onUpdate({ rulesForWeek })} /> : null}
              {weeklyPlan.allowedSetups.trim() ? <TextareaField label="Allowed Setups" value={weeklyPlan.allowedSetups} onChange={(allowedSetups) => onUpdate({ allowedSetups })} /> : null}
              {weeklyPlan.setupsToAvoid.trim() ? <TextareaField label="Setups to Avoid" value={weeklyPlan.setupsToAvoid} onChange={(setupsToAvoid) => onUpdate({ setupsToAvoid })} /> : null}
            </div>
          </details>
        ) : null}
      </WeeklyPlanCollapsibleSection>
    </div>
  );
}

function PlanSummaryItem({ label, value, preserveValue = false }: { label: string; value: string; preserveValue?: boolean }) {
  return (
    <div className="panel flex min-h-28 flex-col justify-between p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">{label}</p>
      <p className="mt-3 text-base font-semibold text-slate-100" data-i18n-skip={preserveValue ? "" : undefined}>{value}</p>
    </div>
  );
}
