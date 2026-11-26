"use client";

import { useMemo, useState } from "react";
import { PerformanceBarChart } from "@/components/performance-bar-chart";
import { useLanguage } from "@/components/language-provider";
import { translateExact } from "@/lib/i18n";
import type { EdgePerformancePoint } from "@/lib/types";
import { cn, formatCurrency } from "@/lib/utils";

type SortKey = "label" | "trades" | "winRate" | "pnl" | "averageRr" | "profitFactor" | "averageWinner" | "averageLoser";

const columns: Array<{ key: SortKey; label: string }> = [
  { key: "label", label: "Setup" },
  { key: "trades", label: "Trades" },
  { key: "winRate", label: "Win Rate" },
  { key: "pnl", label: "Net P/L" },
  { key: "averageRr", label: "Avg RR" },
  { key: "profitFactor", label: "Profit Factor" },
  { key: "averageWinner", label: "Avg Winner" },
  { key: "averageLoser", label: "Avg Loser" }
];

export function SetupPerformanceSection({ rows }: { rows: EdgePerformancePoint[] }) {
  const { language } = useLanguage();
  const [sortKey, setSortKey] = useState<SortKey>("pnl");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc");
  const bestSetup = rows[0] ?? null;
  const worstSetup = rows.length ? [...rows].sort((left, right) => left.pnl - right.pnl)[0] : null;
  const mostTradedSetup = rows.length ? [...rows].sort((left, right) => right.trades - left.trades || right.pnl - left.pnl)[0] : null;
  const sortedRows = useMemo(() => [...rows].sort((left, right) => {
    const leftValue = left[sortKey];
    const rightValue = right[sortKey];
    const comparison = typeof leftValue === "string"
      ? leftValue.localeCompare(String(rightValue))
      : leftValue - Number(rightValue);
    return sortDirection === "asc" ? comparison : -comparison;
  }), [rows, sortDirection, sortKey]);

  function handleSort(key: SortKey) {
    if (key === sortKey) {
      setSortDirection((current) => current === "asc" ? "desc" : "asc");
      return;
    }
    setSortKey(key);
    setSortDirection(key === "label" ? "asc" : "desc");
  }

  return (
    <section className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-3">
        <SetupHighlightCard title="Best Setup" setup={bestSetup} tone="profit" />
        <SetupHighlightCard title="Worst Setup" setup={worstSetup} tone="loss" />
        <SetupHighlightCard title="Most Traded Setup" setup={mostTradedSetup} />
      </div>

      <section className="panel p-5">
        <div className="mb-5">
          <h2 className="text-xl font-semibold tracking-tight">Performance by Setup</h2>
          <p className="mt-2 text-sm text-slate-400">Setup P/L ranked by the actual playbooks you traded.</p>
        </div>
        <div data-i18n-skip>
          <PerformanceBarChart data={rows.map((item) => ({
            label: item.isUnspecified ? translateExact(item.label, language) : item.label,
            value: item.pnl,
            trades: item.trades,
            winRate: item.winRate
          }))} color="var(--theme-chart-teal)" />
        </div>
      </section>

      <section className="panel p-6">
        <h2 className="text-xl font-semibold tracking-tight">Setup Performance Details</h2>
        <div className="mt-5 overflow-x-auto rounded-3xl border border-white/10">
          <table className="min-w-full divide-y divide-white/10 text-sm">
            <thead className="bg-white/5 text-left text-xs uppercase tracking-[0.18em] text-slate-400">
              <tr>
                {columns.map((column) => (
                  <th key={column.key} className="whitespace-nowrap px-4 py-4">
                    <button type="button" className="font-semibold transition hover:text-white" onClick={() => handleSort(column.key)}>
                      {column.label}{sortKey === column.key ? ` ${sortDirection.toUpperCase()}` : ""}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 bg-slate-950/40">
              {sortedRows.length ? sortedRows.map((row) => (
                <tr key={row.label}>
                  <td className="whitespace-nowrap px-4 py-4 font-medium" data-i18n-skip={!row.isUnspecified ? "" : undefined}>{row.label}</td>
                  <td className="px-4 py-4">{row.trades}</td>
                  <td className="px-4 py-4">{row.winRate.toFixed(2)}%</td>
                  <td className={cn("px-4 py-4 font-semibold tabular-nums", row.pnl >= 0 ? "text-profit" : "text-loss")}>{formatCurrency(row.pnl)}</td>
                  <td className="px-4 py-4">{row.averageRr.toFixed(2)}R</td>
                  <td className="px-4 py-4">{row.profitFactor.toFixed(2)}</td>
                  <td className="px-4 py-4 text-profit tabular-nums">{formatCurrency(row.averageWinner)}</td>
                  <td className="px-4 py-4 text-loss tabular-nums">{formatCurrency(row.averageLoser)}</td>
                </tr>
              )) : (
                <tr><td className="px-4 py-6 text-slate-400" colSpan={8}>No setup trades match the selected filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  );
}

function SetupHighlightCard({ title, setup, tone = "neutral" }: { title: string; setup: EdgePerformancePoint | null; tone?: "profit" | "loss" | "neutral" }) {
  const { language } = useLanguage();
  const label = setup?.label ?? "No data";
  return (
    <article className={cn(
      "panel p-5",
      tone === "profit" && "border-emerald-300/20",
      tone === "loss" && "border-rose-300/20"
    )}>
      <p className="label">{title}</p>
      <p className="mt-2 text-2xl font-semibold" data-i18n-skip={setup && !setup.isUnspecified ? "" : undefined}>{setup?.isUnspecified ? translateExact(label, language) : label}</p>
      <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <Metric label="Trades" value={setup?.trades.toString() ?? "0"} />
        <Metric label="Win Rate" value={`${setup?.winRate.toFixed(2) ?? "0.00"}%`} />
        <Metric label="Net P/L" value={formatCurrency(setup?.pnl ?? 0)} tone={(setup?.pnl ?? 0) >= 0 ? "profit" : "loss"} />
        <Metric label="Avg RR" value={`${setup?.averageRr.toFixed(2) ?? "0.00"}R`} />
        <Metric label="Profit Factor" value={setup?.profitFactor.toFixed(2) ?? "0.00"} />
      </div>
    </article>
  );
}

function Metric({ label, value, tone = "neutral" }: { label: string; value: string; tone?: "profit" | "loss" | "neutral" }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
      <p className="text-xs uppercase tracking-[0.16em] text-slate-500">{label}</p>
      <p className={cn("mt-1 font-semibold tabular-nums", tone === "profit" && "text-profit", tone === "loss" && "text-loss")}>{value}</p>
    </div>
  );
}
