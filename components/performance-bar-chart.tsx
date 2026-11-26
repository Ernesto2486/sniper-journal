"use client";

import { useMemo } from "react";
import { format, parseISO } from "date-fns";
import { es as spanishLocale } from "date-fns/locale";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { chartTooltipStyles } from "@/components/chart-tooltip-styles";
import { useLanguage } from "@/components/language-provider";
import type { PerformancePoint } from "@/lib/types";
import { formatCurrency } from "@/lib/utils";

export function PerformanceBarChart({
  data,
  color = "#38bdf8"
}: {
  data: PerformancePoint[];
  color?: string;
}) {
  const { language } = useLanguage();
  const chartData = useMemo(() => data.map((point) => {
    if (!point.dateKey || !point.datePeriod) return point;
    const date = parseISO(point.dateKey);
    const datePattern = point.datePeriod === "day"
      ? language === "es" ? "d MMM" : "MMM d"
      : point.datePeriod === "week"
        ? language === "es" ? "d MMM" : "MMM d"
        : point.datePeriod === "month"
          ? "MMM yyyy"
          : "yyyy";
    return { ...point, label: format(date, datePattern, language === "es" ? { locale: spanishLocale } : {}) };
  }), [data, language]);

  return (
    <div className="h-80 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData}>
          <CartesianGrid stroke="rgba(148,163,184,0.12)" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: "#94a3b8", fontSize: 12 }} tickLine={false} axisLine={false} />
          <YAxis tick={{ fill: "#94a3b8", fontSize: 12 }} tickFormatter={(value) => formatCurrency(value)} tickLine={false} axisLine={false} width={86} />
          <Tooltip
            {...chartTooltipStyles}
            formatter={(value: number) => formatCurrency(value)}
          />
          <Bar dataKey="value" fill={color} radius={[10, 10, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
