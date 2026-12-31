"use client";

/**
 * The latest money to actually move across all the person's accounts, drawn with the Transactions page's own table (designer,
 * 2026-12-09), so a payment reads the same here as on the page "View all" opens. Method is dropped to fit half width,
 * while Status stays visible (designer, 2026-12-31). A phone keeps the page's list, as the page does. What is still
 * waiting is counted by the task tiles above the grid, not listed here.
 *
 * Five at a time (designer, 2026-12-09), so the panels under it come up the page, with a pager to step through the
 * rest. The panel is as tall as five rows, and a short last page is padded to that height, so stepping never moves the panels below. A step loads like a fetch would: the
 * spinner over the rows it is replacing (designer, 2026-12-09), the pager held until the new page lands.
 */

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { TransactionRow, TransactionTable } from "@/components/TransactionList";
import { Button } from "@/components/ui/button";
import { AppLoader } from "@/components/ui/loader";
import { ChevronLeft, ChevronRight } from "@/components/ui/icons";
import { approvalStatusLabel, transactionHref } from "@/lib/corporate/approvals";
import type { Transaction } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import { Panel, PanelEmpty, PanelHeader } from "./panel";

const PAGE_SIZE = 5;
/** Stands in for the request a real page of transactions would make. */
const FETCH_MS = 600;

const receiptHref = (t: Transaction) => transactionHref(t, "home");
const statusLabel = (t: Transaction) =>
  t.state === "awaiting-approval" ? approvalStatusLabel(t.reference) : undefined;

function Pager({
  page,
  pages,
  total,
  busy,
  onPage,
}: {
  page: number;
  pages: number;
  total: number;
  busy: boolean;
  onPage: (page: number) => void;
}) {
  const first = page * PAGE_SIZE + 1;
  const last = Math.min(total, (page + 1) * PAGE_SIZE);
  // This is the latest few, not an archive: stepping back and forward is enough, and "View all" opens the rest.
  const steps = [
    {
      label: "Previous page",
      Icon: ChevronLeft,
      to: page - 1,
      off: page === 0,
    },
    {
      label: "Next page",
      Icon: ChevronRight,
      to: page + 1,
      off: page === pages - 1,
    },
  ];

  return (
    <nav
      aria-label="Recent transactions pages"
      className="mt-auto flex items-center justify-between gap-3 border-t border-border pt-2"
    >
      <span
        className="tabular truncate text-caption text-muted-foreground"
        aria-live="polite"
      >
        {`${first}–${last} of ${total}`}
      </span>
      <span className="flex shrink-0 items-center">
        {steps.map(({ label, Icon, to, off }) => (
          <Button
            key={label}
            variant="ghost"
            size="md"
            aria-label={label}
            title={label}
            disabled={off || busy}
            onClick={() => onPage(to)}
            className="aspect-square px-0"
          >
            <Icon size={16} aria-hidden="true" />
          </Button>
        ))}
      </span>
    </nav>
  );
}

export function RecentPanel({
  records,
  className,
}: {
  records: Transaction[];
  className?: string;
}) {
  const router = useRouter();
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const pending = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(pending.current), []);
  const goTo = (next: number) => {
    setLoading(true);
    pending.current = setTimeout(() => {
      setPage(next);
      setLoading(false);
    }, FETCH_MS);
  };
  const open = (t: Transaction) => router.push(receiptHref(t));
  const settled = records
    .filter((t) => t.state === "completed")
    .sort((a, b) =>
      `${b.date} ${b.time ?? ""}`.localeCompare(`${a.date} ${a.time ?? ""}`),
    );
  const pages = Math.max(1, Math.ceil(settled.length / PAGE_SIZE));
  const shown = settled.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  return (
    <Panel className={className}>
      <PanelHeader
        className="min-h-10"
        title="Recent Transactions"
        href="/business/transactions"
      />
      {settled.length === 0 ? (
        <PanelEmpty text="No transactions yet." />
      ) : (
        <>
          <div aria-busy={loading} className="relative flex flex-1 flex-col">
            {/* The cells' own 8px inset lines their text up with the panel title */}
            <div
              className={cn(
                // The table takes whatever height the grid gives the panel, so its rows share it rather than leaving a gap
                // above the pager. Tighter 8px cell padding lets all 5 columns (including Status) fit at half width.
                "-mx-2 hidden transition-opacity duration-hover md:block md:flex-1 [&_[data-slot=table-container]]:h-full [&_table]:h-full [&_th]:px-2 [&_td]:px-2",
                loading && "opacity-40",
              )}
            >
              <TransactionTable
                rows={shown}
                onSelect={open}
                receiptHref={receiptHref}
                statusLabel={statusLabel}
                method={false}
                minRows={pages > 1 ? PAGE_SIZE : 0}
              />
            </div>
            <div
              className={cn(
                "-mx-2 flex flex-col transition-opacity duration-hover sm:-mx-3 md:hidden",
                loading && "opacity-40",
              )}
            >
              {shown.map((t) => (
                <TransactionRow key={t.id} t={t} onSelect={open} statusLabel={statusLabel} />
              ))}
            </div>
            {loading && (
              <span className="absolute inset-0 flex items-center justify-center text-muted-foreground">
                <AppLoader size={24} />
              </span>
            )}
          </div>
          {pages > 1 && (
            <Pager
              page={page}
              pages={pages}
              total={settled.length}
              busy={loading}
              onPage={goTo}
            />
          )}
        </>
      )}
    </Panel>
  );
}
