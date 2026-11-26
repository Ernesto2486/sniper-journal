"use client";

import { Globe } from "lucide-react";
import { useLanguage } from "@/components/language-provider";

export function LanguageSelector({ compact = false }: { compact?: boolean }) {
  const { language, setLanguage } = useLanguage();

  if (compact) {
    return (
      <div className="fixed right-4 top-4 z-50 flex items-center gap-1 rounded-full border border-white/10 bg-slate-950/90 p-1 shadow-xl backdrop-blur">
        <Globe className="ml-2 h-4 w-4 text-emerald-300" aria-hidden="true" />
        {(["en", "es"] as const).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={language === option}
            aria-label={option === "en" ? "Switch language to English" : "Switch language to Spanish"}
            onClick={() => setLanguage(option)}
            className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
              language === option
                ? "bg-emerald-400 text-slate-950"
                : "text-slate-300 hover:bg-white/10"
            }`}
          >
            {option.toUpperCase()}
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
      <span className="flex items-center gap-2 text-sm font-semibold text-slate-200">
        <Globe className="h-4 w-4 text-emerald-300" />
        Language
      </span>
      <div className="flex items-center gap-1" role="group" aria-label="Language">
        {(["en", "es"] as const).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={language === option}
            onClick={() => setLanguage(option)}
            className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
              language === option
                ? "bg-emerald-400 text-slate-950"
                : "text-slate-300 hover:bg-white/10"
            }`}
          >
            {option.toUpperCase()}
          </button>
        ))}
      </div>
    </div>
  );
}
