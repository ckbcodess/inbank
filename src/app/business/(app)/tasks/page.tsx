"use client";

/**
 * Tasks: section 4, state model 13.1, widened on 2026-12-06 (designer) from the approval queue to everything
 * waiting on the person (`lib/corporate/tasks.ts`). It lives at `/business/tasks`; the old `/business/approvals`
 * addresses redirect here (`next.config.ts`):
 *
 *   payment approval  -> /tasks/payment/[id]      (13.4)
 *   trade approval    -> /tasks/trade/[id]        (13.5)
 *   returned, failed  -> the transaction's receipt, where it is edited and sent again
 *
 * The look (designer, 2026-12-06):
 *   - A title, then one row of controls (designer, 2026-12-07): Incomplete and Completed as tabs with a
 *     count each, then Status as a dropdown (Pending Approval, Returned, Failed on Waiting; Authorised,
 *     Passed On, Returned, Approved, Declined on Done), and on the right Group by and the order. Options list only
 *     what the side holds. Status is left out when everything shares one status, since it would filter nothing.
 *   - Done keeps what the person decided for the last 30 days (`doneFor`), each row saying where it went after them.
 *     Opening one shows the request as decided. Older decisions are in Transaction History.
 *   - No Account filter: Group by Account does that job, and two controls for one job made the row wrap.
 *   - Groups fold, each headed by a filled row with its name and count.
 *   - One line per task: an icon, what to do as a sentence, any badge, the amount and the date; on hover "View"
 *     takes the date's place.
 *   - An approver with one step lands on it. The home's strip links here with `?kind=` for each part of its count.
 */

import { Skeleton } from "skullet/react";
import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowUpDown,
  ChevronRight,
  FileText,
  Layers,
  Send,
  Undo2,
  UserCheck,
} from "@/components/ui/icons";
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
import {
  DONE_DAYS,
  DONE_OUTCOMES,
  TASK_FILTERS,
  doneFor,
  filterFor,
  tasksFor,
  type DoneOutcome,
  type DoneTask,
  type Task,
  type TaskFilter,
} from "@/lib/corporate/tasks";
import { useSession } from "@/lib/session-store";

const OUTCOME_LABEL: Record<DoneOutcome, string> = {
  authorised: "Authorised",
  returned: "Returned",
};

type View = "waiting" | "done";
type DoneOrder = "newest" | "oldest";
const DONE_ORDER_LABEL: Record<DoneOrder, string> = {
  newest: "Completed: Newest first",
  oldest: "Completed: Oldest first",
};
type DoneGrouping = "none" | "outcome" | "account";
const DONE_GROUPING_LABEL: Record<DoneGrouping, string> = {
  outcome: "Status",
  account: "Origin",
  none: "None",
};

const LIST_STATES: readonly ListState[] = [
  "loading",
  "empty",
  "filtered-empty",
  "populated",
  "partial-load",
  "error",
] as const;

const FILTER_LABEL: Record<TaskFilter, string> = {
  approval: "Pending Approval",
  returned: "Returned",
  failed: "Failed",
};

/** Links written before these status names (`?kind=edit`, `?kind=sent-back`) still open the right filter. */
const LEGACY_KIND: Partial<Record<string, TaskFilter>> = {
  "user-change": "approval",
  "sent-back": "returned",
  edit: "returned",
  fix: "returned",
  resolve: "failed",
  retry: "failed",
};

/** A value from the address, kept only if it is one of the allowed ones. */
function oneOf<T extends string>(value: string | null, allowed: T[], fallback: T): T {
  return value !== null && (allowed as string[]).includes(value) ? (value as T) : fallback;
}

type Order = "urgent" | "newest" | "oldest";
const ORDER_LABEL: Record<Order, string> = {
  urgent: "Most urgent first",
  newest: "Received: Newest first",
  oldest: "Received: Oldest first",
};

/** How the list can be split into folding sections. None is a single list, the default. */
type Grouping = "none" | "status" | "account" | "urgency";
const GROUPING_LABEL: Record<Grouping, string> = {
  status: "Status",
  account: "Origin",
  urgency: "Urgency",
  none: "None",
};

interface TaskGroup {
  key: string;
  label: string;
  tasks: Task[];
}

/**
 * Split tasks into sections, in a fixed order: statuses in the approval chain's order, accounts as the company lists
 * them (user changes, which belong to no account, last), urgent before the rest. Empty sections never appear.
 */
function groupTasks(list: Task[], by: Grouping, accounts: { id: string; name: string }[]): TaskGroup[] {
  if (by === "status") {
    return TASK_FILTERS.map((f) => ({ key: f, label: FILTER_LABEL[f], tasks: list.filter((t) => filterFor(t) === f) }));
  }
  if (by === "account") {
    return [
      ...accounts.map((a) => ({ key: a.id, label: a.name, tasks: list.filter((t) => t.accountId === a.id) })),
      { key: "none", label: "People and Access", tasks: list.filter((t) => !t.accountId) },
    ];
  }
  if (by === "urgency") {
    return [
      { key: "urgent", label: "Urgent", tasks: list.filter((t) => t.urgent) },
      { key: "other", label: "Not Urgent", tasks: list.filter((t) => !t.urgent) },
    ];
  }
  return [{ key: "all", label: "", tasks: list }];
}

type IconKind = "payment" | "trade" | "supplier" | "returned" | "failed";

/**
 * One shape and one hue per kind of work, so a mixed list scans by kind (designer, from the 2026-12-08 Tasks work in
 * stash@{0}). The row's sentence says it in words too, so colour is never the only carrier.
 */
const KIND_ICON = {
  payment: { Icon: Send, tone: "text-[var(--task-payment)]" },
  trade: { Icon: FileText, tone: "text-[var(--task-trade)]" },
  supplier: { Icon: UserCheck, tone: "text-[var(--task-supplier)]" },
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
  const actor = useSession((s) => s.actor);
  const version = useControlsVersion();
  const tasks = useMemo(() => {
    void version;
    return tasksFor(actor);
  }, [actor, version]);
  // The kinds the person has right now, in the page's fixed order. Only these get a segment, so none reads 0.
  const present = useMemo(() => TASK_FILTERS.filter((f) => tasks.some((t) => filterFor(t) === f)), [tasks]);
  const accounts = useMemo(() => {
    const ids = new Set(tasks.map((t) => t.accountId).filter(Boolean));
    return actor ? businessAccounts().filter((a) => ids.has(a.id)) : [];
  }, [actor, tasks]);

  const done = useMemo(() => {
    void version;
    return doneFor(actor);
  }, [actor, version]);

  const params = useSearchParams();
  const requested = params.get("kind");
  const [viewChoice, setViewState] = useState<View | null>(null);
  // The filters live in the address too, so a filtered list can be bookmarked, shared and reloaded. `replaceState`
  // keeps Back going to the page the person came from rather than through every filter they tried.
  function writeParam(key: string, value: string | null) {
    const next = new URLSearchParams(window.location.search);
    if (value === null) next.delete(key);
    else next.set(key, value);
    const query = next.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
  }
  const setView = (v: View) => {
    setViewState(v);
    writeParam("view", v === "done" ? "done" : null);
  };
  // `?view=done` opens the Done side, as the approval page's "Back to Tasks" does after the last task.
  const view: View = viewChoice ?? (params.get("view") === "done" ? "done" : "waiting");
  // An approver lands on Pending Approval when they have one.
  const approverDefault: TaskFilter | undefined = isApprover(actor) && present.includes("approval") ? "approval" : undefined;
  const asked: string | null = requested ? (LEGACY_KIND[requested] ?? requested) : null;
  const initialKind: "all" | TaskFilter =
    asked && (asked === "all" || present.includes(asked as TaskFilter))
      ? (asked as "all" | TaskFilter)
      : (approverDefault ?? "all");

  const [state, setState] = useState<ListState>("populated");
  const [kindChoice, setKindState] = useState<"all" | TaskFilter | null>(null);
  const setKind = (k: "all" | TaskFilter) => {
    setKindState(k);
    writeParam("kind", k);
  };
  const [order, setOrderState] = useState<Order>(() => oneOf(params.get("order"), Object.keys(ORDER_LABEL) as Order[], "urgent"));
  const [groupChoice, setGroupingState] = useState<Grouping>(() =>
    oneOf(params.get("group"), Object.keys(GROUPING_LABEL) as Grouping[], "none"),
  );
  const setOrder = (o: Order) => {
    setOrderState(o);
    writeParam("order", o === "urgent" ? null : o);
  };
  const setGrouping = (g: Grouping) => {
    setGroupingState(g);
    writeParam("group", g === "none" ? null : g);
  };
  const [folded, setFolded] = useState<Set<string>>(new Set());
  // A kind settled away while chosen (its last task approved) falls back to All rather than an empty segment.
  const chosen = kindChoice ?? initialKind;
  const kind = chosen === "all" || present.includes(chosen as TaskFilter) ? chosen : "all";

  const results = useMemo(() => {
    const list = tasks.filter(
      (t) => kind === "all" || filterFor(t) === kind,
    );
    if (order === "oldest") return [...list].sort((a, b) => a.at.localeCompare(b.at));
    if (order === "newest") return [...list].sort((a, b) => b.at.localeCompare(a.at));
    return list; // tasksFor's own order: urgent, then what you can finish now, then the oldest
  }, [tasks, kind, order]);

  // Offer a grouping only when it would split the person's tasks into two sections or more. Judged on all their tasks,
  // not the filtered list, so Group by never appears or disappears while they switch filters.
  const groupings = (["status", "account", "urgency"] as const).filter(
    (g) => groupTasks(tasks, g, accounts).filter((x) => x.tasks.length > 0).length > 1,
  );
  const grouping: Grouping = groupChoice !== "none" && groupings.includes(groupChoice) ? groupChoice : "none";
  const groups = groupTasks(results, grouping, accounts).filter((g) => g.tasks.length > 0);

  function toggleFold(key: string) {
    setFolded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const filtersActive = kind !== "all";
  const effective: ListState =
    state === "populated" && tasks.length === 0
      ? "empty"
      : state === "populated" && filtersActive && results.length === 0
        ? "filtered-empty"
        : state;
  const rows = effective === "partial-load" ? tasks : results;

  // Done: the outcome dropdown, its order and its grouping, kept apart from Waiting's so switching tabs keeps both.
  const askedOutcome = params.get("status");
  const [outcomeChoice, setOutcomeState] = useState<"all" | DoneOutcome>(
    askedOutcome && (DONE_OUTCOMES as readonly string[]).includes(askedOutcome) ? (askedOutcome as DoneOutcome) : "all",
  );
  const setOutcome = (o: "all" | DoneOutcome) => {
    setOutcomeState(o);
    writeParam("status", o === "all" ? null : o);
  };
  const [doneOrder, setDoneOrderState] = useState<DoneOrder>(() =>
    oneOf(params.get("done-order"), Object.keys(DONE_ORDER_LABEL) as DoneOrder[], "newest"),
  );
  const [doneGroupChoice, setDoneGroupingState] = useState<DoneGrouping>(() =>
    oneOf(params.get("done-group"), Object.keys(DONE_GROUPING_LABEL) as DoneGrouping[], "none"),
  );
  const setDoneOrder = (o: DoneOrder) => {
    setDoneOrderState(o);
    writeParam("done-order", o === "newest" ? null : o);
  };
  const setDoneGrouping = (g: DoneGrouping) => {
    setDoneGroupingState(g);
    writeParam("done-group", g === "none" ? null : g);
  };
  const outcomes = DONE_OUTCOMES.filter((o) => done.some((d) => d.outcome === o));
  const outcome = outcomeChoice === "all" || outcomes.includes(outcomeChoice) ? outcomeChoice : "all";
  const doneResults = useMemo(() => {
    const list = done.filter((d) => outcome === "all" || d.outcome === outcome);
    return doneOrder === "oldest" ? [...list].reverse() : list;
  }, [done, outcome, doneOrder]);
  const doneAccounts = useMemo(() => {
    const ids = new Set(done.map((d) => d.accountId).filter(Boolean));
    return actor ? businessAccounts().filter((a) => ids.has(a.id)) : [];
  }, [actor, done]);
  const doneGroupings = (["outcome", "account"] as const).filter(
    (g) => groupDone(done, g, doneAccounts).filter((x) => x.tasks.length > 0).length > 1,
  );
  const doneGrouping: DoneGrouping =
    doneGroupChoice !== "none" && doneGroupings.includes(doneGroupChoice) ? doneGroupChoice : "none";
  const doneGroups = groupDone(doneResults, doneGrouping, doneAccounts).filter((g) => g.tasks.length > 0);

  // Status shows only when it can split the list: two statuses or more. Someone whose tasks share one status (an
  // Authoriser with only Pending Approval) has nothing to filter, so the control isn't there (designer, 2026-12-07).
  const statusOptions: ("all" | TaskFilter)[] = ["all", ...present];
  const outcomeOptions: ("all" | DoneOutcome)[] = ["all", ...outcomes];

  function resetFilters() {
    setKind("all");
    setState("populated");
  }

  return (
    <div className="flex flex-col gap-10">
      <PageHeader title="Tasks" />
      <StateSwitcher section="13.1" states={LIST_STATES} value={state} onChange={setState} labels={LIST_STATE_LABEL} />

      <section className="flex flex-col gap-4">
        {/* One row, always the same four controls on both sides (designer, 2026-12-07): the tabs, Status, Group by and
            the order. Their options follow what the side holds, but no control appears or disappears. */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* If the row runs out of width, the right-hand group wraps to a new line that starts at the left. */}
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl
              aria-label="Tasks"
              value={view}
              onChange={setView}
              options={[
                { value: "waiting", label: "Incomplete", count: tasks.length },
                { value: "done", label: "Completed", count: done.length },
              ]}
            />
            {view === "waiting" && present.length > 1 && (
              <Select value={kind} onValueChange={(v) => v && setKind(v as "all" | TaskFilter)}>
                <SelectTrigger size="md" aria-label="Status" className="w-auto">
                  {kind === "all" ? "Status" : FILTER_LABEL[kind]}
                </SelectTrigger>
                <SelectContent>
                  {statusOptions.map((f) => (
                    <SelectItem key={f} value={f} label={f === "all" ? "All" : FILTER_LABEL[f]}>
                      <span className="flex w-full items-center justify-between gap-6">
                        {f === "all" ? "All" : FILTER_LABEL[f]}
                        <span className="tabular text-muted-foreground">
                          {f === "all" ? tasks.length : tasks.filter((t) => filterFor(t) === f).length}
                        </span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {view === "done" && outcomes.length > 1 && (
              <Select value={outcome} onValueChange={(v) => v && setOutcome(v as "all" | DoneOutcome)}>
                <SelectTrigger size="md" aria-label="Status" className="w-auto">
                  {outcome === "all" ? "Status" : OUTCOME_LABEL[outcome]}
                </SelectTrigger>
                <SelectContent>
                  {outcomeOptions.map((o) => (
                    <SelectItem key={o} value={o} label={o === "all" ? "All" : OUTCOME_LABEL[o]}>
                      <span className="flex w-full items-center justify-between gap-6">
                        {o === "all" ? "All" : OUTCOME_LABEL[o]}
                        <span className="tabular text-muted-foreground">
                          {o === "all" ? done.length : done.filter((d) => d.outcome === o).length}
                        </span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
          {view === "waiting" && (
            <div className="flex flex-wrap items-center gap-2">
              <Select value={grouping} onValueChange={(v) => v && setGrouping(v as Grouping)}>
                <SelectTrigger size="md" aria-label="Group by" className="w-auto">
                  <span className="flex items-center gap-2">
                    <Layers size={15} aria-hidden="true" className="text-muted-foreground" />
                    {grouping === "none" ? "Group by" : GROUPING_LABEL[grouping]}
                  </span>
                </SelectTrigger>
                <SelectContent align="end">
                  {[...groupings, "none" as const].map((g) => (
                    <SelectItem key={g} value={g} label={GROUPING_LABEL[g]}>
                      {GROUPING_LABEL[g]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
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
          )}
          {view === "done" && (
            <div className="flex flex-wrap items-center gap-2">
              <Select value={doneGrouping} onValueChange={(v) => v && setDoneGrouping(v as DoneGrouping)}>
                <SelectTrigger size="md" aria-label="Group by" className="w-auto">
                  <span className="flex items-center gap-2">
                    <Layers size={15} aria-hidden="true" className="text-muted-foreground" />
                    {doneGrouping === "none" ? "Group by" : DONE_GROUPING_LABEL[doneGrouping]}
                  </span>
                </SelectTrigger>
                <SelectContent align="end">
                  {[...doneGroupings, "none" as const].map((g) => (
                    <SelectItem key={g} value={g} label={DONE_GROUPING_LABEL[g]}>
                      {DONE_GROUPING_LABEL[g]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={doneOrder} onValueChange={(v) => v && setDoneOrder(v as DoneOrder)}>
                <SelectTrigger size="md" aria-label="Order" className="w-auto">
                  <span className="flex items-center gap-2">
                    <ArrowUpDown size={15} aria-hidden="true" className="text-muted-foreground" />
                    <SelectValue />
                  </span>
                </SelectTrigger>
                <SelectContent align="end">
                  {(Object.keys(DONE_ORDER_LABEL) as DoneOrder[]).map((o) => (
                    <SelectItem key={o} value={o} label={DONE_ORDER_LABEL[o]}>
                      {DONE_ORDER_LABEL[o]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>

        {view === "done" && (
          <>
            {done.length === 0 && (
              <TrueEmptyState
                illustration="caught-up"
                title="Nothing decided yet"
                description={
                  <>
                    Completed keeps the last {DONE_DAYS} days. Older decisions are in{" "}
                    <Link href="/business/transactions" className="underline underline-offset-4 transition-colors duration-hover hover:text-foreground">
                      Transaction History
                    </Link>
                    .
                  </>
                }
              />
            )}
            {done.length > 0 && doneGrouping === "none" ? (
              <ul className="flex flex-col divide-y divide-border">
                {doneResults.map((d) => (
                  <DoneRow key={`${d.kind}-${d.id}`} task={d} />
                ))}
              </ul>
            ) : done.length > 0 ? (
              <div className="flex flex-col gap-3">
                {doneGroups.map((g) => {
                  const open = !folded.has(`done-${g.key}`);
                  return (
                    <section key={g.key} className="flex flex-col gap-1">
                      <button
                        type="button"
                        aria-expanded={open}
                        onClick={() => toggleFold(`done-${g.key}`)}
                        className="flex min-h-10 cursor-pointer items-center gap-2 rounded-xl bg-[var(--tile)] px-4 text-left text-body font-medium text-foreground transition-colors duration-hover hover:bg-[var(--tile-hover)]"
                      >
                        <ChevronRight
                          size={16}
                          aria-hidden="true"
                          className={`text-muted-foreground transition-transform duration-hover ${open ? "rotate-90" : ""}`}
                        />
                        {g.label}
                        <span className="tabular font-normal text-muted-foreground">{g.tasks.length}</span>
                      </button>
                      {open && (
                        <ul className="flex flex-col divide-y divide-border">
                          {g.tasks.map((d) => (
                            <DoneRow key={`${d.kind}-${d.id}`} task={d} grouped />
                          ))}
                        </ul>
                      )}
                    </section>
                  );
                })}
              </div>
            ) : null}
            {done.length > 0 && (
              <p className="text-caption text-muted-foreground">
                Completed keeps the last {DONE_DAYS} days. Older decisions are in{" "}
                <Link href="/business/transactions" className="underline underline-offset-4 transition-colors duration-hover hover:text-foreground">
                Transaction History
                </Link>
                .
              </p>
            )}
          </>
        )}

        {view === "waiting" && (
          <>
        {effective === "loading" && !(rows.length > 0) && <ListSkeleton rows={4} />}

        {effective === "error" && (
          <ListErrorState
            onRetry={() => setState("populated")}
            description="We could not load your tasks. Nothing has been approved, returned or changed. Try again."
          />
        )}

        {effective === "empty" && (
          <TrueEmptyState
            illustration="caught-up"
            title="Nothing needs you"
            description="Payments and changes waiting on you show here: to approve, returned to you or failed."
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
            {grouping === "none" || effective === "partial-load" ? (
              <ul className="flex flex-col divide-y divide-border">
                {rows.map((task) => (
                  <TaskRow key={`${task.kind}-${task.id}`} task={task} />
                ))}
              </ul>
            ) : (
              <div className="flex flex-col gap-3">
                {groups.map((g) => {
                  const open = !folded.has(g.key);
                  return (
                    <section key={g.key} className="flex flex-col gap-1">
                      <button
                        type="button"
                        aria-expanded={open}
                        onClick={() => toggleFold(g.key)}
                        className="flex min-h-10 cursor-pointer items-center gap-2 rounded-xl bg-[var(--tile)] px-4 text-left text-body font-medium text-foreground transition-colors duration-hover hover:bg-[var(--tile-hover)]"
                      >
                        <ChevronRight
                          size={16}
                          aria-hidden="true"
                          className={`text-muted-foreground transition-transform duration-hover ${open ? "rotate-90" : ""}`}
                        />
                        {g.label}
                        <span className="tabular font-normal text-muted-foreground">{g.tasks.length}</span>
                      </button>
                      {open && (
                        <ul className="flex flex-col divide-y divide-border">
                          {g.tasks.map((task) => (
                            <TaskRow key={`${task.kind}-${task.id}`} task={task} grouped />
                          ))}
                        </ul>
                      )}
                    </section>
                  );
                })}
              </div>
            )}
            {effective === "partial-load" && <PartialLoadFooter />}
          </Skeleton>
        )}
          </>
        )}
      </section>
    </div>
  );
}

/**
 * One task: what to do, any badge, the amount, and the date that "View" replaces on hover. In a plain list its hover
 * reaches past the text into the page margin; inside a group it stays within the group's filled header, edge to edge.
 */
function TaskRow({ task, grouped = false }: { task: Task; grouped?: boolean }) {
  return (
    <li>
      <Link
        href={task.href}
        className={`group flex items-center gap-4 rounded-xl px-4 py-4 transition-colors duration-hover hover:bg-item-hover ${grouped ? "" : "-mx-4"}`}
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
              {task.held === "over-limit"
                ? "Above your limit"
                : task.held === "short-funds"
                  ? `Not enough in ${task.heldAccount}`
                  : "Over today's limit"}
            </Badge>
          )}
        </span>
        <span className="flex shrink-0 flex-col items-end gap-0.5 sm:flex-row sm:items-center sm:gap-10">
          {task.amount !== undefined && (
            <span className="tabular text-body text-foreground">{formatMoney(task.amount, task.currency, true)}</span>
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
  );
}

/** Done split into folding sections: by what happened, or by the account it left (user changes, no account, last). */
function groupDone(
  list: DoneTask[],
  by: DoneGrouping,
  accounts: { id: string; name: string }[],
): { key: string; label: string; tasks: DoneTask[] }[] {
  if (by === "outcome") {
    return DONE_OUTCOMES.map((o) => ({ key: o, label: OUTCOME_LABEL[o], tasks: list.filter((d) => d.outcome === o) }));
  }
  if (by === "account") {
    return [
      ...accounts.map((a) => ({ key: a.id, label: a.name, tasks: list.filter((d) => d.accountId === a.id) })),
      { key: "none", label: "People and Access", tasks: list.filter((d) => !d.accountId) },
    ];
  }
  return [{ key: "all", label: "", tasks: list }];
}

/** One decided task: what it was, and on a second line what happened, then the amount and when it was decided. */
function DoneRow({ task, grouped = false }: { task: DoneTask; grouped?: boolean }) {
  return (
    <li>
      <Link
        href={task.href}
        className={`group flex items-center gap-4 rounded-xl px-4 py-4 transition-colors duration-hover hover:bg-item-hover ${grouped ? "" : "-mx-4"}`}
      >
        <KindIcon kind={task.outcome === "returned" ? "returned" : (task.approvalType ?? "payment")} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="min-w-0 truncate text-body text-foreground">{task.subject}</span>
          <span className="min-w-0 truncate text-caption text-muted-foreground">{task.line}</span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-0.5 sm:flex-row sm:items-center sm:gap-10">
          {task.amount !== undefined && (
            <span className="tabular text-body text-foreground">{formatMoney(task.amount, task.currency, true)}</span>
          )}
          <span className="tabular whitespace-nowrap text-caption text-muted-foreground sm:min-w-16 sm:text-right sm:text-body">
            {formatShortDate(task.at.slice(0, 10))}
          </span>
        </span>
      </Link>
    </li>
  );
}
