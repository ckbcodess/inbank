"use client";

/**
 * Transaction List — Figma 1:1 Data Table layout.
 *
 * Implements:
 * - Header: "Transactions" title + "Export Transactions" button with download icon.
 * - Search: Full-width search bar with placeholder "Search by reference ID,  recipient ...."
 * - Filters: one Filters button beside the search (status, date, account, method, category), with the applied filters shown as chips.
 * - Rows: one list by default (personal). `layout="table"` (business) draws Date, To / From, Amount, Account,
 *   Method and Status as columns from `md` up, newest first; a phone keeps the list.
 * - Pagination: "Showing 1–10 of X payments" + Previous / page numbers / Next.
 */

import PageHeader from "@/components/layout/PageHeader";
import { SearchField } from "@/components/ui/search-field";
import { ListCard } from "@/components/ui/list-card";
import { Skeleton } from "skullet/react";
import { ACTIVITY_SAMPLE } from "@/lib/skeleton-samples";
import { getTransactionType, transactionRail } from "@/lib/transaction-type";
import { TransactionStatusBadge } from "@/components/StatusBadge";
import { amountStyling } from "@/lib/transaction-display";
import { TransactionMark } from "@/components/transactions/TransactionMark";
import { useMemo, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
} from "@/components/ui/icons";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AppliedFilters,
  FilterPanel,
  countActiveFilters,
  type FilterGroup,
} from "@/components/ui/filter-panel";
import { StateSwitcher } from "@/components/states/StateSwitcher";
import {
  FilteredEmptyState,
  ListErrorState,
  PartialLoadFooter,
  TrueEmptyState,
} from "@/components/states/ListStates";
import { LIST_STATE_LABEL, type ListState } from "@/lib/states";
import type { DevStateGroup } from "@/components/providers/DevStateProvider";
import {
  hydrateTransactionDev,
  setTransactionDev,
  useTransactionDev,
  type DetailMode,
} from "@/lib/transaction-dev";
import {
  findAccount,
  TRANSACTION_CATEGORIES,
  TRANSACTION_RAILS,
  type Account,
  type Transaction,
} from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import { useRefreshHandler } from "@/lib/pull-refresh";

const LIST_STATES: readonly ListState[] = [
  "loading",
  "empty",
  "filtered-empty",
  "populated",
  "partial-load",
  "error",
] as const;

type StatusFilter = "completed" | "pending" | "approval" | "returned" | "failed";
type DatePreset = "all" | "today" | "7d" | "30d" | "this-month" | "last-month" | "custom";

const STATUS_OPTIONS: readonly { readonly id: StatusFilter; readonly name: string }[] = [
  { id: "completed", name: "Completed" },
  { id: "pending", name: "Processing" },
  { id: "approval", name: "Pending Approval" },
  { id: "returned", name: "Returned" },
  { id: "failed", name: "Failed" },
] as const;

/** Which status filter a transaction falls under: the same names as its badge. */
function statusFilterOf(t: Transaction): StatusFilter | undefined {
  if (t.state === "completed") return "completed";
  if (t.state === "pending") return "pending";
  if (t.state === "awaiting-approval") return "approval";
  if (t.state === "returned" || t.state === "failed-trade") return "returned";
  if (t.state === "failed-single" || t.state === "failed-bulk") return "failed";
  return undefined; // reversed and disputed have no filter of their own
}

function formatAccountDisplay(accountId: string): string {
  const acc = findAccount(accountId);
  if (!acc) return "Current ∗∗∗5610";
  const cleanName = acc.name.replace(/\s+Account$/i, "");
  const cleanNum = acc.number.replace(/\s+/g, "");
  const last4 = cleanNum.slice(-4);
  return `${cleanName} ∗∗∗${last4}`;
}

/** The table's Account column: the number itself, which is what is checked against a statement, not the account's name. */
function accountNumberOf(accountId: string): string {
  const acc = findAccount(accountId);
  return acc ? acc.number.replace(/\s+/g, "") : formatAccountDisplay(accountId);
}

function getPaymentMethodDisplay(t: Transaction): string {
  if (t.paymentMethod === "papss") return "PAPSS Payment";
  if (t.paymentMethod === "airtime") return "Airtime";
  if (t.paymentMethod === "data") return "Data";
  if (t.paymentMethod === "wallet-to-bank") return "Wallet to Bank";
  if (t.paymentMethod === "gip") return "GhIPSS Instant Pay (GIP)";
  if (t.paymentMethod === "ach") return "Direct Credit (ACH)";
  if (t.paymentMethod === "ach-nrt") return "Near Real Time (NRT)";
  if (t.paymentMethod === "rtgs") return "RTGS High Value";
  if (t.paymentMethod === "momo") return "Mobile Money (MoMo)";
  if (t.paymentMethod === "own-account") return "Between My Accounts";
  if (t.paymentMethod === "qr") return "Scan & Pay";
  if (t.paymentMethod === "cardless") return "ATM Cash-out Code";
  if (t.paymentMethod === "card") return "Card / POS Payment";
  if (t.paymentMethod === "bill") return "Bill Payment";
  if (t.paymentMethod === "bulk") return "Bulk Upload";
  if (t.paymentMethod === "trade") return "Trade Portal";
  return t.channel || "Bank Transfer";
}

/**
 * Search by amount: "250", "GHS 1,200" or "1200.5". A whole number matches that
 * many cedis (250 finds 250.00 and 250.75); a decimal matches as typed so far.
 */
function matchesAmount(amount: number, q: string): boolean {
  const typed = q.replace(/ghs|₵|,|\s/g, "");
  if (!/^\d+(\.\d{0,2})?$/.test(typed)) return false;
  const value = Math.abs(amount);
  if (!typed.includes(".")) return Math.trunc(value) === Number(typed);
  return value.toFixed(2).startsWith(typed);
}

/** Search by date: "5 aug", "august 5", "05/08/2026", "2026-08-05". */
function matchesDate(dateStr: string, q: string): boolean {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return false;
  const typed = q.trim().replace(/\s+/g, " ");
  if (!/\d/.test(typed)) return false;
  const day = d.getDate();
  const dd = String(day).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  const short = d.toLocaleDateString("en-GB", { month: "short" }).toLowerCase();
  const long = d.toLocaleDateString("en-GB", { month: "long" }).toLowerCase();
  const forms = [
    dateStr.slice(0, 10),
    `${day} ${short} ${yyyy}`,
    `${day} ${long} ${yyyy}`,
    `${short} ${day}, ${yyyy}`,
    `${long} ${day}, ${yyyy}`,
    `${short} ${day} ${yyyy}`,
    `${long} ${day} ${yyyy}`,
    `${dd}/${mm}/${yyyy}`,
    `${day}/${Number(mm)}/${yyyy}`,
  ];
  return forms.some((f) => f.startsWith(typed));
}

function formatTableDate(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  } catch {
    return dateStr;
  }
}

function exportTransactionsCSV(txns: Transaction[]) {
  const headers = [
    "Date",
    "Recipient",
    "Account",
    "Method",
    "Amount",
    "Currency",
    "Direction",
    "Category",
    "Status",
    "Reference",
  ];
  const rows = txns.map((t) => [
    t.date,
    `"${(t.counterparty || t.description).replace(/"/g, '""')}"`,
    `"${formatAccountDisplay(t.accountId)}"`,
    `"${getPaymentMethodDisplay(t)}"`,
    t.amount.toFixed(2),
    t.currency,
    t.direction,
    `"${t.category || ""}"`,
    t.state === "completed" ? "Completed" : t.state.startsWith("failed") ? "Failed" : "Processing",
    t.reference,
  ]);
  const csvContent =
    "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute("download", `transactions_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

interface TransactionListProps {
  transactions: Transaction[];
  /** The accounts the account filter offers: the logged-in relationship's own. */
  accounts: Account[];
  /** Where "Start a transaction" goes when the list is empty. Left out, the empty list has no action. */
  startHref?: string;
  /** Where a row's receipt lives. Each surface has its own receipt page, so the list only needs to know the address. */
  receiptHref: (t: Transaction) => string;
  /** Show the 13.1 state switcher — off when embedded in a screen that owns its own. */
  showStateSwitcher?: boolean;
  emptyTitle?: string;
  /** Start filtered to one account (e.g. "View All Transactions" from Account Details). */
  initialAccountId?: string;
  /** A more exact status name than the state alone gives (business: Pending Approval). */
  statusLabel?: (t: Transaction) => string | undefined;
  /** "table" gives each fact its own column from `md` up (business). */
  layout?: "list" | "table";
}

/** When it happened, for ordering: the date, then the time where the ledger has one. */
const sortKey = (t: Transaction) => `${t.date} ${t.time ?? ""}`;

/**
 * The ledger as columns. Also what its loading state is measured from, and what the business home's Recent
 * Transactions draws, so the three can't drift apart. Without `onToggleSort` the Date heading is plain text; without
 * `status` the Status column goes, for a list where every row has the same status. `minRows` pads a short page with
 * empty rows of the same height, so a pager's last page doesn't shrink the box and move what sits below it.
 */
export function TransactionTable({
  rows,
  onSelect,
  receiptHref,
  statusLabel,
  newestFirst = true,
  onToggleSort,
  status = true,
  method: showMethod = true,
  minRows = 0,
}: {
  rows: Transaction[];
  onSelect: (t: Transaction) => void;
  receiptHref: (t: Transaction) => string;
  statusLabel?: (t: Transaction) => string | undefined;
  newestFirst?: boolean;
  onToggleSort?: () => void;
  status?: boolean;
  /** Left out where the table is narrow (the home panel, at half width). */
  method?: boolean;
  minRows?: number;
}) {
  const SortIcon = newestFirst ? ArrowDown : ArrowUp;
  const head = "px-2 text-caption font-normal";
  // The space Status would take goes to the name, which is what gets cut short first.
  const w = !showMethod
    ? { date: "w-[15%]", name: "w-[32%]", amount: "w-[23%]", account: "w-[30%]", method: "" }
    : status
    ? { date: "w-[10%]", name: "w-[24%]", amount: "w-[17%]", account: "w-[19%]", method: "w-[14%]" }
    : { date: "w-[11%]", name: "w-[34%]", amount: "w-[18%]", account: "w-[21%]", method: "w-[16%]" };

  return (
    <Table className="table-fixed">
      <TableHeader className="bg-transparent">
        <TableRow className="hover:bg-transparent">
          <TableHead className={cn(head, w.date)} aria-sort={newestFirst ? "descending" : "ascending"}>
            {onToggleSort ? (
              <button type="button" onClick={onToggleSort} className="inline-flex cursor-pointer items-center gap-1 hover:text-foreground">
                <span>Date</span>
                <SortIcon size={15} />
              </button>
            ) : (
              "Date"
            )}
          </TableHead>
          <TableHead className={cn(head, w.name)}>To / From</TableHead>
          <TableHead className={cn(head, w.amount, "text-right")}>Amount</TableHead>
          <TableHead className={cn(head, w.account, "pl-6")}>Account</TableHead>
          {showMethod && <TableHead className={cn(head, w.method)}>Method</TableHead>}
          {status && <TableHead className={cn(head, "w-[16%]")}>Status</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((t) => {
          const { colorClass, prefix } = amountStyling(t);
          const name = t.counterparty || t.description;
          const account = accountNumberOf(t.accountId);
          const method = getPaymentMethodDisplay(t);

          return (
            <TableRow key={t.id} onClick={() => onSelect(t)}>
              <TableCell className="tabular px-2 py-3">{formatTableDate(t.date)}</TableCell>
              <TableCell className="px-2 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  {/* Smaller than the list's mark: a table row is one line tall */}
                  <TransactionMark transaction={t} className="size-7 [&>img:not(.rounded-full)]:size-4 [&>svg]:size-3.5" />
                  {/* The link is what a keyboard reaches; the rest of the row is the same target for a pointer */}
                  <Link href={receiptHref(t)} onClick={(e) => e.stopPropagation()} className="truncate" title={name}>
                    {name}
                  </Link>
                </div>
              </TableCell>
              <TableCell className={cn("tabular px-2 py-3 text-right", colorClass)}>
                {prefix}
                {t.currency}{" "}
                {t.amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </TableCell>
              <TableCell className="tabular truncate py-3 pr-2 pl-6 text-muted-foreground" title={account}>
                {account}
              </TableCell>
              {showMethod && (
                <TableCell className="truncate px-2 py-3 text-muted-foreground" title={method}>
                  {method}
                </TableCell>
              )}
              {status && (
                <TableCell className="px-2 py-3">
                  <TransactionStatusBadge state={t.state} label={statusLabel?.(t)} />
                </TableCell>
              )}
            </TableRow>
          );
        })}
        {Array.from({ length: Math.max(0, minRows - rows.length) }, (_, i) => (
          <TableRow key={`pad-${i}`} aria-hidden="true" className="border-b-0 hover:bg-transparent">
            {/* As tall as a real row: the same padding around a mark-sized blank */}
            <TableCell colSpan={(status ? 6 : 5) - (showMethod ? 0 : 1)} className="px-2 py-3">
              <span className="block size-7" />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/**
 * One payment in the list. Also what the loading skeleton is measured from, so the two can't drift apart, and what
 * the business home's Recent Transactions draws, so its rows read the same as this page's.
 */
export function TransactionRow({
  t,
  onSelect,
  statusLabel,
}: {
  t: Transaction;
  onSelect: (t: Transaction) => void;
  statusLabel?: (t: Transaction) => string | undefined;
}) {
  const { colorClass, prefix } = amountStyling(t);

  return (
    <div
      onClick={() => onSelect(t)}
      className="flex items-center gap-3.5 rounded-xl px-2 py-3 transition-colors hover:bg-item-hover cursor-pointer active:bg-item-hover/80 sm:px-3"
    >
      {/* What it was, as one quiet mark; which way it went is the sign on the amount */}
      <TransactionMark transaction={t} />

      {/* Counterparty & Metadata */}
      <div className="flex-1 min-w-0 flex flex-col gap-2">
        <span className="font-normal text-foreground text-body leading-tight truncate">
          {t.counterparty || t.description}
        </span>
        <div className="flex items-center gap-2 text-caption text-muted-foreground truncate">
          <span className="truncate">{getTransactionType(t)}</span>
          <span>·</span>
          <span>{formatTableDate(t.date)}</span>
        </div>
      </div>

      {/* Amount & State / Account Number */}
      <div className="shrink-0 flex flex-col items-end gap-2">
        <span className={cn("tabular text-body", colorClass)}>
          {prefix}
          {t.currency}{" "}
          {t.amount.toLocaleString("en-US", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}
        </span>
        {/* Only what needs a word: a completed payment says nothing */}
        {t.state !== "completed" && <TransactionStatusBadge state={t.state} label={statusLabel?.(t)} />}
      </div>
    </div>
  );
}

export default function TransactionList({
  transactions,
  accounts,
  startHref,
  receiptHref,
  showStateSwitcher = true,
  emptyTitle = "No transactions yet",
  initialAccountId,
  statusLabel,
  layout = "list",
}: TransactionListProps) {
  const isTable = layout === "table";
  const [newestFirst, setNewestFirst] = useState(true);

  const [state, setState] = useState<ListState>("populated");
  // Pull down at the top of the page: the list redraws from its skeleton, as a reload would.
  useRefreshHandler(
    () =>
      new Promise<void>((done) => {
        setState("loading");
        window.setTimeout(() => {
          setState("populated");
          done();
        }, 700);
      }),
  );
  const [query, setQuery] = useState("");
  const [accountFilter, setAccountFilter] = useState<string>(initialAccountId ?? "all");
  const [categoryFilters, setCategoryFilters] = useState<string[]>([]);
  const [methodFilters, setMethodFilters] = useState<string[]>([]);
  const [statusFilters, setStatusFilters] = useState<StatusFilter[]>([]);
  // Money movement: everything, only money in, or only money out
  const [directionFilter, setDirectionFilter] = useState<"all" | "in" | "out">("all");
  const [datePreset, setDatePreset] = useState<DatePreset>("all");
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");

  // Selected transaction for details sheet
  const router = useRouter();
  const openReceipt = (t: Transaction) => router.push(receiptHref(t));

  // A link such as /transactions?open=<id> (a notification, a report) goes straight to that payment's receipt.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("open");
    if (!id) return;
    const match = transactions.find((t) => t.id === id || t.reference === id);
    if (match) {
      router.push(receiptHref(match));
      return;
    }
    params.delete("open");
    const rest = params.toString();
    window.history.replaceState(null, "", window.location.pathname + (rest ? `?${rest}` : ""));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  const availableAccounts = accounts;

  // Dev Mode menu: how the detail sheet behaves when the "get one transaction" call is slow or fails.
  const dev = useTransactionDev();
  useEffect(() => {
    hydrateTransactionDev();
  }, []);
  const devGroups = useMemo<DevStateGroup[]>(
    () => [
      {
        label: "Transaction detail",
        states: [
          { id: "instant", label: "Loads instantly" },
          { id: "slow", label: "Loads slowly" },
          { id: "fail", label: "Fails to load" },
        ],
        value: dev.detail,
        onChange: (id) => setTransactionDev({ detail: id as DetailMode }),
      },
    ],
    [dev.detail],
  );

  const results = useMemo(() => {
    return transactions.filter((t) => {
      // 1. Text Search Query (reference, counterparty, description, method, category, account)
      if (query.trim()) {
        const q = query.toLowerCase();
        const accountStr = `${formatAccountDisplay(t.accountId)} ${accountNumberOf(t.accountId)}`.toLowerCase();
        const methodStr = getPaymentMethodDisplay(t).toLowerCase();
        const match =
          t.description.toLowerCase().includes(q) ||
          t.counterparty.toLowerCase().includes(q) ||
          t.reference.toLowerCase().includes(q) ||
          t.channel.toLowerCase().includes(q) ||
          accountStr.includes(q) ||
          methodStr.includes(q) ||
          (t.category && t.category.toLowerCase().includes(q)) ||
          (t.paymentMethod && t.paymentMethod.toLowerCase().includes(q)) ||
          matchesAmount(t.amount, q) ||
          matchesDate(t.date, q);
        if (!match) return false;
      }

      // 2. Account Filter
      if (accountFilter !== "all") {
        if (t.accountId !== accountFilter) return false;
      }

      // 3. Category Filter (multi-select)
      if (categoryFilters.length > 0) {
        const cat = (t.category || "").toLowerCase();
        const desc = t.description.toLowerCase();
        const matchesCategory = categoryFilters.some((cf) => {
          if (cf === "fees") {
            return (
              cat.includes("fee") ||
              cat.includes("charge") ||
              desc.includes("fee") ||
              desc.includes("charge")
            );
          }
          if (cf === "transport") {
            return (
              cat.includes("transport") ||
              desc.includes("uber") ||
              desc.includes("bolt") ||
              desc.includes("fuel") ||
              desc.includes("transit")
            );
          }
          if (cf === "bills") {
            return cat.includes("bill") || desc.includes("bill") || desc.includes("utility");
          }
          if (cf === "airtime-data") {
            return (
              cat.includes("airtime") ||
              cat.includes("data") ||
              desc.includes("airtime") ||
              desc.includes("data") ||
              desc.includes("bundle")
            );
          }
          if (cf === "cash-momo") {
            return cat.includes("cash") || cat.includes("momo") || desc.includes("momo");
          }
          if (cf === "trade-imports") {
            return cat.includes("trade") || cat.includes("import") || t.kind === "trade";
          }
          if (cf === "taxes-levies") {
            return cat.includes("tax") || cat.includes("levy") || desc.includes("tax") || desc.includes("gra");
          }
          if (cf === "rent-facilities") {
            return cat.includes("rent") || desc.includes("rent") || desc.includes("landlord");
          }
          return cat.includes(cf.toLowerCase());
        });
        if (!matchesCategory) return false;
      }

      // 4. Payment Method Filter (multi-select)
      if (methodFilters.length > 0) {
        const matchesMethod = methodFilters.includes(transactionRail(t));
        if (!matchesMethod) return false;
      }

      // Money movement
      if (directionFilter === "in" && t.direction !== "credit") return false;
      if (directionFilter === "out" && t.direction !== "debit") return false;

      // 5. Status Filter (multi-select)
      if (statusFilters.length > 0) {
        const own = statusFilterOf(t);
        const matchesStatus = own !== undefined && statusFilters.includes(own);
        if (!matchesStatus) return false;
      }

      // 6. Date Filter
      if (datePreset !== "all") {
        const tDate = t.date.slice(0, 10);
        if (datePreset === "today") {
          const todayStr = new Date().toISOString().slice(0, 10);
          if (tDate !== "2026-08-11" && tDate !== todayStr) return false;
        } else if (datePreset === "7d") {
          if (tDate < "2026-08-04") return false;
        } else if (datePreset === "30d") {
          if (tDate < "2026-07-12") return false;
        } else if (datePreset === "this-month") {
          if (!tDate.startsWith("2026-08")) return false;
        } else if (datePreset === "last-month") {
          if (!tDate.startsWith("2026-07")) return false;
        } else if (datePreset === "custom") {
          if (dateFrom && tDate < dateFrom) return false;
          if (dateTo && tDate > dateTo) return false;
        }
      }

      return true;
    });
  }, [
    transactions,
    query,
    accountFilter,
    categoryFilters,
    methodFilters,
    statusFilters,
    directionFilter,
    datePreset,
    dateFrom,
    dateTo,
  ]);

  // Reset to page 1 whenever any filter or search query changes
  useEffect(() => {
    setCurrentPage(1);
  }, [query, accountFilter, categoryFilters, methodFilters, statusFilters, directionFilter, datePreset, dateFrom, dateTo]);

  const DATE_OPTIONS: { value: DatePreset; label: string }[] = [
    { value: "today", label: "Today" },
    { value: "7d", label: "Last 7 Days" },
    { value: "30d", label: "Last 30 Days" },
    { value: "this-month", label: "This Month" },
    { value: "last-month", label: "Last Month" },
    { value: "custom", label: "Custom Range" },
  ];

  const filterGroups: FilterGroup[] = [
    {
      id: "direction",
      kind: "single",
      label: "Money",
      options: [
        { value: "all", label: "All" },
        { value: "in", label: "Money in" },
        { value: "out", label: "Money out" },
      ],
      value: directionFilter,
      onChange: (v) => setDirectionFilter(v as "all" | "in" | "out"),
    },
    {
      id: "status",
      kind: "multi",
      label: "Status",
      // Only statuses these transactions have: personal never shows Pending Approval or Returned.
      options: STATUS_OPTIONS.filter((st) => transactions.some((t) => statusFilterOf(t) === st.id)).map((st) => ({
        value: st.id,
        label: st.name,
      })),
      value: statusFilters,
      onChange: (v) => setStatusFilters(v as StatusFilter[]),
    },
    {
      id: "date",
      kind: "single",
      label: "Date",
      options: DATE_OPTIONS,
      value: datePreset,
      onChange: (v) => {
        setDatePreset(v as DatePreset);
        if (v !== "custom") {
          setDateFrom("");
          setDateTo("");
        }
      },
      chipLabel: (v) =>
        v === "custom" && dateFrom
          ? `${dateFrom} – ${dateTo || "…"}`
          : (DATE_OPTIONS.find((o) => o.value === v)?.label ?? v),
      extra:
        datePreset === "custom" ? (
          <div className="mt-2 grid grid-cols-2 gap-2">
            <div className="flex min-w-0 flex-col gap-2">
              <Label htmlFor="txn-from">
                From
              </Label>
              <Input
                id="txn-from"
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="tabular"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-2">
              <Label htmlFor="txn-to">
                To
              </Label>
              <Input
                id="txn-to"
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="tabular"
              />
            </div>
          </div>
        ) : null,
    },
    {
      id: "account",
      kind: "single",
      label: "Account",
      options: availableAccounts.map((acc) => ({ value: acc.id, label: formatAccountDisplay(acc.id) })),
      value: accountFilter,
      onChange: setAccountFilter,
    },
    {
      id: "method",
      kind: "multi",
      label: "Payment Method",
      options: TRANSACTION_RAILS.map((m) => ({
        value: m.id,
        label: m.name,
      })),
      value: methodFilters,
      onChange: setMethodFilters,
    },
    {
      id: "category",
      kind: "multi",
      label: "Category",
      options: TRANSACTION_CATEGORIES.filter((c) => c.id !== "all").map((c) => ({
        value: c.id,
        label: c.name,
      })),
      value: categoryFilters,
      onChange: setCategoryFilters,
    },
  ];

  const hasActiveFilters = query.trim() !== "" || countActiveFilters(filterGroups) > 0;

  const clearFilterGroups = () => {
    setAccountFilter("all");
    setCategoryFilters([]);
    setMethodFilters([]);
    setStatusFilters([]);
    setDirectionFilter("all");
    setDatePreset("all");
    setDateFrom("");
    setDateTo("");
  };

  const resetAllFilters = () => {
    setQuery("");
    setAccountFilter("all");
    setCategoryFilters([]);
    setMethodFilters([]);
    setStatusFilters([]);
    setDirectionFilter("all");
    setDatePreset("all");
    setDateFrom("");
    setDateTo("");
    setCurrentPage(1);
    setState("populated");
  };


  const effective: ListState =
    state === "populated" && transactions.length === 0
      ? "empty"
      : state === "populated" && hasActiveFilters && results.length === 0
        ? "filtered-empty"
        : state;

  const found = effective === "partial-load" ? transactions : results;
  // A table has a Date column, so its order has to be true; the ledger isn't stored in date order.
  const rows = isTable
    ? [...found].sort((a, b) => (newestFirst ? 1 : -1) * sortKey(b).localeCompare(sortKey(a)))
    : found;

  // Pagination calculations
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const startIndex = (currentPage - 1) * pageSize;
  const paginatedRows = rows.slice(startIndex, startIndex + pageSize);

  const renderPageButtons = () => {
    const pages: (number | string)[] = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      if (currentPage > 3) pages.push("...");
      const start = Math.max(2, currentPage - 1);
      const end = Math.min(totalPages - 1, currentPage + 1);
      for (let i = start; i <= end; i++) pages.push(i);
      if (currentPage < totalPages - 2) pages.push("...");
      pages.push(totalPages);
    }

    return pages.map((page, idx) => {
      if (typeof page === "string") {
        return (
          <span key={`dots-${idx}`} className="px-1 text-muted-foreground select-none">
            ***
          </span>
        );
      }
      const isActive = page === currentPage;
      return (
        <button
          key={page}
          type="button"
          onClick={() => setCurrentPage(page)}
          className={cn(
            "min-w-7 h-7 px-2 rounded-lg text-body font-medium transition-colors cursor-pointer",
            isActive
              ? "bg-muted/80 text-foreground border border-border/80 shadow-xs"
              : "text-muted-foreground hover:text-foreground hover:bg-muted/30"
          )}
        >
          {page}
        </button>
      );
    });
  };

  return (
    <div className="flex flex-col gap-4">
      {showStateSwitcher && (
        <StateSwitcher
          section="13.1"
          states={LIST_STATES}
          value={state}
          onChange={setState}
          labels={LIST_STATE_LABEL}
          groups={devGroups}
        />
      )}

      {/* ── Page Header: Title & Export Action (no description underneath) ── */}
      <PageHeader
        title="Transaction History"
        actions={
        <Button variant="outline" size="md"
          onClick={() => exportTransactionsCSV(results)}
          className="gap-2 px-2 sm:px-3 shrink-0"
        >
          <ArrowDownToLine size={14} className="text-muted-foreground shrink-0" />
          <span className="hidden sm:inline">Export Transactions</span>
          <span className="sm:hidden">Export</span>
        </Button>
        }
      />

      {/* Full-width search with the Filters button beside it. The applied-filter row brings its own gap. */}
      <div className="flex flex-col">
        <div className="flex w-full items-center gap-2">
          <SearchField value={query} onChange={setQuery} placeholder="Search reference, recipient, amount or date" />
          <FilterPanel
            groups={filterGroups}
            onClear={clearFilterGroups}
            className="px-3"
          />
        </div>
        <AppliedFilters groups={filterGroups} />
      </div>

      {/* Custom Date Range Controls (Desktop) */}
      {datePreset === "custom" && (
        <div className="hidden sm:flex flex-wrap items-center gap-2 p-2 rounded-lg border border-border/60 bg-muted/20 animate-in fade-in slide-in-from-top-1 duration-150">
          <div className="flex items-center gap-2">
            <span className="text-caption font-medium text-muted-foreground">From:</span>
            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-7 tabular"
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-caption font-medium text-muted-foreground">To:</span>
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="h-7 tabular"
            />
          </div>
          {(dateFrom || dateTo) && (
            <button
              type="button"
              onClick={() => {
                setDateFrom("");
                setDateTo("");
              }}
              className="text-caption text-muted-foreground hover:text-foreground cursor-pointer underline underline-offset-2 ml-1"
            >
              Clear date range
            </button>
          )}
        </div>
      )}

      {/* List States Handling */}
      {effective === "loading" && (
        <Skeleton loading>
          {isTable && (
            <div className="hidden md:block">
              <TransactionTable
                rows={ACTIVITY_SAMPLE}
                onSelect={() => {}}
                receiptHref={receiptHref}
                newestFirst
                onToggleSort={() => {}}
              />
            </div>
          )}
          <ListCard as="div" className={cn(isTable && "md:hidden")}>
            {ACTIVITY_SAMPLE.map((t) => (
              <TransactionRow key={t.id} t={t} onSelect={() => {}} />
            ))}
          </ListCard>
        </Skeleton>
      )}

      {effective === "error" && <ListErrorState onRetry={() => setState("populated")} />}

      {effective === "empty" && (
        <TrueEmptyState
          illustration="empty-activity"
          title={emptyTitle}
          description="Activity will appear here once money moves."
          action={
            startHref ? (
              <Button nativeButton={false} render={<Link href={startHref} />} className="h-8 px-3 text-body">
                Start a transaction
              </Button>
            ) : undefined
          }
        />
      )}

      <AnimatePresence mode="wait">
        {effective === "filtered-empty" && (
          <motion.div
            key="filtered-empty"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
          >
            <FilteredEmptyState
              onReset={resetAllFilters}
              description="No transactions match your search filters. Reset filters to view all transactions."
            />
          </motion.div>
        )}

        {/* Data Table / List Views */}
        {(effective === "populated" || effective === "partial-load") && (
          <motion.div
            key="transactions-content"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="flex flex-col gap-3"
          >
          {isTable && (
            <div className="hidden md:block">
              <TransactionTable
                rows={paginatedRows}
                onSelect={openReceipt}
                receiptHref={receiptHref}
                statusLabel={statusLabel}
                newestFirst={newestFirst}
                onToggleSort={() => {
                  setNewestFirst((v) => !v);
                  setCurrentPage(1);
                }}
              />
            </div>
          )}

          {/* The list, in the same white box as Beneficiaries and Accounts. A table layout keeps it for phones. */}
          <ListCard as="div" className={cn(isTable && "md:hidden")}>
            {paginatedRows.map((t) => (
              <TransactionRow key={t.id} t={t} onSelect={openReceipt} statusLabel={statusLabel} />
            ))}
          </ListCard>

          {effective === "partial-load" && <PartialLoadFooter />}

          {/* Pagination Footer */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-1 text-body text-muted-foreground">
            <div>
              Showing {rows.length === 0 ? 0 : startIndex + 1}–
              {Math.min(startIndex + pageSize, rows.length)} of {rows.length} payments
            </div>

            {totalPages > 1 && (
              <div className="flex items-center gap-2">
                <Button variant="ghost"
                  size="sm"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="h-7 gap-1 px-2 text-caption text-muted-foreground hover:text-foreground"
                >
                  <ChevronLeft size={14} />
                  Previous
                </Button>

                {renderPageButtons()}

                <Button variant="ghost"
                  size="sm"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="h-7 gap-1 px-2 text-caption text-muted-foreground hover:text-foreground"
                >
                  Next
                  <ChevronRight size={14} />
                </Button>
              </div>
            )}
          </div>
        </motion.div>
      )}
      </AnimatePresence>

    </div>
  );
}
