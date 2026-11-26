"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, BookMarked, BookOpenText, CalendarDays, LayoutDashboard, PlusCircle, Table2, UploadCloud, WalletCards } from "lucide-react";

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/accounts", label: "Accounts", icon: WalletCards },
  { href: "/trades", label: "Trade History", icon: Table2 },
  { href: "/trades/new", label: "New Trade", icon: PlusCircle },
  { href: "/setups", label: "Setups", icon: BookMarked },
  { href: "/import", label: "Import Trades", icon: UploadCloud },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/journal", label: "Journal", icon: BookOpenText }
];

export function SidebarNavigation() {
  const pathname = usePathname();

  return (
    <nav className="space-y-2">
      {navItems.map(({ href, label, icon: Icon }) => {
        const isActive = href === "/trades"
          ? pathname === href || (pathname.startsWith("/trades/") && pathname !== "/trades/new")
          : pathname === href || pathname.startsWith(`${href}/`);

        return (
          <Link
            key={href}
            href={href}
            aria-current={isActive ? "page" : undefined}
            className="flex items-center gap-3 rounded-2xl border border-white/5 bg-white/[0.03] px-4 py-3 text-sm text-slate-200 transition hover:border-emerald-400/30 hover:bg-emerald-400/10"
          >
            <Icon className="h-4 w-4 text-emerald-300" />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
