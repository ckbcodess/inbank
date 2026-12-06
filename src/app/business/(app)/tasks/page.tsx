"use client";

/**
 * Tasks: section 4, state model 13.1, widened on 2026-12-06 (designer) from the approval queue to everything
 * waiting on the person (`lib/corporate/tasks.ts`). It lives at `/business/tasks`; the old `/business/approvals`
 * addresses redirect here (`next.config.ts`):
 *
 *   payment approval  -> /tasks/payment/[id]      (13.4)
 *   trade approval    -> /tasks/trade/[id]        (13.5)
 *   user change       -> /tasks/user-change/[id]
 *   fix, retry        -> the transaction's receipt, where it is fixed or tried again
 *
 * The look (designer, 2026-12-06): a title, then one row of filters: the kinds as a segmented control with how many
 * of each (only kinds the person has today, shown when there are two or more), and Account and the order as dropdowns
 * on the right. Then one line per task: an icon, what to do as a sentence, who or why after it, the amount and the
 * date; on hover "View" takes the date's place. The filters are one word for what the person does: Approve (payments, trades and user
 * changes), Edit (sent back) and Resolve (didn't go through). Reviewers and authorisers land on Approve. The home's strip
 * links here with `?kind=` for each part of its count.
 */

import { Skeleton } from "skullet/react";
import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowUpDown, ChevronRight, FileText, Send, Undo2, UserCog } from "@/components/ui/icons";
import PageHeader from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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
import { isApprover } from "@/lib/corporate/roles";
import { TASK_FILTERS, filterFor, tasksFor, type Task, type TaskFilter } from "@/lib/corporate/tasks";
import { useSession } from "@/lib/session-store";

const LIST_STATES: readonly ListState[] = [
  "loading",
  "empty",
  "filtered-empty",
  "populated",
  "partial-load",
  "error",
] as const;

const FILTER_LABEL: Record<TaskFilter, string> = {
  approve: "Approve",
  edit: "Edit",
  resolve: "Resolve",
};

/** Links written before the one-word filters (`?kind=approval`) still open the right one. */
const LEGACY_KIND: Partial<Record<string, TaskFilter>> = {
  approval: "approve",
  "user-change": "approve",
  "sent-back": "edit",
  failed: "resolve",
  fix: "edit",
  retry: "resolve",
};

type Order = "urgent" | "oldest" | "newest";
const ORDER_LABEL: Record<Order, string> = {
  urgent: "Most urgent first",
  oldest: "Oldest first",
  newest: "Newest first",
};

function TaskIcon({ task }: { task: Task }) {
  const props = {
    size: 16,
    "aria-hidden": true,
    className: "shrink-0 text-muted-foreground",
  } as const;
  if (task.kind === "approval") return task.approvalType === "trade" ? <FileText {...props} /> : <Send {...props} />;
  if (task.kind === "user-change") return <UserCog {...props} />;
  if (task.kind === "sent-back") return <Undo2 {...props} />;
  return <AlertTriangle {...props} />;
}

export default function TasksPage() {
  return (
    <Suspense fallback={null}>
      <Tasks />
    </Suspense>
  );
}

function Tasks() {
  const actor = useSession((s) => s.actor);
  const version = useControlsVersion();
  const tasks = useMemo(() => {
    void version;
    return tasksFor(actor);
  }, [actor, version]);
  // The kinds the person has right now, in the page's fixed order. Only these get a segment, so none reads 0.
  const present = useMemo(() => TASK_FILTERS.filter((f) => tasks.some((t) => filterFor(t.kind) === f)), [tasks]);
  const accounts = useMemo(() => {
    const ids = new Set(tasks.map((t) => t.accountId).filter(Boolean));
    return actor ? businessAccounts().filter((a) => ids.has(a.id)) : [];
  }, [actor, tasks]);

  const requested = useSearchParams().get("kind");
  const asked: string | null = requested ? (LEGACY_KIND[requested] ?? requested) : null;
  const initialKind: "all" | TaskFilter =
    asked && (asked === "all" || present.includes(asked as TaskFilter))
      ? (asked as "all" | TaskFilter)
      : isApprover(actor) && tasks.some((t) => t.kind === "approval")
        ? "approve"
        : "all";

  const [state, setState] = useState<ListState>("populated");
  const [kindChoice, setKind] = useState<"all" | TaskFilter | null>(null);
  const [account, setAccount] = useState("all");
  const [order, setOrder] = useState<Order>("urgent");
  // A kind settled away while chosen (its last task approved) falls back to All rather than an empty segment.
  const chosen = kindChoice ?? initialKind;
  const kind = chosen === "all" || present.includes(chosen as TaskFilter) ? chosen : "all";

  const results = useMemo(() => {
    const list = tasks.filter(
      (t) => (kind === "all" || filterFor(t.kind) === kind) && (account === "all" || t.accountId === account),
    );
    if (order === "oldest") return [...list].sort((a, b) => a.at.localeCompare(b.at));
    if (order === "newest") return [...list].sort((a, b) => b.at.localeCompare(a.at));
    return list; // tasksFor's own order: urgent, then what you can finish now, then the oldest
  }, [tasks, kind, account, order]);

  const filtersActive = kind !== "all" || account !== "all";
  const effective: ListState =
    state === "populated" && tasks.length === 0
      ? "empty"
      : state === "populated" && filtersActive && results.length === 0
        ? "filtered-empty"
        : state;
  const rows = effective === "partial-load" ? tasks : results;

  function resetFilters() {
    setKind("all");
    setAccount("all");
    setState("populated");
  }

  return (
    <div className="flex flex-col gap-10">
      <PageHeader title="Tasks" />
      <StateSwitcher section="13.1" states={LIST_STATES} value={state} onChange={setState} labels={LIST_STATE_LABEL} />

      <section className="flex flex-col gap-4">
        {/* Each control shows only when it can change what you see: kinds and accounts from two up, the order from
            two tasks up. One task gets no controls at all (designer, 2026-12-06). */}
        {tasks.length > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            {present.length > 1 && (
              <SegmentedControl
                aria-label="Kind"
                value={kind}
                onChange={setKind}
                options={[
                  { value: "all", label: "All", count: tasks.length },
                  ...present.map((f) => ({
                    value: f,
                    label: FILTER_LABEL[f],
                    count: tasks.filter((t) => filterFor(t.kind) === f).length,
                  })),
                ]}
              />
            )}
            <div className="ml-auto flex flex-wrap items-center gap-2">
              {accounts.length > 1 && (
                <Select value={account} onValueChange={(v) => v && setAccount(v)}>
                  <SelectTrigger
                    size="md"
                    aria-label="Account"
                    className="w-auto min-w-36"
                    isActive={account !== "all"}
                    onClear={account !== "all" ? () => setAccount("all") : undefined}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent align="end">
                    <SelectItem value="all" label="All accounts">
                      All accounts
                    </SelectItem>
                    {accounts.map((a) => (
                      <SelectItem key={a.id} value={a.id} label={a.name}>
                        {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <Select value={order} onValueChange={(v) => v && setOrder(v as Order)}>
                <SelectTrigger size="md" aria-label="Order" className="w-auto">
                  <span className="flex items-center gap-2">
                    <ArrowUpDown size={15} aria-hidden="true" className="text-muted-foreground" />
                    <SelectValue />
                  </span>
                </SelectTrigger>
                <SelectContent align="end">
                  {(Object.keys(ORDER_LABEL) as Order[]).map((o) => (
                    <SelectItem key={o} value={o} label={ORDER_LABEL[o]}>
                      {ORDER_LABEL[o]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        )}

        {effective === "loading" && !(rows.length > 0) && <ListSkeleton rows={4} />}

        {effective === "error" && (
          <ListErrorState
            onRetry={() => setState("populated")}
            description="We could not load your tasks. Nothing has been approved, sent back or changed. Try again."
          />
        )}

        {effective === "empty" && (
          <TrueEmptyState
            illustration="caught-up"
            title="Nothing needs you"
            description="Payments and changes to approve, edit or resolve show here."
          />
        )}

        {effective === "filtered-empty" && (
          <FilteredEmptyState
            onReset={resetFilters}
            description="Nothing here matches these filters. Clear them to see all your tasks."
          />
        )}

        {(effective === "populated" ||
          effective === "partial-load" ||
          (effective === "loading" && rows.length > 0)) && (
          <Skeleton loading={effective === "loading"}>
            <ul className="flex flex-col">
              {rows.map((task) => (
                <li key={`${task.kind}-${task.id}`}>
                  <Link
                    href={task.href}
                    className="group -mx-4 flex items-center gap-4 rounded-xl px-4 py-4 transition-colors duration-hover hover:bg-item-hover"
                  >
                    <TaskIcon task={task} />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-body sm:flex-row sm:items-center sm:gap-2">
                      <span className="min-w-0 truncate text-foreground">{task.sentence}</span>
                      {task.urgent && (
                        <Badge variant="warning" className="w-fit">
                          Urgent
                        </Badge>
                      )}
                      {task.held && (
                        <Badge variant="warning" className="w-fit">
                          {task.held === "over-limit" ? "Above your limit" : "Over today's limit"}
                        </Badge>
                      )}
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-0.5 sm:flex-row sm:items-center sm:gap-10">
                      {task.amount !== undefined && (
                        <span className="tabular text-body text-foreground">
                          {formatMoney(task.amount, task.currency, true)}
                        </span>
                      )}
                      {/* View takes the date's place on hover or keyboard focus, in the same slot, so nothing shifts. */}
                      <span className="grid justify-items-end sm:min-w-16">
                        <span className="tabular col-start-1 row-start-1 whitespace-nowrap text-caption text-muted-foreground transition-opacity duration-hover sm:text-body sm:group-hover:opacity-0 sm:group-focus-visible:opacity-0">
                          {formatShortDate(task.at.slice(0, 10))}
                        </span>
                        <span
                          aria-hidden="true"
                          className="col-start-1 row-start-1 hidden items-center gap-1 text-body font-medium text-foreground opacity-0 transition-opacity duration-hover group-hover:opacity-100 group-focus-visible:opacity-100 sm:flex"
                        >
                          View
                          <ChevronRight size={16} />
                        </span>
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {effective === "partial-load" && <PartialLoadFooter />}
          </Skeleton>
        )}
      </section>
    </div>
  );
}
