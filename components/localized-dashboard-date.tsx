"use client";

import { useLanguage } from "@/components/language-provider";
import { translateExact } from "@/lib/i18n";

export function LocalizedDashboardGreeting({ greeting, name }: { greeting: string; name: string }) {
  const { language } = useLanguage();

  return <>{translateExact(greeting, language)}{name ? <>, <span data-i18n-skip>{name}</span></> : null}</>;
}

export function LocalizedDashboardDate({ date, timeZone }: { date: string; timeZone: string }) {
  const { language } = useLanguage();
  const locale = language === "es" ? "es-ES" : "en-US";
  const formattedDate = new Intl.DateTimeFormat(locale, {
    timeZone,
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric"
  }).format(new Date(date));

  return <>{formattedDate}</>;
}

export function LocalizedCalendarDate({ dateKey, format }: { dateKey: string; format: "month" | "short" | "weekday" }) {
  const { language } = useLanguage();
  const locale = language === "es" ? "es-ES" : "en-US";
  const date = new Date(`${dateKey.slice(0, 10)}T12:00:00.000Z`);
  const options: Intl.DateTimeFormatOptions = format === "month"
    ? { month: "long", year: "numeric" }
    : format === "short"
      ? { month: "short", day: "numeric" }
      : { weekday: "short" };

  return <>{new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(date)}</>;
}
