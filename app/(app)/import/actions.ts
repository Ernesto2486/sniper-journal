"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getAuthState } from "@/lib/data";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { zonedDateKey, zonedTimeKey } from "@/lib/timezone";
import type { Market, TradingAccount } from "@/lib/types";

const MARKETS = new Set(["Forex", "Futures", "Stocks", "Options", "Crypto"]);
const DIRECTIONS = new Set(["Long", "Short"]);

type ImportColumnKey =
  | "date"
  | "time"
  | "market"
  | "instrument"
  | "direction"
  | "entryPrice"
  | "exitPrice"
  | "stopLoss"
  | "takeProfit"
  | "size"
  | "fees"
  | "resultUsd"
  | "account"
  | "setup"
  | "notes";

type ImportTradeRow = Record<string, string>;

type ImportRequest = {
  rows: ImportTradeRow[];
  mapping: Partial<Record<ImportColumnKey, string>>;
  fallbackAccountId: string;
  createMissingAccounts: boolean;
};

type ImportFailure = {
  rowNumber: number;
  reason: string;
};

type ImportSkip = {
  matchingTradeId: string | null;
  rowNumber: number;
  reason: string;
};

type ImportDiagnostic = {
  comparisonFields: Record<string, string>;
  comparisonMethod: string;
  matchingTradeId: string | null;
  reason: string;
  rowNumber: number;
  status: "duplicate" | "failed" | "imported";
};

function cell(row: ImportTradeRow, key?: string) {
  return key ? String(row[key] ?? "").trim() : "";
}

function normalizeHeader(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function rawCell(row: ImportTradeRow, aliases: string[]) {
  const normalizedAliases = new Set(aliases.map(normalizeHeader));
  const entry = Object.entries(row).find(([key]) => normalizedAliases.has(normalizeHeader(key)));
  return String(entry?.[1] ?? "").trim();
}

function numberFrom(value: string) {
  const cleaned = value.replace(/[$,%\s,]/g, "").replace(/^\((.*)\)$/, "-$1");
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : NaN;
}

function parseCsvTimestampParts(value: string) {
  const trimmed = value.trim();
  const monthFirst = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2}|\d{4})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  const yearFirst = trimmed.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?/);

  const match = monthFirst ?? yearFirst;
  if (!match) {
    return null;
  }

  const isMonthFirst = Boolean(monthFirst);
  const yearValue = isMonthFirst ? match[3] : match[1];
  const year = yearValue.length === 2 ? `20${yearValue}` : yearValue;
  const month = isMonthFirst ? match[1] : match[2];
  const day = isMonthFirst ? match[2] : match[3];
  let hour = Number(match[4]);
  const minute = match[5];
  const second = match[6] ?? "00";
  const meridiem = isMonthFirst ? match[7]?.toUpperCase() : undefined;

  if (meridiem === "PM" && hour < 12) hour += 12;
  if (meridiem === "AM" && hour === 12) hour = 0;

  const yearNumber = Number(year);
  const monthNumber = Number(month);
  const dayNumber = Number(day);
  const minuteNumber = Number(minute);
  const secondNumber = Number(second);
  const daysInMonth = new Date(Date.UTC(yearNumber, monthNumber, 0)).getUTCDate();
  if (
    monthNumber < 1 ||
    monthNumber > 12 ||
    dayNumber < 1 ||
    dayNumber > daysInMonth ||
    hour < 0 ||
    hour > 23 ||
    minuteNumber < 0 ||
    minuteNumber > 59 ||
    secondNumber < 0 ||
    secondNumber > 59
  ) {
    return null;
  }

  return {
    date: `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`,
    time: `${String(hour).padStart(2, "0")}:${minute}:${second}`
  };
}

function normalizeDate(value: string) {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }

  const yearFirst = trimmed.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  if (yearFirst) {
    return `${yearFirst[1]}-${yearFirst[2].padStart(2, "0")}-${yearFirst[3].padStart(2, "0")}`;
  }

  const monthFirst = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2}|\d{4})$/);
  if (monthFirst) {
    const year = monthFirst[3].length === 2 ? `20${monthFirst[3]}` : monthFirst[3];
    return `${year}-${monthFirst[1].padStart(2, "0")}-${monthFirst[2].padStart(2, "0")}`;
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return "";
  }

  return zonedDateKey(parsed);
}

function normalizeTime(value: string) {
  const trimmed = value.trim();
  if (!trimmed) {
    return "09:30";
  }

  const match = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
  if (!match) {
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? "09:30" : zonedTimeKey(parsed);
  }

  let hour = Number(match[1]);
  const minute = match[2];
  const meridiem = match[3]?.toUpperCase();

  if (meridiem === "PM" && hour < 12) hour += 12;
  if (meridiem === "AM" && hour === 12) hour = 0;

  return `${String(hour).padStart(2, "0")}:${minute}`;
}

function normalizeMarket(value: string): Market {
  const lower = value.toLowerCase();
  if (lower.includes("future")) return "Futures";
  if (lower.includes("forex") || lower.includes("fx")) return "Forex";
  if (lower.includes("option")) return "Options";
  if (lower.includes("crypto")) return "Crypto";
  if (lower.includes("stock") || lower.includes("equity")) return "Stocks";
  return MARKETS.has(value) ? value as Market : "Stocks";
}

function normalizeDirection(value: string, resultUsd: number, entryPrice: number, exitPrice: number) {
  const lower = value.toLowerCase();
  if (["short", "sell", "sold", "s"].includes(lower)) return "Short";
  if (["long", "buy", "bought", "l"].includes(lower)) return "Long";
  if (DIRECTIONS.has(value)) return value;

  if (Number.isFinite(resultUsd) && Number.isFinite(entryPrice) && Number.isFinite(exitPrice) && entryPrice !== exitPrice) {
    const longPnlMatches = Math.sign(exitPrice - entryPrice) === Math.sign(resultUsd);
    return longPnlMatches ? "Long" : "Short";
  }

  return "Long";
}

function optionalNumber(value: string, fallback: number) {
  if (!value.trim()) {
    return fallback;
  }

  const parsed = numberFrom(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function duplicateKey(values: {
  date: string;
  time: string;
  instrument: string;
  direction: string;
  size: number;
  entryPrice: number;
  exitPrice: number;
  resultUsd: number;
}) {
  return [
    values.date,
    values.time.slice(0, 5),
    values.instrument.trim().toUpperCase(),
    values.direction,
    values.size.toFixed(4),
    values.entryPrice.toFixed(4),
    values.exitPrice.toFixed(4),
    values.resultUsd.toFixed(2)
  ].join("|");
}

function tradovateDuplicateComparison(values: {
  userId: string;
  accountId: string | null;
  row: ImportTradeRow;
  instrument: string;
  size: number;
  entryPrice: number;
  exitPrice: number;
  resultUsd: number;
}) {
  const buyFillId = rawCell(values.row, ["buyFillId"]);
  const sellFillId = rawCell(values.row, ["sellFillId"]);
  const boughtTimestamp = rawCell(values.row, ["boughtTimestamp"]);
  const soldTimestamp = rawCell(values.row, ["soldTimestamp"]);
  const buyPrice = rawCell(values.row, ["buyPrice"]) || String(values.entryPrice);
  const sellPrice = rawCell(values.row, ["sellPrice"]) || String(values.exitPrice);
  const qty = rawCell(values.row, ["qty", "quantity"]) || String(values.size);
  const pnl = rawCell(values.row, ["pnl", "p/l", "netPnl"]) || String(values.resultUsd);
  const isTradovate = Boolean(buyFillId || sellFillId || boughtTimestamp || soldTimestamp);
  const boughtTimestampParts = parseCsvTimestampParts(boughtTimestamp);
  const soldTimestampParts = parseCsvTimestampParts(soldTimestamp);
  const canonicalBoughtTimestamp = boughtTimestampParts
    ? `${boughtTimestampParts.date} ${boughtTimestampParts.time}`
    : boughtTimestamp;
  const canonicalSoldTimestamp = soldTimestampParts
    ? `${soldTimestampParts.date} ${soldTimestampParts.time}`
    : soldTimestamp;

  if (!isTradovate) {
    return null;
  }

  if (buyFillId && sellFillId) {
    const comparisonFields = { buyFillId, sellFillId };
    return {
      comparisonFields,
      comparisonMethod: "Tradovate fill IDs",
      key: ["tradovate-fill", buyFillId, sellFillId].join("|")
    };
  }

  const comparisonFields = {
    userId: values.userId,
    accountId: values.accountId ?? "unassigned",
    symbol: values.instrument.trim().toUpperCase(),
    boughtTimestamp: canonicalBoughtTimestamp,
    soldTimestamp: canonicalSoldTimestamp,
    qty: numberFrom(qty).toFixed(4),
    buyPrice: numberFrom(buyPrice).toFixed(4),
    sellPrice: numberFrom(sellPrice).toFixed(4),
    pnl: numberFrom(pnl).toFixed(2)
  };
  return {
    comparisonFields,
    comparisonMethod: "Tradovate execution fallback",
    key: ["tradovate-fallback", ...Object.values(comparisonFields)].join("|")
  };
}

function importKeyTag(key: string) {
  return `import-key:${createHash("sha256").update(key).digest("hex")}`;
}

function mapAccount(row: Record<string, unknown>): TradingAccount {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    accountName: String(row.account_name),
    broker: String(row.broker ?? ""),
    accountType: String(row.account_type ?? ""),
    startingBalance: Number(row.starting_balance ?? 0),
    currentBalance: Number(row.current_balance ?? 0),
    isActive: Boolean(row.is_active),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at ?? row.created_at)
  };
}

export async function importTradesAction(request: ImportRequest) {
  if (!hasSupabaseEnv()) {
    return { ok: false, message: "Connect Supabase to import trades.", totalRows: request.rows.length, importedRows: 0, skippedDuplicates: 0, failedRows: request.rows.length, failures: [] as ImportFailure[], skippedRows: [] as ImportSkip[], diagnostics: [] as ImportDiagnostic[] };
  }

  const auth = await getAuthState();
  const supabase = await createClient();
  if (!supabase || !auth.user) {
    return { ok: false, message: "Sign in to import trades.", totalRows: request.rows.length, importedRows: 0, skippedDuplicates: 0, failedRows: request.rows.length, failures: [] as ImportFailure[], skippedRows: [] as ImportSkip[], diagnostics: [] as ImportDiagnostic[] };
  }

  const { data: accountRows } = await supabase
    .from("trading_accounts")
    .select("*")
    .eq("user_id", auth.user.id);

  const accounts = new Map<string, TradingAccount>();
  const accountsByName = new Map<string, TradingAccount>();
  for (const row of accountRows ?? []) {
    const account = mapAccount(row as Record<string, unknown>);
    accounts.set(account.id, account);
    accountsByName.set(account.accountName.trim().toLowerCase(), account);
  }

  let fallbackAccount = accounts.get(request.fallbackAccountId) ?? [...accounts.values()].find((account) => account.isActive) ?? [...accounts.values()][0];
  if (!fallbackAccount) {
    const { data: created } = await supabase
      .from("trading_accounts")
      .insert({ user_id: auth.user.id, account_name: "Main Account", is_active: true })
      .select("*")
      .single();

    if (created) {
      fallbackAccount = mapAccount(created as Record<string, unknown>);
      accounts.set(fallbackAccount.id, fallbackAccount);
      accountsByName.set(fallbackAccount.accountName.toLowerCase(), fallbackAccount);
    }
  }

  const { data: existingRows } = await supabase
    .from("trades")
    .select("id,date,time,instrument,direction,size,entry_price,exit_price,result_usd,setup_tags")
    .eq("user_id", auth.user.id);

  const existingLegacyMatches = new Map<string, string[]>();
  const existingImportKeys = new Map<string, string>();
  for (const row of existingRows ?? []) {
    const legacyKey = duplicateKey({
      date: String(row.date),
      time: String(row.time),
      instrument: String(row.instrument),
      direction: String(row.direction),
      size: Number(row.size),
      entryPrice: Number(row.entry_price),
      exitPrice: Number(row.exit_price),
      resultUsd: Number(row.result_usd)
    });
    existingLegacyMatches.set(legacyKey, [...(existingLegacyMatches.get(legacyKey) ?? []), String(row.id)]);
    if (Array.isArray(row.setup_tags)) {
      row.setup_tags
        .map(String)
        .filter((tag) => tag.startsWith("import-key:"))
        .forEach((tag) => existingImportKeys.set(tag, String(row.id)));
    }
  }

  const failures: ImportFailure[] = [];
  const skippedRows: ImportSkip[] = [];
  const diagnostics: ImportDiagnostic[] = [];
  const inserts: Array<Record<string, unknown>> = [];
  const pendingImportDiagnostics: ImportDiagnostic[] = [];
  const pendingImportKeys = new Map<string, number>();
  const pendingLegacyKeys = new Map<string, number>();
  let skippedDuplicates = 0;

  for (const [index, row] of request.rows.entries()) {
    const rowNumber = index + 2;
    const boughtTimestamp = rawCell(row, ["boughtTimestamp"]);
    const soldTimestamp = rawCell(row, ["soldTimestamp"]);
    const isTradovateRow = Boolean(
      rawCell(row, ["buyFillId"]) ||
      rawCell(row, ["sellFillId"]) ||
      boughtTimestamp ||
      soldTimestamp
    );
    const mappedDateValue = cell(row, request.mapping.date);
    const mappedTimeValue = cell(row, request.mapping.time);
    const literalTradeTimestamp = isTradovateRow
      ? parseCsvTimestampParts(mappedDateValue) ?? parseCsvTimestampParts(mappedTimeValue) ?? parseCsvTimestampParts(boughtTimestamp) ?? parseCsvTimestampParts(soldTimestamp)
      : null;
    const date = literalTradeTimestamp?.date ?? normalizeDate(mappedDateValue);
    const time = literalTradeTimestamp?.time ?? normalizeTime(mappedTimeValue);
    const instrument = cell(row, request.mapping.instrument).toUpperCase();
    const market = normalizeMarket(cell(row, request.mapping.market));
    const entryPrice = numberFrom(cell(row, request.mapping.entryPrice));
    const exitPrice = numberFrom(cell(row, request.mapping.exitPrice));
    const size = numberFrom(cell(row, request.mapping.size));
    const fees = optionalNumber(cell(row, request.mapping.fees), 0);
    const resultUsd = numberFrom(cell(row, request.mapping.resultUsd));
    const direction = normalizeDirection(cell(row, request.mapping.direction), resultUsd, entryPrice, exitPrice);
    const stopLoss = optionalNumber(cell(row, request.mapping.stopLoss), entryPrice);
    const takeProfit = optionalNumber(cell(row, request.mapping.takeProfit), exitPrice);
    const setup = cell(row, request.mapping.setup) || "Imported";
    const notes = cell(row, request.mapping.notes);

    if (!date || !time || !instrument || !Number.isFinite(entryPrice) || !Number.isFinite(exitPrice) || !Number.isFinite(size) || !Number.isFinite(resultUsd)) {
      failures.push({ rowNumber, reason: "Missing or invalid required trade fields." });
      diagnostics.push({
        comparisonFields: {},
        comparisonMethod: "Validation",
        matchingTradeId: null,
        reason: "Missing or invalid required trade fields.",
        rowNumber,
        status: "failed"
      });
      continue;
    }

    let accountId = fallbackAccount?.id ?? null;
    const accountName = cell(row, request.mapping.account);
    if (accountName) {
      const normalizedName = accountName.toLowerCase();
      const existingAccount = accountsByName.get(normalizedName);
      if (existingAccount) {
        accountId = existingAccount.id;
      } else if (request.createMissingAccounts) {
        const { data: created, error } = await supabase
          .from("trading_accounts")
          .insert({ user_id: auth.user.id, account_name: accountName, is_active: true })
          .select("*")
          .single();

        if (error || !created) {
          failures.push({ rowNumber, reason: `Could not create account ${accountName}.` });
          continue;
        }

        const createdAccount = mapAccount(created as Record<string, unknown>);
        accounts.set(createdAccount.id, createdAccount);
        accountsByName.set(normalizedName, createdAccount);
        accountId = createdAccount.id;
      }
    }

    const legacyKey = duplicateKey({ date, time, instrument, direction, size, entryPrice, exitPrice, resultUsd });
    const tradovateComparison = tradovateDuplicateComparison({
      userId: auth.user.id,
      accountId,
      row,
      instrument,
      size,
      entryPrice,
      exitPrice,
      resultUsd
    });
    const persistedImportKey = tradovateComparison ? importKeyTag(tradovateComparison.key) : null;
    const matchingImportTradeId = persistedImportKey ? existingImportKeys.get(persistedImportKey) ?? null : null;
    const matchingLegacyTradeIds = existingLegacyMatches.get(legacyKey) ?? [];
    const legacyComparisonFields = {
      date,
      timeToMinute: time.slice(0, 5),
      symbol: instrument,
      direction,
      qty: size.toFixed(4),
      entryPrice: entryPrice.toFixed(4),
      exitPrice: exitPrice.toFixed(4),
      pnl: resultUsd.toFixed(2)
    };

    if (tradovateComparison && persistedImportKey && matchingImportTradeId) {
      skippedDuplicates += 1;
      const reason = `Exact ${tradovateComparison.comparisonMethod} key matches database trade ${matchingImportTradeId}.`;
      skippedRows.push({ matchingTradeId: matchingImportTradeId, rowNumber, reason });
      diagnostics.push({
        comparisonFields: tradovateComparison.comparisonFields,
        comparisonMethod: tradovateComparison.comparisonMethod,
        matchingTradeId: matchingImportTradeId,
        reason,
        rowNumber,
        status: "duplicate"
      });
      continue;
    }

    if (tradovateComparison && persistedImportKey && pendingImportKeys.has(persistedImportKey)) {
      skippedDuplicates += 1;
      const matchingRowNumber = pendingImportKeys.get(persistedImportKey);
      const reason = `Exact ${tradovateComparison.comparisonMethod} key matches CSV row ${matchingRowNumber}; no database trade exists yet.`;
      skippedRows.push({ matchingTradeId: null, rowNumber, reason });
      diagnostics.push({
        comparisonFields: tradovateComparison.comparisonFields,
        comparisonMethod: tradovateComparison.comparisonMethod,
        matchingTradeId: null,
        reason,
        rowNumber,
        status: "duplicate"
      });
      continue;
    }

    if (!persistedImportKey && matchingLegacyTradeIds.length > 0) {
      const matchingTradeId = matchingLegacyTradeIds.shift() ?? null;
      skippedDuplicates += 1;
      const reason = `Legacy composite key matches database trade ${matchingTradeId}.`;
      skippedRows.push({ matchingTradeId, rowNumber, reason });
      diagnostics.push({
        comparisonFields: legacyComparisonFields,
        comparisonMethod: "Legacy composite key",
        matchingTradeId,
        reason,
        rowNumber,
        status: "duplicate"
      });
      continue;
    }

    if (!persistedImportKey && pendingLegacyKeys.has(legacyKey)) {
      skippedDuplicates += 1;
      const matchingRowNumber = pendingLegacyKeys.get(legacyKey);
      const reason = `Legacy composite key matches CSV row ${matchingRowNumber}; no database trade exists yet.`;
      skippedRows.push({ matchingTradeId: null, rowNumber, reason });
      diagnostics.push({
        comparisonFields: legacyComparisonFields,
        comparisonMethod: "Legacy composite key",
        matchingTradeId: null,
        reason,
        rowNumber,
        status: "duplicate"
      });
      continue;
    }

    const resultPercent = entryPrice && size ? (resultUsd / Math.abs(entryPrice * size)) * 100 : 0;
    inserts.push({
      user_id: auth.user.id,
      trading_account_id: accountId,
      date,
      time,
      market,
      instrument,
      setup,
      direction,
      entry_price: entryPrice,
      exit_price: exitPrice,
      stop_loss: stopLoss,
      take_profit: takeProfit,
      size,
      fees,
      result_usd: resultUsd,
      result_percent: resultPercent,
      notes,
      followed_plan: true,
      revenge_trade: false,
      fomo: false,
      overtrading: false,
      respect_stop_loss: true,
      pre_emotion: "",
      during_emotion: "",
      post_emotion: "",
      mistake: "",
      lesson: "",
      discipline_score: 7,
      setup_tags: persistedImportKey ? ["imported", "tradovate", persistedImportKey] : ["imported"],
      screenshot_url: null
    });
    pendingImportDiagnostics.push({
      comparisonFields: tradovateComparison?.comparisonFields ?? legacyComparisonFields,
      comparisonMethod: tradovateComparison?.comparisonMethod ?? "Legacy composite key",
      matchingTradeId: null,
      reason: tradovateComparison
        ? "No exact Tradovate key match found; row imported."
        : "No legacy composite key match found; row imported.",
      rowNumber,
      status: "imported"
    });
    if (persistedImportKey) {
      pendingImportKeys.set(persistedImportKey, rowNumber);
    } else {
      pendingLegacyKeys.set(legacyKey, rowNumber);
    }
  }

  diagnostics
    .filter((diagnostic) => diagnostic.status === "duplicate")
    .forEach((diagnostic) => console.info("[Import duplicate diagnostic]", JSON.stringify(diagnostic)));

  if (inserts.length) {
    const { data: insertedRows, error } = await supabase.from("trades").insert(inserts).select("id");
    if (error) {
      return { ok: false, message: error.message, totalRows: request.rows.length, importedRows: 0, skippedDuplicates, failedRows: request.rows.length - skippedDuplicates, failures, skippedRows, diagnostics };
    }
    diagnostics.push(...pendingImportDiagnostics.map((diagnostic, index) => ({
      ...diagnostic,
      matchingTradeId: insertedRows?.[index]?.id ? String(insertedRows[index].id) : null
    })));
  }

  revalidatePath("/dashboard");
  revalidatePath("/trades");
  revalidatePath("/analytics");
  revalidatePath("/calendar");
  revalidatePath("/journal");
  revalidatePath("/accounts");
  revalidatePath("/import");

  return {
    ok: true,
    message: "Import complete",
    totalRows: request.rows.length,
    importedRows: inserts.length,
    skippedDuplicates,
    failedRows: failures.length,
    failures,
    skippedRows,
    diagnostics
  };
}

