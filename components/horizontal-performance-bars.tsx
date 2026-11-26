"use client";

import { cn, formatCurrency } from "@/lib/utils";

export type HorizontalPerformanceItem = {
  label: string;
  value: number;
  details?: string;
};

function signedCurrency(value: number) {
  if (value > 0) return `+${formatCurrency(value)}`;
  if (value < 0) return `-${formatCurrency(Math.abs(value))}`;
  return formatCurrency(0);
}

export function HorizontalPerformanceBars({
  items,
  emptyMessage
}: {
  items: HorizontalPerformanceItem[];
  emptyMessage: string;
}) {
  if (!items.length) {
    return (
      <div className="rounded-2xl border border-white/10 bg-slate-950/50 p-6 text-sm text-slate-400">
        {emptyMessage}
      </div>
    );
  }

  const maxAbsoluteValue = Math.max(...items.map((item) => Math.abs(item.value)), 0);

  return (
    <div className="grid gap-3">
      {items.map((item) => {
        const width = maxAbsoluteValue > 0 ? (Math.abs(item.value) / maxAbsoluteValue) * 100 : 0;
        const tone = item.value > 0 ? "positive" : item.value < 0 ? "negative" : "neutral";

        return (
          <div
            key={item.label}
            className="grid gap-2 rounded-2xl border border-white/10 bg-slate-950/50 p-3 sm:grid-cols-[minmax(140px,0.28fr)_minmax(0,1fr)_auto]"
          >
            <div className="min-w-0">
              <p className="truncate font-semibold text-slate-100" title={item.label} data-i18n-skip>{item.label}</p>
              {item.details ? <p className="mt-1 text-xs text-slate-400">{item.details}</p> : null}
            </div>
            <div className="flex h-3 self-center overflow-hidden rounded-full bg-white/[0.06]" aria-label={`${item.label}: ${signedCurrency(item.value)}`}>
              <div
                className={cn(
                  "h-full rounded-full transition-[width]",
                  tone === "positive" && "bg-[#10D9A0]",
                  tone === "negative" && "bg-[#F87171]",
                  tone === "neutral" && "bg-slate-500"
                )}
                style={{ width: `${width}%` }}
              />
            </div>
            <p
              className={cn(
                "min-w-28 text-right text-sm font-semibold tabular-nums sm:text-base",
                tone === "positive" && "text-[#10D9A0]",
                tone === "negative" && "text-[#F87171]",
                tone === "neutral" && "text-slate-300"
              )}
            >
              {signedCurrency(item.value)}
            </p>
          </div>
        );
      })}
    </div>
  );
}
