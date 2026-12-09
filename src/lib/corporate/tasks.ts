/**
 * Tasks: everything waiting on the logged-in business user, in one list (designer, 2026-12-06). The home's strip
 * counts them and the Tasks page (`/business/tasks`; old `/business/approvals` links redirect)
 * lists them. Approvals are one kind among them.
 *
 *   approval      a payment, trade request or new supplier waiting for this person to authorise it
 *   submitted     the person's own payment, waiting for someone else to authorise it (designer, 2026-12-09), so an
 *                 initiator can see what they sent is still in the chain. Nothing for them to do: `needsYou` leaves
 *                 it out of the nav count and of stepping through tasks.
 *   sent-back     the person's own payment, returned with a comment
 *   failed        a payment that didn't go through, for people who can pay again
 *
 * The page and the home strip group them by the same status names as the payment lists (designer, 2026-12-06):
 * Pending Approval (approvals and submitted), Returned (sent back) and Failed. `TaskFilter` is that grouping.
 *
 * Each kind comes from what the person can do, never from a role name, so a Viewer has none and a Super Admin
 * can have all three.
 */

import type { Actor } from "../roles";
import { APPROVAL_QUEUE, currentStep, eligibility, queueFor } from "./approvals";
import { businessTransactions } from "./accounts";
import { TRADE_FINANCE_OPEN } from "../launch";
import { listSuppliers } from "./beneficiaries";
import { canInitiate, isApprover, type ApprovalStepKind } from "./roles";

export type TaskKind = "approval" | "submitted" | "sent-back" | "failed";

export const TASK_KINDS: readonly TaskKind[] = ["approval", "submitted", "sent-back", "failed"] as const;

/** Whether the task waits on the person themself, rather than showing them where their own payment is. */
export function needsYou(task: Pick<Task, "kind">): boolean {
  return task.kind !== "submitted";
}

/** The status a task is filed under: the Tasks page's filter and the strip's `?kind=`, in the approval chain's order. */
export type TaskFilter = "approval" | "returned" | "failed";

export const TASK_FILTERS: readonly TaskFilter[] = ["approval", "returned", "failed"] as const;

export function filterFor(task: Pick<Task, "kind">): TaskFilter {
  if (task.kind === "sent-back") return "returned";
  if (task.kind === "failed") return "failed";
  return "approval";
}

export interface Task {
  id: string;
  kind: TaskKind;
  /** For an approval: the step waiting on this person. */
  step?: ApprovalStepKind;
  /** For an approval: what is being approved, which decides the icon and the screen it opens. */
  approvalType?: "payment" | "trade" | "supplier";
  /** Who it is to, or the supplier waiting: the short form of the sentence. */
  name: string;
  /** What to do, as one sentence: "Authorise a payment to Accra Fabrics Ltd". */
  sentence: string;
  /** The account it leaves or left, for the page's Account filter. */
  accountId?: string;
  /** When it reached the person, sortable ("2026-08-11 10:02" or "2026-08-09"). */
  at: string;
  amount?: number;
  currency?: string;
  href: string;
  urgent: boolean;
  /** Why the person can't complete it today, when they can't. It still waits on them. */
  held?: "over-limit" | "over-daily-limit" | "short-funds";
  /** For a short account: its name, so the row can say "Not enough in Payroll". */
  heldAccount?: string;
}

/** Who has a Tasks page at all: anyone who can start or approve. A Viewer never has a task. */
export function canHaveTasks(actor: Actor | null | undefined): boolean {
  return canInitiate(actor) || isApprover(actor);
}

/** The kinds this person can ever have, for the page's filter. */
export function taskKindsFor(actor: Actor | null | undefined): TaskKind[] {
  const sole = actor?.role === "SOLE_PROPRIETOR";
  return TASK_KINDS.filter((k) => {
    if (k === "approval") return isApprover(actor);
    // A sole proprietor's payments never wait on anyone.
    if (k === "submitted" || k === "sent-back") return canInitiate(actor) && !sole;
    return canInitiate(actor);
  });
}

/**
 * Everything waiting on this person, most pressing first: urgent, then what they can finish now, then the oldest.
 * Read it again whenever the person or the controls change (`useControlsVersion`).
 */
export function tasksFor(actor: Actor | null | undefined): Task[] {
  if (!actor) return [];
  const kinds = new Set(taskKindsFor(actor));
  const records = businessTransactions();
  const tasks: Task[] = [];

  if (kinds.has("approval")) {
    for (const i of queueFor(actor)) {
      if (i.type === "trade" && !TRADE_FINANCE_OPEN) continue;
      const step = currentStep(i)?.kind;
      const e = eligibility(actor, i);
      tasks.push({
        id: i.id,
        kind: "approval",
        step,
        approvalType: i.type,
        name: i.counterparty,
        sentence:
          i.type === "trade" ? `Authorise a trade request for ${i.counterparty}` : `Authorise a payment to ${i.counterparty}`,
        accountId: i.accountId,
        at: i.submittedAt,
        amount: i.amount,
        currency: i.currency,
        href: i.type === "payment" ? `/business/tasks/payment/${i.id}` : `/business/tasks/trade/${i.id}`,
        urgent: i.priority === "urgent",
        held: e.ok ? undefined : e.reason,
        heldAccount: !e.ok && e.reason === "short-funds" ? e.accountName : undefined,
      });
    }
  }

  // New suppliers and changed bank details, approved on the Beneficiaries page.
  if (kinds.has("approval")) {
    for (const s of listSuppliers()) {
      if (s.status !== "pending" || s.addedBy === actor.name) continue;
      tasks.push({
        id: s.id,
        kind: "approval",
        step: "authorise",
        approvalType: "supplier",
        name: s.name,
        sentence: `Approve the supplier ${s.name}`,
        at: s.addedAt,
        href: `/business/beneficiaries?review=${s.id}`,
        urgent: false,
      });
    }
  }

  if (kinds.has("submitted")) {
    for (const i of APPROVAL_QUEUE.filter((x) => x.status === "open" && x.submittedBy === actor.name)) {
      if (i.type === "trade" && !TRADE_FINANCE_OPEN) continue;
      const record = records.find((t) => t.reference === i.reference);
      tasks.push({
        id: i.id,
        kind: "submitted",
        approvalType: i.type,
        name: i.counterparty,
        sentence:
          i.type === "trade"
            ? `Your trade request for ${i.counterparty} is waiting for approval`
            : `Your payment to ${i.counterparty} is waiting for approval`,
        accountId: i.accountId,
        at: i.submittedAt,
        amount: i.amount,
        currency: i.currency,
        href: record ? `/business/transactions/${record.id}` : "/business/transactions",
        urgent: false,
      });
    }
  }

  if (kinds.has("sent-back")) {
    for (const i of APPROVAL_QUEUE.filter((x) => x.status === "returned" && x.submittedBy === actor.name)) {
      const returned = [...i.trail].reverse().find((e) => e.action === "returned");
      const record = records.find((t) => t.reference === i.reference);
      tasks.push({
        id: i.id,
        kind: "sent-back",
        name: i.counterparty,
        sentence: `Edit your payment to ${i.counterparty}`,
        accountId: i.accountId,
        at: returned?.at ?? i.submittedAt,
        amount: i.amount,
        currency: i.currency,
        href: record ? `/business/transactions/${record.id}` : "/business/transactions",
        urgent: false,
      });
    }
  }

  if (kinds.has("failed")) {
    for (const t of records) {
      if (!t.state.startsWith("failed-")) continue;
      if (t.kind === "trade" && !(TRADE_FINANCE_OPEN && actor.tradeEligible)) continue;
      tasks.push({
        id: t.id,
        kind: "failed",
        name: t.counterparty,
        sentence: `Resolve your payment to ${t.counterparty}`,
        accountId: t.accountId,
        at: t.date,
        amount: t.amount,
        currency: t.currency,
        href: `/business/transactions/${t.id}`,
        urgent: false,
      });
    }
  }

  return tasks.sort(
    (a, b) => Number(b.urgent) - Number(a.urgent) || Number(!!a.held) - Number(!!b.held) || a.at.localeCompare(b.at),
  );
}

/* ── Done: what the person decided ──────────────────────────────────────────── */

/** What became of a task the person decided: the Done side's filter and grouping. */
export type DoneOutcome = "authorised" | "returned";

export const DONE_OUTCOMES: readonly DoneOutcome[] = ["authorised", "returned"] as const;

export interface DoneTask {
  id: string;
  kind: "approval";
  approvalType?: "payment" | "trade" | "supplier";
  outcome: DoneOutcome;
  /** What it was, without the verb: "Payment to Accra Fabrics Ltd". */
  subject: string;
  /** What happened, as the row's second line: "Returned to Ransford Gyasi". */
  line: string;
  accountId?: string;
  /** When the person decided it. */
  at: string;
  amount?: number;
  currency?: string;
  href: string;
}

/** How long Done keeps a decision. Older ones are in Transaction History. */
export const DONE_DAYS = 30;

/**
 * Everything this person decided, newest first (designer, 2026-12-07, the Waiting and Done sides of Tasks). An
 * approval counts when the person authorised it or returned it. The line says where it went after them, read from the trail, so it stays honest as
 * others act. The window runs back from the newest decision rather than the clock, because the seeded history is
 * dated earlier than today; with a live backend it runs from today.
 */
export function doneFor(actor: Actor | null | undefined): DoneTask[] {
  if (!actor) return [];
  const done: DoneTask[] = [];

  for (const i of APPROVAL_QUEUE) {
    if (i.type === "trade" && !TRADE_FINANCE_OPEN) continue;
    const mine = [...i.trail].reverse().find((e) => e.by === actor.name && e.action !== "submitted");
    if (!mine) continue;
    const outcome: DoneOutcome = mine.action === "authorised" ? "authorised" : "returned";
    const line = outcome === "authorised" ? "Authorised" : `Returned to ${i.submittedBy}`;
    done.push({
      id: i.id,
      kind: "approval",
      approvalType: i.type,
      outcome,
      subject: i.type === "trade" ? `Trade request for ${i.counterparty}` : `Payment to ${i.counterparty}`,
      line,
      accountId: i.accountId,
      at: mine.at,
      amount: i.amount,
      currency: i.currency,
      href: i.type === "payment" ? `/business/tasks/payment/${i.id}` : `/business/tasks/trade/${i.id}`,
    });
  }

  for (const s of listSuppliers()) {
    // Someone who saved their own approved supplier decided nothing for anyone else.
    if (s.decidedBy !== actor.name || s.addedBy === actor.name || !s.decidedAt) continue;
    const outcome: DoneOutcome = s.status === "returned" ? "returned" : "authorised";
    done.push({
      id: s.id,
      kind: "approval",
      approvalType: "supplier",
      outcome,
      subject: `Supplier ${s.name}`,
      line: outcome === "authorised" ? "Approved" : `Returned to ${s.addedBy}`,
      at: s.decidedAt,
      href: `/business/beneficiaries?review=${s.id}`,
    });
  }

  done.sort((a, b) => b.at.localeCompare(a.at));
  if (!done.length) return done;
  const newest = new Date(done[0].at.slice(0, 10));
  newest.setDate(newest.getDate() - DONE_DAYS);
  const cutoff = newest.toISOString().slice(0, 10);
  return done.filter((d) => d.at.slice(0, 10) >= cutoff);
}
