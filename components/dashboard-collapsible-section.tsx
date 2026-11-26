"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export function DashboardCollapsibleSection({
  title,
  description,
  children,
  className,
  badge
}: {
  title: string;
  description: string;
  children: ReactNode;
  className?: string;
  badge?: ReactNode;
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  const controlsId = `dashboard-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-fields`;

  return (
    <section className={cn("panel self-start p-5", className)}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
          <p className="mt-2 text-sm text-slate-400">{description}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {badge}
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-sm font-semibold text-slate-200 transition hover:border-emerald-400/30 hover:bg-emerald-400/10"
            aria-expanded={isExpanded}
            aria-controls={controlsId}
            onClick={() => setIsExpanded((expanded) => !expanded)}
          >
            {isExpanded ? "Collapse" : "Expand"}
            <ChevronDown className={cn("h-4 w-4 transition-transform", isExpanded && "rotate-180")} />
          </button>
        </div>
      </div>

      {isExpanded ? (
        <div id={controlsId} className="mt-5">
          {children}
        </div>
      ) : null}
    </section>
  );
}
