import { LogOut } from "lucide-react";
import { signOutAction } from "@/app/(app)/trades/actions";
import { ThemeToggle } from "@/components/theme-toggle";
import { LanguageSelector } from "@/components/language-selector";
import { SidebarNavigation } from "@/components/sidebar-navigation";

export function AppSidebar({
  firstName,
  isDemo
}: {
  firstName: string;
  isDemo: boolean;
}) {
  return (
    <aside className="panel sticky top-6 flex h-fit flex-col gap-6 p-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.32em] text-emerald-300/80">Sniper Journal</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">Trade with data, not emotion.</h1>
        <p className="mt-3 text-sm text-slate-400">
          {isDemo ? "Demo mode active. Connect Supabase to save live data." : <span data-i18n-skip>{firstName}</span>}
        </p>
      </div>

      <SidebarNavigation />

      <div className="space-y-3">
        <LanguageSelector />
        <ThemeToggle />
      </div>


      {!isDemo ? (
        <form action={signOutAction}>
          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm font-semibold text-slate-100 transition hover:bg-white/10"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </form>
      ) : null}
    </aside>
  );
}




