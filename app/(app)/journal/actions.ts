"use server";

import { revalidatePath } from "next/cache";
import { getAuthState } from "@/lib/data";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import type { DailyEndOfDayReflection, DailyJournalRecord, DailyJournalWatchlistRow, DailyPreparationChecklist, WeeklyPlanRecord, WeeklyPlanWatchlistRow, WeeklyReviewRecord } from "@/lib/types";

type SaveJournalInput = Omit<DailyJournalRecord, "id" | "userId">;
type SaveWeeklyReviewInput = Omit<WeeklyReviewRecord, "id" | "userId">;
type SaveWeeklyPlanInput = Omit<WeeklyPlanRecord, "id" | "userId">;

function normalizeDailyBias(value: unknown): DailyJournalWatchlistRow["bias"] {
  return value === "Bullish" || value === "Bearish" || value === "Range" || value === "Neutral" ? value : "Neutral";
}

function normalizeDailyFlow(value: unknown): DailyJournalWatchlistRow["fourHourFlow"] {
  return value === "Bullish" || value === "Bearish" || value === "Range" || value === "Transition" ? value : "Range";
}

function normalizeEmaCloud(value: unknown): DailyJournalWatchlistRow["priceVsEmaCloud"] {
  return value === "Above" || value === "Below" || value === "Inside" ? value : "Inside";
}

function normalizeDailyChecklist(value: unknown): DailyJournalWatchlistRow["callChecklist"] {
  const item = typeof value === "object" && value !== null ? value as Partial<DailyJournalWatchlistRow["callChecklist"]> : {};
  return {
    contextPermits: Boolean(item.contextPermits),
    levelTested: Boolean(item.levelTested),
    levelReclaimed: Boolean(item.levelReclaimed),
    lowVolumeRetest: Boolean(item.lowVolumeRetest),
    confirmationCandle: Boolean(item.confirmationCandle),
    emaCloudAligned: Boolean(item.emaCloudAligned),
    entryTrigger: Boolean(item.entryTrigger),
    twoRAvailable: Boolean(item.twoRAvailable)
  };
}

function normalizePreparationChecklist(value: unknown): DailyPreparationChecklist {
  const item = typeof value === "object" && value !== null ? value as Partial<DailyPreparationChecklist> : {};
  return {
    directionalBias: Boolean(item.directionalBias),
    keyLevelsIdentified: Boolean(item.keyLevelsIdentified),
    setupKnown: Boolean(item.setupKnown),
    riskAndLimitsDefined: Boolean(item.riskAndLimitsDefined),
    emotionallyReady: Boolean(item.emotionallyReady)
  };
}

function normalizeEndOfDayReflection(value: unknown): DailyEndOfDayReflection {
  const item = typeof value === "object" && value !== null ? value as Partial<DailyEndOfDayReflection> : {};
  return {
    whatWentWell: String(item.whatWentWell ?? ""),
    whatCouldImprove: String(item.whatCouldImprove ?? ""),
    lessonForTomorrow: String(item.lessonForTomorrow ?? "")
  };
}

function normalizeDailyWatchlistRow(row: unknown): DailyJournalWatchlistRow {
  const item = typeof row === "object" && row !== null ? row as Partial<DailyJournalWatchlistRow> : {};
  const legacyRiskPlan = String(item.riskPlan ?? "");
  const legacyTriggerPlan = String(item.triggerEntryPlan ?? "");
  const legacyInvalidation = String(item.invalidationLevel ?? "");
  const legacyNotes = String(item.notes ?? "");
  const legacyAdditionalNotes = String(item.additionalNotes ?? "");

  return {
    id: String(item.id || crypto.randomUUID()),
    symbol: String(item.symbol ?? ""),
    bias: normalizeDailyBias(item.bias),
    keyLevels: String(item.keyLevels ?? ""),
    mainSetup: String(item.mainSetup ?? ""),
    chartLink: String(item.chartLink ?? ""),
    fourHourFlow: normalizeDailyFlow(item.fourHourFlow),
    oneHourStructure: normalizeDailyFlow(item.oneHourStructure),
    priceVsEmaCloud: normalizeEmaCloud(item.priceVsEmaCloud),
    pdh: String(item.pdh ?? ""),
    pdl: String(item.pdl ?? ""),
    dailyOpen: String(item.dailyOpen ?? ""),
    premarketHigh: String(item.premarketHigh ?? ""),
    premarketLow: String(item.premarketLow ?? ""),
    relevantSupport: String(item.relevantSupport ?? ""),
    relevantResistance: String(item.relevantResistance ?? ""),
    contextNotes: String(item.contextNotes ?? legacyNotes),
    callSupportReclaimLevel: String(item.callSupportReclaimLevel ?? ""),
    callEntryTrigger: String(item.callEntryTrigger ?? legacyTriggerPlan),
    callFirstResistanceTarget: String(item.callFirstResistanceTarget ?? ""),
    callTechnicalInvalidation: String(item.callTechnicalInvalidation ?? legacyInvalidation),
    callPlanNotes: String(item.callPlanNotes ?? ""),
    callEntryPrice: String(item.callEntryPrice ?? ""),
    callStopPrice: String(item.callStopPrice ?? ""),
    callFirstTargetPrice: String(item.callFirstTargetPrice ?? ""),
    callChecklist: normalizeDailyChecklist(item.callChecklist),
    putResistanceRejectionLevel: String(item.putResistanceRejectionLevel ?? ""),
    putEntryTrigger: String(item.putEntryTrigger ?? legacyTriggerPlan),
    putFirstSupportTarget: String(item.putFirstSupportTarget ?? ""),
    putTechnicalInvalidation: String(item.putTechnicalInvalidation ?? legacyInvalidation),
    putPlanNotes: String(item.putPlanNotes ?? ""),
    putEntryPrice: String(item.putEntryPrice ?? ""),
    putStopPrice: String(item.putStopPrice ?? ""),
    putFirstTargetPrice: String(item.putFirstTargetPrice ?? ""),
    putChecklist: normalizeDailyChecklist(item.putChecklist),
    maximumRisk: String(item.maximumRisk ?? legacyRiskPlan),
    maximumTrades: String(item.maximumTrades ?? "3"),
    stopAfterConsecutiveLosses: String(item.stopAfterConsecutiveLosses ?? "2"),
    minimumRr: String(item.minimumRr ?? "2.0"),
    riskPlan: legacyRiskPlan,
    triggerEntryPlan: legacyTriggerPlan,
    invalidationLevel: legacyInvalidation,
    notes: legacyNotes,
    additionalNotes: legacyAdditionalNotes
  };
}

function mapDailyJournal(row: Record<string, unknown>): DailyJournalRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    accountId: row.account_id ? String(row.account_id) : null,
    journalDate: String(row.journal_date),
    mood: String(row.mood ?? ""),
    sleepHours: row.sleep_hours === null || row.sleep_hours === undefined ? "" : String(row.sleep_hours),
    marketConditions: String(row.market_conditions ?? "Trending") as DailyJournalRecord["marketConditions"],
    notes: String(row.notes ?? ""),
    checklist: (row.checklist ?? {}) as DailyJournalRecord["checklist"],
    checklistScore: Number(row.checklist_score ?? 0),
    tradeStatus: String(row.trade_status ?? "NO TRADE") as DailyJournalRecord["tradeStatus"],
    preparationChecklist: normalizePreparationChecklist(row.preparation_checklist),
    endOfDayReflection: normalizeEndOfDayReflection(row.end_of_day_reflection),
    dailyDisciplineScore: row.daily_discipline_score === null || row.daily_discipline_score === undefined
      ? null
      : Number(row.daily_discipline_score),
    attachments: Array.isArray(row.attachments) ? row.attachments as DailyJournalRecord["attachments"] : [],
    dailyWatchlist: Array.isArray(row.daily_watchlist) ? row.daily_watchlist.map(normalizeDailyWatchlistRow) : [],
    todaysFocus: Array.isArray(row.todays_focus) ? row.todays_focus.map(String) : [],
    playbooks: Array.isArray(row.playbooks) ? row.playbooks.map(String) : []
  };
}

export async function loadJournalAction(journalDate: string, accountId: string | null = null): Promise<DailyJournalRecord | null> {
  if (!hasSupabaseEnv()) {
    return null;
  }

  const auth = await getAuthState();
  const supabase = await createClient();

  if (!supabase || !auth.user) {
    return null;
  }

  let query = supabase
    .from("daily_journal")
    .select("*")
    .eq("user_id", auth.user.id)
    .eq("journal_date", journalDate);

  query = accountId ? query.eq("account_id", accountId) : query.is("account_id", null);
  const { data } = await query.maybeSingle();

  return data ? mapDailyJournal(data as Record<string, unknown>) : null;
}

export async function saveJournalAction(input: SaveJournalInput) {
  if (!hasSupabaseEnv()) {
    return { ok: false, message: "Connect Supabase to save daily journal entries." };
  }

  const auth = await getAuthState();
  const supabase = await createClient();

  if (!supabase || !auth.user) {
    return { ok: false, message: "Sign in to save daily journal entries." };
  }

  const payload = {
    user_id: auth.user.id,
    account_id: input.accountId,
    journal_date: input.journalDate,
    mood: input.mood,
    sleep_hours: input.sleepHours === "" ? null : Number(input.sleepHours),
    market_conditions: input.marketConditions,
    notes: input.notes,
    checklist: input.checklist,
    checklist_score: input.checklistScore,
    trade_status: input.tradeStatus,
    preparation_checklist: input.preparationChecklist,
    end_of_day_reflection: input.endOfDayReflection,
    daily_discipline_score: input.dailyDisciplineScore,
    attachments: input.attachments,
    daily_watchlist: input.dailyWatchlist,
    todays_focus: input.todaysFocus,
    playbooks: input.playbooks
  };

  let existingQuery = supabase
    .from("daily_journal")
    .select("id")
    .eq("user_id", auth.user.id)
    .eq("journal_date", input.journalDate);

  existingQuery = input.accountId ? existingQuery.eq("account_id", input.accountId) : existingQuery.is("account_id", null);
  const { data: existing } = await existingQuery.maybeSingle();

  const { error } = existing?.id
    ? await supabase.from("daily_journal").update(payload).eq("id", existing.id)
    : await supabase.from("daily_journal").insert(payload);

  if (error) {
    return { ok: false, message: error.message };
  }

  revalidatePath("/journal");
  return { ok: true, message: "Saved" };
}

function mapWeeklyReview(row: Record<string, unknown>): WeeklyReviewRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    accountId: row.account_id ? String(row.account_id) : null,
    weekStartDate: String(row.week_start_date),
    bestTrade: String(row.best_trade ?? ""),
    worstTrade: String(row.worst_trade ?? ""),
    bestSetup: String(row.best_setup ?? ""),
    worstMistake: String(row.worst_mistake ?? ""),
    emotionalState: String(row.emotional_state ?? ""),
    disciplineGrade: String(row.discipline_grade ?? ""),
    executionGrade: String(row.execution_grade ?? ""),
    whatWorked: String(row.what_worked ?? ""),
    whatFailed: String(row.what_failed ?? ""),
    needsImprovement: String(row.needs_improvement ?? ""),
    followedPlan: String(row.followed_plan ?? ""),
    forcedTrades: String(row.forced_trades ?? ""),
    improveNextWeek: String(row.improve_next_week ?? "")
  };
}

export async function loadWeeklyReviewAction(weekStartDate: string, accountId: string | null): Promise<WeeklyReviewRecord | null> {
  if (!hasSupabaseEnv()) {
    return null;
  }

  const auth = await getAuthState();
  const supabase = await createClient();

  if (!supabase || !auth.user) {
    return null;
  }

  let query = supabase
    .from("weekly_reviews")
    .select("*")
    .eq("user_id", auth.user.id)
    .eq("week_start_date", weekStartDate);

  query = accountId ? query.eq("account_id", accountId) : query.is("account_id", null);
  const { data } = await query.maybeSingle();

  return data ? mapWeeklyReview(data as Record<string, unknown>) : null;
}

export async function saveWeeklyReviewAction(input: SaveWeeklyReviewInput) {
  if (!hasSupabaseEnv()) {
    return { ok: false, message: "Connect Supabase to save weekly reviews." };
  }

  const auth = await getAuthState();
  const supabase = await createClient();

  if (!supabase || !auth.user) {
    return { ok: false, message: "Sign in to save weekly reviews." };
  }

  const payload = {
    user_id: auth.user.id,
    account_id: input.accountId,
    week_start_date: input.weekStartDate,
    best_trade: input.bestTrade,
    worst_trade: input.worstTrade,
    best_setup: input.bestSetup,
    worst_mistake: input.worstMistake,
    emotional_state: input.emotionalState,
    discipline_grade: input.disciplineGrade,
    execution_grade: input.executionGrade,
    what_worked: input.whatWorked,
    what_failed: input.whatFailed,
    needs_improvement: input.needsImprovement,
    followed_plan: input.followedPlan,
    forced_trades: input.forcedTrades,
    improve_next_week: input.improveNextWeek
  };

  let existingQuery = supabase
    .from("weekly_reviews")
    .select("id")
    .eq("user_id", auth.user.id)
    .eq("week_start_date", input.weekStartDate);

  existingQuery = input.accountId ? existingQuery.eq("account_id", input.accountId) : existingQuery.is("account_id", null);
  const { data: existing } = await existingQuery.maybeSingle();

  const { error } = existing?.id
    ? await supabase.from("weekly_reviews").update(payload).eq("id", existing.id)
    : await supabase.from("weekly_reviews").insert(payload);

  if (error) {
    return { ok: false, message: error.message };
  }

  revalidatePath("/journal");
  return { ok: true, message: "Saved" };
}
function normalizeWatchlistRow(row: unknown): WeeklyPlanWatchlistRow {
  const item = typeof row === "object" && row !== null ? row as Partial<WeeklyPlanWatchlistRow> : {};
  return {
    id: String(item.id || crypto.randomUUID()),
    symbol: String(item.symbol ?? ""),
    bias: item.bias === "Bullish" || item.bias === "Bearish" || item.bias === "Range" || item.bias === "Neutral" ? item.bias : "Neutral",
    keyLevels: String(item.keyLevels ?? ""),
    mainSetup: String(item.mainSetup ?? ""),
    riskPlan: String(item.riskPlan ?? ""),
    notes: String(item.notes ?? ""),
    chartLink: String(item.chartLink ?? ""),
    screenshotLink: String(item.screenshotLink ?? ""),
    tradeIdea: String(item.tradeIdea ?? ""),
    invalidationLevel: String(item.invalidationLevel ?? ""),
    triggerEntryPlan: String(item.triggerEntryPlan ?? ""),
    callEntryConditions: String(item.callEntryConditions ?? ""),
    putEntryConditions: String(item.putEntryConditions ?? "")
  };
}
function mapWeeklyPlan(row: Record<string, unknown>): WeeklyPlanRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    accountId: row.account_id ? String(row.account_id) : null,
    weekStartDate: String(row.week_start_date),
    mainGoal: String(row.main_goal ?? ""),
    maxWeeklyRisk: String(row.max_weekly_risk ?? ""),
    dailyMaxLoss: String(row.daily_max_loss ?? ""),
    psychologyFocus: String(row.psychology_focus ?? ""),
    tradingRulesAndSetups: String(row.trading_rules_and_setups ?? ""),
    marketOutlook: String(row.market_outlook ?? ""),
    rulesForWeek: String(row.rules_for_week ?? ""),
    allowedSetups: String(row.allowed_setups ?? ""),
    setupsToAvoid: String(row.setups_to_avoid ?? ""),
    stopTradingConditions: String(row.stop_trading_conditions ?? ""),
    highImpactEvents: String(row.high_impact_events ?? ""),
    earningsToWatch: String(row.earnings_to_watch ?? ""),
    marketThemes: String(row.market_themes ?? ""),
    bullishCatalysts: String(row.bullish_catalysts ?? ""),
    bearishCatalysts: String(row.bearish_catalysts ?? ""),
    weeklyBias: row.weekly_bias === "Bullish" || row.weekly_bias === "Bearish" || row.weekly_bias === "Range" || row.weekly_bias === "Neutral"
      ? row.weekly_bias
      : "Neutral",
    weeklyNotes: String(row.weekly_notes ?? ""),
    watchlist: Array.isArray(row.watchlist) ? row.watchlist.map(normalizeWatchlistRow) : []
  };
}

export async function loadWeeklyPlanAction(weekStartDate: string, accountId: string | null): Promise<WeeklyPlanRecord | null> {
  if (!hasSupabaseEnv()) {
    return null;
  }

  const auth = await getAuthState();
  const supabase = await createClient();

  if (!supabase || !auth.user) {
    return null;
  }

  let query = supabase
    .from("weekly_plans")
    .select("*")
    .eq("user_id", auth.user.id)
    .eq("week_start_date", weekStartDate);

  query = accountId ? query.eq("account_id", accountId) : query.is("account_id", null);
  const { data } = await query.maybeSingle();

  return data ? mapWeeklyPlan(data as Record<string, unknown>) : null;
}

export async function saveWeeklyPlanAction(input: SaveWeeklyPlanInput) {
  if (!hasSupabaseEnv()) {
    return { ok: false, message: "Connect Supabase to save weekly plans." };
  }

  const auth = await getAuthState();
  const supabase = await createClient();

  if (!supabase || !auth.user) {
    return { ok: false, message: "Sign in to save weekly plans." };
  }

  const payload = {
    user_id: auth.user.id,
    account_id: input.accountId,
    week_start_date: input.weekStartDate,
    main_goal: input.mainGoal,
    max_weekly_risk: input.maxWeeklyRisk,
    daily_max_loss: input.dailyMaxLoss,
    psychology_focus: input.psychologyFocus,
    trading_rules_and_setups: input.tradingRulesAndSetups,
    market_outlook: input.marketOutlook,
    rules_for_week: input.rulesForWeek,
    allowed_setups: input.allowedSetups,
    setups_to_avoid: input.setupsToAvoid,
    stop_trading_conditions: input.stopTradingConditions,
    high_impact_events: input.highImpactEvents,
    earnings_to_watch: input.earningsToWatch,
    market_themes: input.marketThemes,
    bullish_catalysts: input.bullishCatalysts,
    bearish_catalysts: input.bearishCatalysts,
    weekly_bias: input.weeklyBias,
    weekly_notes: input.weeklyNotes,
    watchlist: input.watchlist
  };

  let existingQuery = supabase
    .from("weekly_plans")
    .select("id")
    .eq("user_id", auth.user.id)
    .eq("week_start_date", input.weekStartDate);

  existingQuery = input.accountId ? existingQuery.eq("account_id", input.accountId) : existingQuery.is("account_id", null);
  const { data: existing } = await existingQuery.maybeSingle();

  const { error } = existing?.id
    ? await supabase.from("weekly_plans").update(payload).eq("id", existing.id)
    : await supabase.from("weekly_plans").insert(payload);

  if (error) {
    return { ok: false, message: error.message };
  }

  revalidatePath("/journal");
  return { ok: true, message: "Saved" };
}
