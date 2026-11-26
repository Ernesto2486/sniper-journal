import Link from "next/link";
import { Download } from "lucide-react";
import { buildDashboardAnalytics } from "@/lib/analytics";
import { getPaginatedTrades, getSetups, getTradingAccounts } from "@/lib/data";
import { TradeTable } from "@/components/trade-table";
import { MARKETS, type TradeFilters } from "@/lib/types";

const pageSizes = [15, 25, 50, 100] as const;

function pageHref(params: Record<string, string | undefined>, page: number, pageSize: number) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value && key !== "page" && key !== "pageSize" && key !== "error" && key !== "message") {
      query.set(key, value);
    }
  });
  query.set("page", String(page));
  query.set("pageSize", String(pageSize));
  return `/trades?${query.toString()}`;
}

export default async function TradesPage({
  searchParams
}: {
  searchParams: Promise<{
    from?: string;
    to?: string;
    market?: string;
    setup?: string;
    account?: string;
    direction?: string;
    search?: string;
    result?: "win" | "loss" | "all";
    page?: string;
    pageSize?: string;
    error?: string;
    message?: string;
  }>;
}) {
  const params = await searchParams;
  const requestedPage = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const requestedPageSize = Number.parseInt(params.pageSize ?? "15", 10);
  const pageSize = pageSizes.includes(requestedPageSize as (typeof pageSizes)[number]) ? requestedPageSize : 15;
  const filters: TradeFilters = params;
  const [accounts, setups, firstResult] = await Promise.all([
    getTradingAccounts(),
    getSetups(),
    getPaginatedTrades(filters, requestedPage, pageSize)
  ]);
  const totalPages = Math.max(1, Math.ceil(firstResult.total / pageSize));
  const currentPage = Math.min(requestedPage, totalPages);
  const result = currentPage === requestedPage
    ? firstResult
    : await getPaginatedTrades(filters, currentPage, pageSize);
  const analytics = buildDashboardAnalytics(result.trades);
  const setupOptions = [...new Set([
    ...setups.map((setup) => setup.setupName),
    ...result.trades.map((trade) => trade.setup),
    ...(params.setup && params.setup !== "all" ? [params.setup] : [])
  ])].sort();
  const hrefParams = { ...params, error: undefined, message: undefined };

  return (
    <div className="space-y-6">
      <section className="panel p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-emerald-300">Trade history</p>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight">Every trade, fully reviewable.</h1>
            <p className="mt-3 text-slate-400">Filter by account, date, market, setup, or outcome, then jump straight into edit mode.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/trades/export" className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-5 py-3 text-sm font-semibold text-white">
              <Download className="h-4 w-4" />
              Export CSV
            </Link>
            <Link href="/trades/new" className="rounded-full bg-emerald-400 px-5 py-3 text-sm font-semibold text-slate-950">
              Log trade
            </Link>
          </div>
        </div>

        {params.error ? <div className="mt-5 rounded-2xl border border-rose-300/25 bg-rose-400/10 px-4 py-3 text-sm text-rose-100">{params.error}</div> : null}
        {params.message ? <div className="mt-5 rounded-2xl border border-emerald-300/20 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-100">{params.message}</div> : null}

        <form className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-6">
          <div><label className="label">From</label><input className="field" type="date" name="from" defaultValue={params.from} /></div>
          <div><label className="label">To</label><input className="field" type="date" name="to" defaultValue={params.to} /></div>
          <div>
            <label className="label">Account</label>
            <select className="field" name="account" defaultValue={params.account ?? "all"}>
              <option value="all">All Accounts</option>
              {accounts.map((account) => <option key={account.id} value={account.id} data-i18n-skip>{account.accountName}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Market</label>
            <select className="field" name="market" defaultValue={params.market ?? "all"}>
              <option value="all">All markets</option>
              {MARKETS.map((market) => <option key={market}>{market}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Setup</label>
            <select className="field" name="setup" defaultValue={params.setup ?? "all"}>
              <option value="all">All setups</option>
              {setupOptions.map((setup) => <option key={setup} value={setup} data-i18n-skip>{setup}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Result</label>
            <select className="field" name="result" defaultValue={params.result ?? "all"}>
              <option value="all">All trades</option>
              <option value="win">Wins</option>
              <option value="loss">Losses</option>
            </select>
          </div>
          <div>
            <label className="label">Direction</label>
            <select className="field" name="direction" defaultValue={params.direction ?? "all"}>
              <option value="all">All directions</option>
              <option value="Long">Long</option>
              <option value="Short">Short</option>
            </select>
          </div>
          <div className="xl:col-span-3">
            <label className="label">Search</label>
            <input className="field" type="search" name="search" placeholder="Instrument, setup, or notes" defaultValue={params.search} />
          </div>
          <input type="hidden" name="pageSize" value={pageSize} />
          <div className="xl:col-span-2 flex flex-wrap items-end gap-3">
            <button className="rounded-full bg-emerald-400 px-5 py-3 text-sm font-semibold text-slate-950">Apply filters</button>
            <Link href="/trades" className="rounded-full border border-white/10 bg-white/5 px-5 py-3 text-sm font-semibold text-white">Reset</Link>
          </div>
        </form>
      </section>

      <section className="grid gap-4 md:grid-cols-4">
        <div className="panel p-5"><p className="label">Filtered Trades</p><p className="text-3xl font-semibold">{result.total}</p></div>
        <div className="panel p-5"><p className="label">Page Win Rate</p><p className="text-3xl font-semibold">{analytics.summary.winRate.toFixed(2)}%</p></div>
        <div className="panel p-5"><p className="label">Page Net P/L</p><p className={`text-3xl font-semibold tabular-nums ${analytics.summary.netPnl >= 0 ? "text-profit" : "text-loss"}`}>{analytics.summary.netPnl.toFixed(2)} USD</p></div>
        <div className="panel p-5"><p className="label">Page Average RR</p><p className="text-3xl font-semibold">{analytics.summary.averageRr.toFixed(2)}R</p></div>
      </section>

      <section className="panel p-0">
        <TradeTable trades={result.trades} />
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 px-5 py-4">
          <form className="flex items-center gap-3">
            {Object.entries(hrefParams).map(([key, value]) =>
              value && key !== "page" && key !== "pageSize"
                ? <input key={key} type="hidden" name={key} value={value} />
                : null
            )}
            <label className="label mb-0" htmlFor="pageSize">Trades per page</label>
            <select id="pageSize" className="field w-auto py-2" name="pageSize" defaultValue={pageSize}>
              {pageSizes.map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
            <button className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-white">Apply</button>
          </form>
          <nav className="flex items-center gap-3" aria-label="Trade history pagination">
            {currentPage > 1 ? (
              <Link href={pageHref(hrefParams, currentPage - 1, pageSize)} className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-white">Previous</Link>
            ) : (
              <span className="cursor-not-allowed rounded-full border border-white/5 bg-white/[0.02] px-4 py-2 text-sm font-semibold text-slate-500">Previous</span>
            )}
            <span className="text-sm font-semibold text-slate-300">Page {currentPage} of {totalPages}</span>
            {currentPage < totalPages ? (
              <Link href={pageHref(hrefParams, currentPage + 1, pageSize)} className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-white">Next</Link>
            ) : (
              <span className="cursor-not-allowed rounded-full border border-white/5 bg-white/[0.02] px-4 py-2 text-sm font-semibold text-slate-500">Next</span>
            )}
          </nav>
        </div>
      </section>
    </div>
  );
}
