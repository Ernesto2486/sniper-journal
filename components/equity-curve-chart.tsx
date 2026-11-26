"use client";

import { useMemo } from "react";
import { format, parseISO } from "date-fns";
import { es as spanishLocale } from "date-fns/locale";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { chartTooltipStyles } from "@/components/chart-tooltip-styles";
import { useLanguage } from "@/components/language-provider";
import type { EquityPoint } from "@/lib/types";
import { formatCurrency } from "@/lib/utils";

export function EquityCurveChart({ data }: { data: EquityPoint[] }) {
  const { language } = useLanguage();
  const chartData = useMemo(() => data.map((point) => ({
    ...point,
    label: `${format(parseISO(point.dateKey), language === "es" ? "d MMM" : "MMM d", language === "es" ? { locale: spanishLocale } : {})} ${point.instrument}`
  })), [data, language]);

  return (
    <div className="h-80 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData}>
          <defs>
            <linearGradient id="equityFill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="5%" stopColor="#2dd4a6" stopOpacity={0.45} />
              <stop offset="95%" stopColor="#2dd4a6" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="rgba(148,163,184,0.12)" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: "#94a3b8", fontSize: 12 }} minTickGap={30} tickLine={false} axisLine={false} />
          <YAxis tick={{ fill: "#94a3b8", fontSize: 12 }} tickFormatter={(value) => formatCurrency(value)} tickLine={false} axisLine={false} width={90} />
          <Tooltip
            {...chartTooltipStyles}
            formatter={(value: number) => formatCurrency(value)}
          />
          <Area type="monotone" dataKey="cumulativePnl" stroke="#2dd4a6" strokeWidth={3} fill="url(#equityFill)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
