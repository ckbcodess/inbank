"use client";

/**
 * Tasks: section 4, state model 13.1. It lives at `/business/tasks`; the old `/business/approvals` addresses redirect
 * here (`next.config.ts`):
 *
 *   payment approval  -> /tasks/payment/[id]      (13.4)
 *   trade approval    -> /tasks/trade/[id]        (13.5)
 *   returned, failed  -> the transaction's receipt, where it is edited and sent again
 *
 * The look (designer, 2026-12-09, replacing the Incomplete and Completed tabs):
 *   - A title, then five identical status cards, the same four as the home sheet (`status-tiles.ts`): Total Requests,
 *     Approved, Pending, Returned and Rejected. Tap one to filter, tap it again (or Total) to clear. Counts follow the date
 *     filter. Returned is a request sent back to its initiator; Rejected is a payment that failed.
 *   - One row of controls: the date filter (All Dates by default; the home's tiles open it on their day) and, on the
 *     right, an Account filter. There is no order control and no Urgent badge: pending first, then the decided, newest first.
 *   - One table (`requestEntriesFor`, drawn like Transactions): Request, Account, Status, Amount, Date. Pending rows are the work: what to authorise, or your own payment waiting.
 *     Approved and decided rows show where a request went and open it as decided. Returned and Rejected rows keep their own
 *     sentence ("Edit your payment to…", "Resolve your payment to…") so the person knows what to do next.
 *   - Old addresses still work: `?kind=approval|returned|failed`, `?view=done` and `?status=authorised|returned`.
 */

import { Skeleton } from "skullet/react";
import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, FileText, Plus, Send, Undo2, UserCheck } from "@/components/ui/icons";
import PageHeader from "@/components/layout/PageHeader";
import { STATUS_TILES, type StatusKey } from "@/components/corporate/home/status-tiles";
import { TaskTile } from "@/components/corporate/home/task-tile";
import { DATE_OPTIONS, currentDateOption, spanForDateOption, type DaySpan } from "@/components/corporate/tasks/date-filter";
import { AppliedFilters, FilterPanel, type FilterGroup } from "@/components/ui/filter-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SearchField } from "@/components/ui/search-field";
import { Table, TableBody, TableCard, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { GLASS_TILE_HOVER_CLASS } from "@/components/ui/list-card";
import { cn } from "@/lib/utils";
import { StateSwitcher } from "@/components/states/StateSwitcher";
import {
  FilteredEmptyState,
  ListErrorState,
  ListSkeleton,
  PartialLoadFooter,
  TrueEmptyState,
} from "@/components/states/ListStates";
import { LIST_STATE_LABEL, type ListState } from "@/lib/states";
import { formatMoney, formatShortDate } from "@/lib/mock-data";
import { businessAccounts } from "@/lib/corporate/accounts";
import { useControlsVersion } from "@/lib/corporate/controls";
import { useRefreshHandler } from "@/lib/pull-refresh";
import { canInitiate } from "@/lib/corporate/roles";
import {
  requestEntriesFor,
  type RequestEntry,
  type RequestStatus,
  type Task,
} from "@/lib/corporate/tasks";
import { NewRequestDialog } from "@/components/corporate/requests/NewRequestFlow";
import { useSession } from "@/lib/session-store";

const LIST_STATES: readonly ListState[] = [
  "loading",
  "empty",
  "filtered-empty",
  "populated",
  "partial-load",
  "error",
] as const;

const STATUS_LABEL: Record<RequestStatus, string> = { approved: "Approved", pending: "Pending", returned: "Returned", rejected: "Rejected" };

/** Links written before the four cards still open the right one. */
const LEGACY_STATUS: Record<string, StatusKey> = {
  approval: "pending",
  "user-change": "pending",
  returned: "returned",
  "sent-back": "returned",
  edit: "returned",
  fix: "returned",
  failed: "rejected",
  resolve: "rejected",
  retry: "rejected",
  authorised: "approved",
  all: "all",
};

type IconKind = "payment" | "trade" | "request" | "returned" | "failed";
type RequestTypeFilter = "all" | "financial" | "non-financial";

/**
 * One shape and one hue per kind of work, so a mixed list scans by kind (designer, from the 2026-12-08 Tasks work in
 * stash@{0}). The row's sentence says it in words too, so colour is never the only carrier.
 */
const KIND_ICON = {
  payment: { Icon: Send, tone: "text-[var(--task-payment)]" },
  trade: { Icon: FileText, tone: "text-[var(--task-trade)]" },
  request: { Icon: UserCheck, tone: "text-[var(--task-supplier)]" },
  returned: { Icon: Undo2, tone: "text-[var(--task-returned)]" },
  failed: { Icon: AlertTriangle, tone: "text-[var(--task-failed)]" },
} as const;

function KindIcon({ kind }: { kind: IconKind }) {
  const { Icon, tone } = KIND_ICON[kind];
  return <Icon size={16} aria-hidden="true" className={`shrink-0 ${tone}`} />;
}

function TaskIcon({ task }: { task: Task }) {
  if (task.kind === "sent-back") return <KindIcon kind="returned" />;
  if (task.kind === "failed") return <KindIcon kind="failed" />;
  return <KindIcon kind={task.approvalType ?? "payment"} />;
}

export default function TasksPage() {
  return (
    <Suspense fallback={null}>
      <Tasks />
    </Suspense>
  );
}

function Tasks() {
  const router = useRouter();
  const actor = useSession((s) => s.actor);
  const version = useControlsVersion();

  useRefreshHandler(
    () =>
      new Promise<void>((done) => {
        router.refresh();
        window.setTimeout(done, 450);
      }),
  );
  // Asking the bank for a change (a limit, a person, a role, an account) is raised here in a modal and tracked in this
  // list, so it has no tab or separate page of its own. Only people who start things see the button.
  const mayRaise = actor ? canInitiate(actor) : false;
  const [newRequestOpen, setNewRequestOpen] = useState(false);
  const newRequest = (
    <Button size="md" onClick={() => setNewRequestOpen(true)}>
      <Plus size={15} aria-hidden="true" />
      New Request
    </Button>
  );
  const all = useMemo(() => {
    void version;
    return requestEntriesFor(actor);
  }, [actor, version]);
  // The newest day there is stands in for today (the seeded requests are dated earlier than the clock).
  const end = useMemo(() => all.reduce((max, e) => (e.day > max ? e.day : max), ""), [all]);

  const params = useSearchParams();
  // The filters live in the address too, so a filtered list can be bookmarked, shared and reloaded. `replaceState`
  // keeps Back going to the page the person came from rather than through every filter they tried.
  function writeParams(changes: Record<string, string | null>) {
    const next = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) next.delete(key);
      else next.set(key, value);
    }
    const query = next.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
  }

  const asked: StatusKey | null = (() => {
    const raw = params.get("status") ?? params.get("kind");
    if (raw && (raw === "approved" || raw === "pending" || raw === "returned" || raw === "rejected")) return raw;
    if (raw && LEGACY_STATUS[raw]) return LEGACY_STATUS[raw];
    if (params.get("view") === "done") return "approved";
    return null;
  })();
  // An approver lands on Pending when they have something there, as before.
  const initialStatus: StatusKey = asked ?? (all.some((e) => e.task && e.status === "pending" && e.task.kind === "approval") ? "pending" : "all");
  const [statusChoice, setStatusState] = useState<StatusKey>(initialStatus);
  const setStatus = (k: StatusKey) => {
    setStatusState(k);
    writeParams({ status: k === "all" ? null : k, kind: null, view: null });
  };

  const [span, setSpanState] = useState<DaySpan | null>(() => {
    const from = params.get("from");
    const to = params.get("to");
    return from && to ? { from, to } : null;
  });
  const setSpan = (next: DaySpan | null) => {
    setSpanState(next);
    writeParams({ from: next?.from ?? null, to: next?.to ?? null });
  };

  const [query, setQuery] = useState("");
  const [state, setState] = useState<ListState>("populated");
  const [accountChoice, setAccountState] = useState<string>(() => params.get("account") ?? "all");
  const [requestType, setRequestTypeState] = useState<RequestTypeFilter>(() => {
    const value = params.get("type");
    return value === "financial" || value === "non-financial" ? value : "all";
  });
  const setAccount = (id: string) => {
    setAccountState(id);
    writeParams({ account: id === "all" ? null : id });
  };
  const setRequestType = (value: RequestTypeFilter) => {
    setRequestTypeState(value);
    writeParams({ type: value === "all" ? null : value });
  };

  const accounts = useMemo(() => {
    const ids = new Set(all.map((e) => e.accountId).filter(Boolean));
    return actor ? businessAccounts().filter((a) => ids.has(a.id)) : [];
  }, [actor, all]);

  const accountNumber = (id?: string) => (id ? businessAccounts().find((a) => a.id === id)?.number : undefined);

  // An account the person doesn't have (a shared link, a role switch) falls back to all of them.
  const account = accounts.some((a) => a.id === accountChoice) ? accountChoice : "all";
  // The date and account filters narrow everything, so the cards' counts always match the list under them.
  const inSpan = useMemo(
    () =>
      all.filter(
        (e) => (!span || (e.day >= span.from && e.day <= span.to)) && (account === "all" || e.accountId === account),
      ),
    [all, span, account],
  );
  const inType = useMemo(
    () => inSpan.filter((entry) => requestType === "all" || (isFinancialEntry(entry) ? "financial" : "non-financial") === requestType),
    [inSpan, requestType],
  );
  const count = (key: StatusKey) => (key === "all" ? inType.length : inType.filter((e) => e.status === key).length);
  const status = statusChoice;

  // The list's own order: pending first, then the decided, newest first.
  // The search reads everything the row shows, so a name, an account number, an amount or a date all find it.
  const needle = query.trim().toLowerCase();
  const results = useMemo(
    () =>
      inType.filter(
        (e) =>
          (status === "all" || e.status === status) &&
          (!needle || searchText(e, accountNumber(e.accountId)).includes(needle)),
      ),
    [inType, status, needle],
  );
  // On the Approved view the column names who approved it; everywhere else, who started it.
  const byApprover = status === "approved";

  const filtersActive = status !== "all" || span !== null || account !== "all" || requestType !== "all" || needle !== "";
  const effective: ListState =
    state === "populated" && all.length === 0
      ? "empty"
      : state === "populated" && filtersActive && results.length === 0
        ? "filtered-empty"
        : state;
  const rows = effective === "partial-load" ? inType : results;

  function resetFilters() {
    setStatus("all");
    setSpan(null);
    setAccount("all");
    setRequestType("all");
    setQuery("");
    setState("populated");
  }

  const filterGroups: FilterGroup[] = [
    {
      id: "date",
      label: "Date",
      kind: "single",
      value: currentDateOption(span, end).value,
      anyValue: "all",
      anyLabel: "All Dates",
      options: DATE_OPTIONS.filter((o) => o.value !== "all").map((o) => ({ value: o.value, label: o.label })),
      chipLabel: () => currentDateOption(span, end).label,
      onChange: (v) => setSpan(spanForDateOption(v, end)),
    },
    {
      id: "type",
      label: "Type",
      kind: "single",
      value: requestType,
      anyValue: "all",
      anyLabel: "All Types",
      options: [
        { value: "financial", label: "Financial" },
        { value: "non-financial", label: "Non-financial" },
      ],
      onChange: (v) => setRequestType(v as RequestTypeFilter),
    },
    ...(accounts.length > 1
      ? [
          {
            id: "account",
            label: "Account",
            kind: "single" as const,
            value: account,
            anyValue: "all",
            anyLabel: "All Accounts",
            options: accounts.map((a) => ({ value: a.id, label: a.number })),
            onChange: (v: string) => setAccount(v),
          },
        ]
      : []),
  ];

  function clearMobileFilters() {
    setSpanState(null);
    setRequestTypeState("all");
    setAccountState("all");
    writeParams({ from: null, to: null, type: null, account: null });
  }

  return (
    <div className="flex flex-col gap-10">
      <PageHeader title="Tasks" actions={mayRaise ? newRequest : undefined} />
      <StateSwitcher section="13.1" states={LIST_STATES} value={state} onChange={setState} labels={LIST_STATE_LABEL} />

      <section className="flex flex-col gap-4">
        <div role="group" aria-label="Status" className="grid grid-cols-2 gap-2 @min-[640px]:grid-cols-5 sm:gap-4">
          {STATUS_TILES.map(({ key, label, icon, badgeClass, activeColor }) => (
            <TaskTile
              key={key}
              className={key === "all" ? "col-span-2 @min-[640px]:col-span-1" : undefined}
              label={label}
              icon={icon}
              badgeClass={badgeClass}
              activeColor={activeColor}
              count={count(key)}
              selected={status === key}
              roll
              onSelect={() => setStatus(status === key ? "all" : key)}
            />
          ))}
        </div>

        <div className="flex flex-col pt-4">
          <div className="flex w-full items-center gap-2">
            <SearchField
              value={query}
              onChange={setQuery}
              placeholder="Search customer, account, initiator, amount or date"
              className="min-w-0 flex-1"
            />
            <FilterPanel
              groups={filterGroups}
              onClear={clearMobileFilters}
            />
          </div>
          <AppliedFilters groups={filterGroups} layout="row" />
        </div>

        {effective === "loading" && !(rows.length > 0) && <ListSkeleton rows={4} />}

        {effective === "error" && (
          <ListErrorState
            onRetry={() => setState("populated")}
            description="We could not load your requests. Nothing has been approved, returned or changed. Try again."
          />
        )}

        {effective === "empty" && (
          <TrueEmptyState
            illustration="caught-up"
            title="Nothing needs you"
            description="Payments and changes waiting on you, and what became of them, show here."
            action={mayRaise ? newRequest : undefined}
          />
        )}

        {effective === "filtered-empty" && (
          <FilteredEmptyState
            onReset={resetFilters}
            description="Nothing here matches these filters. Clear them to see all your requests."
          />
        )}

        {(effective === "populated" ||
          effective === "partial-load" ||
          (effective === "loading" && rows.length > 0)) && (
          <Skeleton loading={effective === "loading"}>
            <div className="@container w-full min-w-0">
              {/* Below 880px container width (the table's measured minimum), render rows as spaced individual cards. */}
              <div className="flex flex-col gap-3 @min-[880px]:hidden">
                {rows.map((e) => (
                  <EntryCard key={e.key} entry={e} accountNumber={accountNumber(e.accountId)} byApprover={byApprover} />
                ))}
                {effective === "partial-load" && <PartialLoadFooter />}
              </div>

              {/* At 880px+ container width, show the full 7-column table. */}
              <div className="hidden @min-[880px]:block">
                <TableCard>
                  <Table className="min-w-[880px]">
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>From Account</TableHead>
                        <TableHead>Customer</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                        <TableHead>{byApprover ? "Approver" : "Initiator"}</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map((e) => (
                        <EntryRow key={e.key} entry={e} accountNumber={accountNumber(e.accountId)} byApprover={byApprover} />
                      ))}
                    </TableBody>
                  </Table>
                  {effective === "partial-load" && <PartialLoadFooter />}
                </TableCard>
              </div>
            </div>
          </Skeleton>
        )}
      </section>
      <NewRequestDialog open={newRequestOpen} onOpenChange={setNewRequestOpen} />
    </div>
  );
}

/** Everything a row shows, lower-cased, so the search finds a request by any of it. */
function searchText(e: RequestEntry, accountNumber?: string): string {
  const { task, done } = e;
  const amount = task?.amount ?? done?.amount;
  const currency = task?.currency ?? done?.currency;
  return [
    task?.name ?? done?.name,
    task?.service ?? done?.service,
    accountNumber,
    e.initiator,
    e.approver,
    STATUS_LABEL[e.status],
    formatShortDate(e.at.slice(0, 10)),
    e.at.slice(0, 10),
    amount !== undefined ? formatMoney(amount, currency, true) : undefined,
    amount !== undefined ? String(amount) : undefined,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

/** A request approval has no money movement; payments, trade requests and failed payments do. */
function isFinancialEntry(entry: RequestEntry): boolean {
  return (entry.task?.approvalType ?? entry.done?.approvalType) !== "request";
}

const STATUS_BADGE: Record<RequestStatus, "success" | "warning" | "info" | "destructive"> = {
  approved: "success",
  pending: "warning",
  returned: "info",
  rejected: "destructive",
};

function EntryCard({ entry, accountNumber, byApprover }: { entry: RequestEntry; accountNumber?: string; byApprover: boolean }) {
  const { task, done } = entry;
  const href = task?.href ?? done?.href;
  if (!href) return null;
  const name = task ? task.name : done!.name;
  const amount = task?.amount ?? done?.amount;
  const currency = task?.currency ?? done?.currency;
  const type = task ? task.service : done!.service;
  const icon = task ? (
    <TaskIcon task={task} />
  ) : (
    <KindIcon kind={done!.outcome === "returned" ? "returned" : (done!.approvalType ?? "payment")} />
  );
  const time = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(entry.at) ? entry.at.slice(11, 16) : "";
  const person = byApprover ? entry.approver : entry.initiator;

  return (
    <Link
      href={href}
      className={cn(
        GLASS_TILE_HOVER_CLASS,
        "flex min-w-0 flex-col gap-3 rounded-2xl p-4 shadow-[var(--shadow-card)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      )}
    >
      <div className="flex min-w-0 items-start justify-between gap-3">
        <span className="min-w-0 flex-1 truncate text-body font-medium text-foreground">{name}</span>
        <span className="shrink-0 tabular text-body font-medium text-foreground">
          {amount !== undefined ? formatMoney(amount, currency, true) : "—"}
        </span>
      </div>

      <div className="flex min-w-0 items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2 text-caption text-muted-foreground">
          {icon}
          <span className="truncate">{type}</span>
        </span>
        <Badge variant={STATUS_BADGE[entry.status]} className="shrink-0">
          {STATUS_LABEL[entry.status]}
        </Badge>
      </div>

      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 tabular text-caption text-muted-foreground">
        <span>
          {formatShortDate(entry.at.slice(0, 10))}
          {time && `, ${time}`}
        </span>
        {person && (
          <>
            <span aria-hidden="true">·</span>
            <span className="truncate">{person}</span>
          </>
        )}
        {accountNumber && (
          <>
            <span aria-hidden="true">·</span>
            <span className="truncate">{accountNumber}</span>
          </>
        )}
      </div>
    </Link>
  );
}

/**
 * One request as a table row, the same table as Transactions: what it is (an icon for the kind, the sentence, and under
 * it where it went), the account, its status with "Above your limit" beside it when it applies, the amount and the
 * date. The whole row opens it; the sentence is also a link, so the keyboard can reach it.
 */
function EntryRow({ entry, accountNumber, byApprover }: { entry: RequestEntry; accountNumber?: string; byApprover: boolean }) {
  const router = useRouter();
  const { task, done } = entry;
  const href = task?.href ?? done?.href;
  if (!href) return null;
  const name = task ? task.name : done!.name;
  const amount = task?.amount ?? done?.amount;
  const currency = task?.currency ?? done?.currency;
  // The service it came through, as the sidebar names it; a returned or failed one keeps its service, and its status says what happened.
  const type = task ? task.service : done!.service;
  const icon = task ? (
    <TaskIcon task={task} />
  ) : (
    <KindIcon kind={done!.outcome === "returned" ? "returned" : (done!.approvalType ?? "payment")} />
  );
  // The day and, where the record has one, the time ("2026-08-11 10:02"): approvals do, a failed payment only has its day.
  const time = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(entry.at) ? entry.at.slice(11, 16) : "";

  return (
    <TableRow onClick={() => router.push(href)}>
      <TableCell className="tabular whitespace-nowrap text-muted-foreground">
        {formatShortDate(entry.at.slice(0, 10))}
        {time && `, ${time}`}
      </TableCell>
      <TableCell className="tabular text-muted-foreground">{accountNumber ?? "—"}</TableCell>
      <TableCell className="w-[30%] max-w-0">
        <Link href={href} onClick={(ev) => ev.stopPropagation()} className="block truncate text-foreground outline-none focus-visible:underline">
          {name}
        </Link>
      </TableCell>
      <TableCell>
        <span className="flex items-center gap-2 whitespace-nowrap text-foreground">
          {icon}
          {type}
        </span>
      </TableCell>
      <TableCell className="tabular text-right text-foreground">
        {amount !== undefined ? formatMoney(amount, currency, true) : "—"}
      </TableCell>
      <TableCell className="whitespace-nowrap text-foreground">{(byApprover ? entry.approver : entry.initiator) ?? "—"}</TableCell>
      <TableCell>
        <Badge variant={STATUS_BADGE[entry.status]}>{STATUS_LABEL[entry.status]}</Badge>
      </TableCell>
    </TableRow>
  );
}
