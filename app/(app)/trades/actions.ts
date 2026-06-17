"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { getAuthState, getDefaultTradingAccount } from "@/lib/data";
import { calculateTradeResult } from "@/lib/trade-calculations";
import type { Direction, Market, OptionType } from "@/lib/types";
import { toBoolean, toNumber, toOptionalString, toStringValue } from "@/lib/utils";

function buildTradePayload(formData: FormData) {
  const market = toStringValue(formData.get("market")) as Market;
  const direction = toStringValue(formData.get("direction")) as Direction;
  const optionType = toStringValue(formData.get("option_type")) as OptionType;
  const entryPrice = toNumber(formData.get("entry_price"));
  const exitPrice = toNumber(formData.get("exit_price"));
  const size = toNumber(formData.get("size"));
  const fees = toNumber(formData.get("fees"));
  const result = calculateTradeResult({
    market,
    direction,
    entryPrice,
    exitPrice,
    size,
    fees
  });

  return {
    trading_account_id: toOptionalString(formData.get("trading_account_id")),
    date: toStringValue(formData.get("date")),
    time: toStringValue(formData.get("time")),
    market,
    instrument: toStringValue(formData.get("instrument")),
    setup: toStringValue(formData.get("setup")),
    direction,
    option_type: market === "Options" && (optionType === "Call" || optionType === "Put") ? optionType : null,
    execution_timeframe: toStringValue(formData.get("execution_timeframe")),
    entry_price: entryPrice,
    exit_price: exitPrice,
    stop_loss: toNumber(formData.get("stop_loss")),
    take_profit: toNumber(formData.get("take_profit")),
    size,
    fees,
    result_usd: Number(result.resultUsd.toFixed(2)),
    result_percent: Number(result.resultPercent.toFixed(2)),
    notes: toStringValue(formData.get("notes")),
    followed_plan: toBoolean(formData.get("followed_plan")),
    revenge_trade: toBoolean(formData.get("revenge_trade")),
    fomo: toBoolean(formData.get("fomo")),
    overtrading: toBoolean(formData.get("overtrading")),
    respect_stop_loss: toBoolean(formData.get("respect_stop_loss")),
    pre_emotion: toStringValue(formData.get("pre_emotion")),
    during_emotion: toStringValue(formData.get("during_emotion")),
    post_emotion: toStringValue(formData.get("post_emotion")),
    entry_reason: toStringValue(formData.get("entry_reason")),
    exit_reason: toStringValue(formData.get("exit_reason")),
    target_reason: toStringValue(formData.get("target_reason")),
    market_context: toStringValue(formData.get("market_context")),
    mistake: toStringValue(formData.get("mistake")),
    lesson: toStringValue(formData.get("lesson")),
    discipline_score: Math.min(10, Math.max(1, toNumber(formData.get("discipline_score"), 7))),
    setup_tags: toStringValue(formData.get("setup_tags"))
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean),
    screenshot_url: toOptionalString(formData.get("screenshot_url"))
  };
}

function refreshScreens() {
  revalidatePath("/dashboard");
  revalidatePath("/trades");
  revalidatePath("/analytics");
  revalidatePath("/calendar");
  revalidatePath("/journal");
  revalidatePath("/accounts");
}

export async function createTradeAction(formData: FormData) {
  if (!hasSupabaseEnv()) {
    redirect("/trades?error=Connect Supabase to save trades");
  }

  const auth = await getAuthState();
  const supabase = await createClient();
  if (!supabase || !auth.user) {
    redirect("/login");
  }

  const payload = buildTradePayload(formData);
  const defaultAccount = payload.trading_account_id ? null : await getDefaultTradingAccount();
  const { error } = await supabase.from("trades").insert({
    user_id: auth.user.id,
    ...payload,
    trading_account_id: payload.trading_account_id ?? defaultAccount?.id ?? null
  });

  if (error) {
    redirect(`/trades/new?error=${encodeURIComponent(error.message)}`);
  }

  refreshScreens();
  redirect("/trades?message=Trade created");
}

export async function updateTradeAction(id: string, formData: FormData) {
  if (!hasSupabaseEnv()) {
    redirect("/trades?error=Connect Supabase to edit trades");
  }

  const auth = await getAuthState();
  const supabase = await createClient();
  if (!supabase || !auth.user) {
    redirect("/login");
  }

  const payload = buildTradePayload(formData);
  const { data: existingTrade } = await supabase
    .from("trades")
    .select("setup_tags")
    .eq("id", id)
    .eq("user_id", auth.user.id)
    .maybeSingle();
  const internalImportTags = Array.isArray(existingTrade?.setup_tags)
    ? existingTrade.setup_tags.map(String).filter((tag) => tag.startsWith("import-key:"))
    : [];
  const { error } = await supabase
    .from("trades")
    .update({ ...payload, setup_tags: [...payload.setup_tags, ...internalImportTags] })
    .eq("id", id)
    .eq("user_id", auth.user.id);

  if (error) {
    redirect(`/trades/${id}?error=${encodeURIComponent(error.message)}`);
  }

  refreshScreens();
  redirect(`/trades/${id}?message=Trade updated`);
}

export async function deleteTradeAction(id: string) {
  if (!hasSupabaseEnv()) {
    redirect("/trades?error=Connect Supabase to delete trades");
  }

  const auth = await getAuthState();
  const supabase = await createClient();
  if (!supabase || !auth.user) {
    redirect("/login");
  }

  await supabase.from("trades").delete().eq("id", id).eq("user_id", auth.user.id);
  refreshScreens();
  redirect("/trades?message=Trade deleted");
}

export async function signOutAction() {
  const supabase = await createClient();
  if (supabase) {
    await supabase.auth.signOut();
  }

  redirect("/login");
}
