/**
 * Approval queue and trade-finance versions (13.4, 13.5): business banking only. Personal banking has no
 * approver, so nothing in `mock-data` or the personal screens reads this.
 */

import type { TradeApprovalState } from "../states";
import type { Actor } from "../roles";
import { findBusinessAccount } from "./accounts";
import { approvalPath, canSeeAccount, dailyRoom, paymentLimitFor, type DailyLimitScope } from "./controls";
import { approvalStepsFor, type ApprovalStepKind } from "./roles";

/* ── Approval queue ────────────────────────────────────────────────────────── */

/**
 * A request moves through its assigned Authoriser steps in order (BRL-09). Each Authoriser must be within their limit
 * and must not have submitted or already approved it (BRL-04). Any Authoriser may return it with a comment (BRL-10);
 * only the last approval releases the money. There is no separate Reviewer step (designer, 2026-12-07).
 */
export interface ApprovalStep {
  kind: ApprovalStepKind;
  /** The signatory assigned to this step, when the mandate names one. */
  assignedTo?: string;
  /** Who took the step, once taken. */
  by?: string;
  at?: string;
  comment?: string;
}

export interface ApprovalEvent {
  by: string;
  role: "Initiator" | "Authoriser";
  action: "submitted" | "authorised" | "returned";
  at: string;
  comment?: string;
}

export interface ApprovalItem {
  id: string;
  reference: string;
  type: "payment" | "trade";
  description: string;
  counterparty: string;
  currency: string;
  amount: number;
  /** The account it would leave. Only people who can see that account see the request (UAR-05). */
  accountId?: string;
  /** Set when the request is a bulk batch: the approver sees its lines, and release pays each one. */
  batchId?: string;
  submittedBy: string;
  submittedAt: string;
  priority: "standard" | "urgent";
  steps: ApprovalStep[];
  /** Index into `steps` of the step waiting now. */
  current: number;
  status: "open" | "returned" | "authorised";
  trail: ApprovalEvent[];
}

function assignedSteps(kinds: ApprovalStepKind[], submittedBy: string): ApprovalStep[] {
  const path = approvalPath(submittedBy);
  return kinds.map((kind, index) => ({ kind, assignedTo: path[index]?.assignedTo }));
}

function seed(item: Omit<ApprovalItem, "steps" | "current" | "status" | "trail">, steps: ApprovalStepKind[]): ApprovalItem {
  return {
    ...item,
    steps: assignedSteps(steps, item.submittedBy),
    current: 0,
    status: "open",
    trail: [{ by: item.submittedBy, role: "Initiator", action: "submitted", at: item.submittedAt }],
  };
}

export const APPROVAL_QUEUE: ApprovalItem[] = [
  // Waiting for an Authoriser
  seed(
    {
      id: "apr-001",
      reference: "NIB-2026-884260",
      type: "payment",
      description: "Equipment purchase — Volta Machinery",
      counterparty: "Volta Machinery Ltd",
      currency: "GHS",
      amount: 96_000.0,
      accountId: "acc-001",
      submittedBy: "Ransford Gyasi",
      submittedAt: "2026-08-11 09:14",
      priority: "standard",
    },
    ["authorise"],
  ),
  // Urgent, waiting for an Authoriser
  seed(
    {
      id: "apr-002",
      reference: "NIB-2026-884288",
      type: "payment",
      description: "Quarterly beneficiary settlement",
      counterparty: "Accra Fabrics Ltd",
      currency: "GHS",
      amount: 480_000.0,
      accountId: "acc-001",
      submittedBy: "Ransford Gyasi",
      submittedAt: "2026-08-11 10:02",
      priority: "urgent",
    },
    ["authorise"],
  ),
  // Above the Authoriser's limit
  seed(
    {
      id: "apr-005",
      reference: "NIB-2026-884301",
      type: "payment",
      description: "Spinning machine deposit — Kumasi Engineering",
      counterparty: "Kumasi Engineering Works",
      currency: "GHS",
      amount: 720_000.0,
      accountId: "acc-001",
      submittedBy: "Ransford Gyasi",
      submittedAt: "2026-08-11 12:40",
      priority: "standard",
    },
    ["authorise"],
  ),
  // A smaller one on the Ho account
  seed(
    {
      id: "apr-006",
      reference: "NIB-2026-884315",
      type: "payment",
      description: "Dye and chemicals — Tema Chem Supplies",
      counterparty: "Tema Chem Supplies",
      currency: "GHS",
      amount: 18_450.0,
      accountId: "acc-002",
      submittedBy: "Ransford Gyasi",
      submittedAt: "2026-08-12 08:55",
      priority: "standard",
    },
    ["authorise"],
  ),
  // Trade requests: authorise only (trade is not in BRD v2; kept as it was)
  seed(
    {
      id: "apr-003",
      reference: "TRD-2026-00421",
      type: "trade",
      description: "Letter of credit — cotton import Q3",
      counterparty: "Shenzhen Textile Group",
      currency: "USD",
      amount: 210_000.0,
      accountId: "acc-003",
      submittedBy: "Ransford Gyasi",
      submittedAt: "2026-08-10 16:41",
      priority: "standard",
    },
    ["authorise"],
  ),
  seed(
    {
      id: "apr-004",
      reference: "TRD-2026-00423",
      type: "trade",
      description: "Documentary collection — machinery parts",
      counterparty: "Hamburg Werke GmbH",
      currency: "USD",
      amount: 74_500.0,
      accountId: "acc-003",
      submittedBy: "Yaw Oppong",
      submittedAt: "2026-08-11 08:30",
      priority: "standard",
    },
    ["authorise"],
  ),
];

// Sent back by the Authoriser: the initiator sees the comment on the receipt and can edit and resubmit
const SENT_BACK = seed(
  {
    id: "apr-007",
    reference: "NIB-2026-884244",
    type: "payment",
    description: "Invoice 2231 — Bonwire Kente Weavers",
    counterparty: "Bonwire Kente Weavers",
    currency: "GHS",
    amount: 62_750.0,
    accountId: "acc-001",
    submittedBy: "Ransford Gyasi",
    submittedAt: "2026-08-10 14:22",
    priority: "standard",
  },
  ["authorise"],
);
SENT_BACK.status = "returned";
SENT_BACK.trail.push({
  by: "Esther Appiah",
  role: "Authoriser",
  action: "returned",
  at: "2026-08-10 16:05",
  comment: "The invoice says 2,500 metres, not 3,000. Please correct the amount and attach the revised invoice.",
});
APPROVAL_QUEUE.push(SENT_BACK);

/**
 * A request with a history, built from what happened after it was submitted, so the queue, the trail and each
 * step agree. A return goes back to the initiator; a later "submitted" is the corrected version starting the
 * path again.
 */
type Happened = Omit<ApprovalEvent, "role"> & { role?: ApprovalEvent["role"] };

function history(
  item: Omit<ApprovalItem, "steps" | "current" | "status" | "trail">,
  kinds: ApprovalStepKind[],
  events: Happened[],
): ApprovalItem {
  const result: ApprovalItem = {
    ...item,
    steps: assignedSteps(kinds, item.submittedBy),
    current: 0,
    status: "open",
    trail: [{ by: item.submittedBy, role: "Initiator", action: "submitted", at: item.submittedAt }],
  };
  for (const e of events) {
    const step = result.steps[result.current];
    if (e.action === "submitted") {
      result.steps = assignedSteps(kinds, item.submittedBy);
      result.current = 0;
      result.status = "open";
      result.trail.push({ ...e, role: "Initiator" });
    } else if (e.action === "returned") {
      result.status = "returned";
      result.trail.push({ ...e, role: e.role ?? "Authoriser" });
    } else {
      Object.assign(step, { by: e.by, at: e.at, comment: e.comment });
      const last = result.current === kinds.length - 1;
      result.trail.push({ ...e, role: e.role ?? "Authoriser" });
      if (last) result.status = "authorised";
      else result.current += 1;
    }
  }
  return result;
}

/*
 * More requests, so every role has something in each state (designer, 2026-12-06):
 *
 *   Authoriser (Esther)     urgent, short of funds, the Super Admin's own (only she can take it), a resubmission
 *   Super Admin (Yaw)       authorises others' payments; his own is waiting, and one came back to him
 *   Initiator (Ransford)    payments at every step, two returned with comments, one Processing, one Completed
 *   Viewer (Efua)           every status on the cedi accounts' history
 */
APPROVAL_QUEUE.push(
  // Urgent, waiting for an Authoriser
  history(
    {
      id: "apr-008",
      reference: "NIB-2026-884322",
      type: "payment",
      description: "Fleet haulage, August — Kente Transport",
      counterparty: "Kente Transport Services",
      currency: "GHS",
      amount: 74_200,
      accountId: "acc-001",
      submittedBy: "Ransford Gyasi",
      submittedAt: "2026-08-12 09:30",
      priority: "urgent",
    },
    ["authorise"],
    [],
  ),
  // The Super Admin's own payment: only Esther can take it
  history(
    {
      id: "apr-010",
      reference: "NIB-2026-884327",
      type: "payment",
      description: "Generator servicing — Powerline Ghana",
      counterparty: "Powerline Ghana Ltd",
      currency: "GHS",
      amount: 155_000,
      accountId: "acc-001",
      submittedBy: "Yaw Oppong",
      submittedAt: "2026-08-12 10:15",
      priority: "standard",
    },
    ["authorise"],
    [],
  ),
  // The Ho account is short: it waits until money is moved in
  history(
    {
      id: "apr-011",
      reference: "NIB-2026-884334",
      type: "payment",
      description: "Cotton yarn — Northern Ginneries",
      counterparty: "Northern Ginneries Ltd",
      currency: "GHS",
      amount: 380_000,
      accountId: "acc-002",
      submittedBy: "Ransford Gyasi",
      submittedAt: "2026-08-12 11:05",
      priority: "standard",
    },
    ["authorise"],
    [],
  ),
  // Waiting for an Authoriser: Esther or the Super Admin
  history(
    {
      id: "apr-012",
      reference: "NIB-2026-884340",
      type: "payment",
      description: "Warehouse rent, Q4 — Spintex Properties",
      counterparty: "Spintex Properties Ltd",
      currency: "GHS",
      amount: 220_000,
      accountId: "acc-001",
      submittedBy: "Ransford Gyasi",
      submittedAt: "2026-08-12 13:20",
      priority: "standard",
    },
    ["authorise"],
    [],
  ),
  // Returned by the Authoriser, corrected and resubmitted: waiting for an Authoriser again
  history(
    {
      id: "apr-013",
      reference: "NIB-2026-884198",
      type: "payment",
      description: "Invoice 0815 — Ashanti Packaging",
      counterparty: "Ashanti Packaging Co.",
      currency: "GHS",
      amount: 58_300,
      accountId: "acc-001",
      submittedBy: "Ransford Gyasi",
      submittedAt: "2026-08-08 15:10",
      priority: "standard",
    },
    ["authorise", "authorise"],
    [
      { by: "Esther Appiah", action: "returned", at: "2026-08-09 09:20", comment: "The invoice is addressed to our Tema site. Please attach the one for Kumasi." },
      { by: "Ransford Gyasi", action: "submitted", at: "2026-08-11 15:30", comment: "Kumasi invoice attached." },
    ],
  ),
  // Returned by the Authoriser: back with the initiator
  history(
    {
      id: "apr-014",
      reference: "NIB-2026-884207",
      type: "payment",
      description: "Reactive dyes — Tema Chem Supplies",
      counterparty: "Tema Chem Supplies",
      currency: "GHS",
      amount: 135_000,
      accountId: "acc-001",
      submittedBy: "Ransford Gyasi",
      submittedAt: "2026-08-09 09:40",
      priority: "standard",
    },
    ["authorise"],
    [
      {
        by: "Esther Appiah",
        action: "returned",
        at: "2026-08-10 10:05",
        comment: "Please split this across the two purchase orders, PO-118 and PO-121, so each matches its invoice.",
      },
    ],
  ),
  // Authorised and paid: Completed on the receipt
  history(
    {
      id: "apr-015",
      reference: "NIB-2026-884156",
      type: "payment",
      description: "Fabric printing — Kumasi Print House",
      counterparty: "Kumasi Print House",
      currency: "GHS",
      amount: 88_000,
      accountId: "acc-001",
      submittedBy: "Ransford Gyasi",
      submittedAt: "2026-08-07 10:25",
      priority: "standard",
    },
    ["authorise"],
    [
      { by: "Esther Appiah", action: "authorised", at: "2026-08-07 14:10", comment: "Quantities match the delivery note." },
    ],
  ),
  // Authorised by the Super Admin, still settling: Processing
  history(
    {
      id: "apr-016",
      reference: "NIB-2026-884311",
      type: "payment",
      description: "Canteen supplies — Makola Wholesale",
      counterparty: "Makola Wholesale",
      currency: "GHS",
      amount: 12_400,
      accountId: "acc-002",
      submittedBy: "Ransford Gyasi",
      submittedAt: "2026-08-11 16:50",
      priority: "standard",
    },
    ["authorise"],
    [{ by: "Yaw Oppong", action: "authorised", at: "2026-08-12 09:05" }],
  ),
  // The Super Admin's own payment, returned by the Authoriser: a Returned task for him
  history(
    {
      id: "apr-017",
      reference: "NIB-2026-884229",
      type: "payment",
      description: "Loom spare parts — Takoradi Machine Works",
      counterparty: "Takoradi Machine Works",
      currency: "GHS",
      amount: 41_800,
      accountId: "acc-001",
      submittedBy: "Yaw Oppong",
      submittedAt: "2026-08-10 11:35",
      priority: "standard",
    },
    ["authorise"],
    [
      {
        by: "Esther Appiah",
        action: "returned",
        at: "2026-08-10 15:20",
        comment: "The beneficiary changed banks last month. Please confirm the new account number with them before resubmitting.",
      },
    ],
  ),
);

export function findApproval(id: string): ApprovalItem | undefined {
  return APPROVAL_QUEUE.find((a) => a.id === id);
}

export function findApprovalByReference(reference: string): ApprovalItem | undefined {
  return APPROVAL_QUEUE.find((a) => a.reference === reference);
}

/**
 * The status name of a payment waiting on approval: Pending Approval. The same words as the Tasks filters, the
 * badges and the receipt. Undefined for anything not waiting on an approver.
 */
export function approvalStatusLabel(reference: string): string | undefined {
  const item = findApprovalByReference(reference);
  return item?.status === "open" ? "Pending Approval" : undefined;
}

/**
 * Where a payment of the company's opens (designer, 2026-12-10): while it waits for an Authoriser, its approval page (the path,
 * what was asked, no receipt for money that has not moved); otherwise its receipt. `from` says where the person came from,
 * so Back returns there.
 */
export function transactionHref(t: { id: string; reference: string; state: string }, from: "transactions" | "home" | "account"): string {
  // A failed payment is a task too: its page says what went wrong and how to retry.
  if (t.state.startsWith("failed-")) return `/business/tasks/failed/${t.id}`;
  const item = t.state === "awaiting-approval" || t.state === "returned" ? findApprovalByReference(t.reference) : undefined;
  return (item?.status === "open" || item?.status === "returned") && item.type === "payment" ? `/business/tasks/payment/${item.id}?from=${from}` : `/business/transactions/${t.id}`;
}

/** The step waiting now, or undefined once the request is settled. */
export function currentStep(item: ApprovalItem): ApprovalStep | undefined {
  return item.status === "open" ? item.steps[item.current] : undefined;
}

/**
 * Whether this person can act on the request now, and if not, why. A request reaches someone's queue only when its
 * waiting step is their role's, they can see the account, and they didn't submit it or take an earlier step
 * (BRL-04). Within that, their limit, the company's daily room and the money in the account decide whether they
 * can complete it. Only the last step releases money, so only it is held for a short account.
 */
export type ActEligibility =
  | { ok: true }
  | { ok: false; reason: "over-limit"; limit: number }
  | { ok: false; reason: "over-daily-limit"; room: number; scope: DailyLimitScope }
  | { ok: false; reason: "short-funds"; available: number; accountName: string };

export function inQueueFor(actor: Actor | null | undefined, item: ApprovalItem): boolean {
  if (!actor) return false;
  const step = currentStep(item);
  if (!step || !approvalStepsFor(actor).includes(step.kind)) return false;
  if (step.assignedTo && step.assignedTo !== actor.name) return false;
  if (item.accountId && !canSeeAccount(actor, item.accountId)) return false;
  if (item.submittedBy === actor.name) return false;
  return !item.steps.some((s) => s.by === actor.name);
}

export function queueFor(actor: Actor | null | undefined): ApprovalItem[] {
  return APPROVAL_QUEUE.filter((item) => inQueueFor(actor, item));
}

export function eligibility(actor: Actor | null | undefined, item: ApprovalItem): ActEligibility {
  const limit = paymentLimitFor(actor) ?? Infinity;
  // Trade is in USD on its own track; only GHS payments are held to the GHS limits.
  if (item.currency === "GHS" && item.amount > limit) return { ok: false, reason: "over-limit", limit };
  if (item.currency === "GHS" && currentStep(item)?.kind === "authorise") {
    const { room, scope } = dailyRoom(item.accountId);
    if (item.amount > room) return { ok: false, reason: "over-daily-limit", room, scope };
  }
  const account = item.accountId ? findBusinessAccount(item.accountId) : undefined;
  if (account && account.currency === item.currency && currentStep(item)?.kind === "authorise" && item.amount > account.available) {
    return { ok: false, reason: "short-funds", available: account.available, accountName: account.name };
  }
  return { ok: true };
}

/* ── Trade documents & versions (13.5) ─────────────────────────────────────── */

export interface TradeDocument {
  id: string;
  name: string;
  type: string;
  pages: number;
  uploadedAt: string;
  status: "received" | "missing" | "superseded";
}

export const TRADE_DOCUMENTS: TradeDocument[] = [
  { id: "doc-1", name: "Commercial Invoice", type: "PDF", pages: 3, uploadedAt: "2026-08-10 16:38", status: "received" },
  { id: "doc-2", name: "Bill of Lading", type: "PDF", pages: 2, uploadedAt: "2026-08-10 16:39", status: "received" },
  { id: "doc-3", name: "Packing List", type: "PDF", pages: 4, uploadedAt: "2026-08-10 16:40", status: "received" },
  { id: "doc-4", name: "Certificate of Origin", type: "PDF", pages: 1, uploadedAt: "—", status: "missing" },
  { id: "doc-5", name: "Insurance Certificate", type: "PDF", pages: 2, uploadedAt: "2026-08-10 16:41", status: "received" },
];

export interface TradeVersion {
  version: number;
  submittedAt: string;
  submittedBy: string;
  summary: string;
}

export const TRADE_VERSIONS: TradeVersion[] = [
  { version: 1, submittedAt: "2026-08-04 11:20", submittedBy: "Ransford Gyasi", summary: "Initial submission" },
  { version: 2, submittedAt: "2026-08-08 09:55", submittedBy: "Ransford Gyasi", summary: "Corrected invoice quantity after clarification" },
  { version: 3, submittedAt: "2026-08-10 16:41", submittedBy: "Ransford Gyasi", summary: "Added insurance certificate, revised incoterms" },
];

/** Field-level diff between v(n-1) and v(n) — 13.5 requires a visual diff. */
export interface VersionFieldDiff {
  field: string;
  previous: string;
  current: string;
  changed: boolean;
}

export const VERSION_DIFF: VersionFieldDiff[] = [
  { field: "Goods description", previous: "Raw cotton, grade A", current: "Raw cotton, grade A", changed: false },
  { field: "Quantity", previous: "18,000 kg", current: "16,400 kg", changed: true },
  { field: "Unit price", previous: "USD 7.10 / kg", current: "USD 7.80 / kg", changed: true },
  { field: "Total value", previous: "USD 127,800.00", current: "USD 127,920.00", changed: true },
  { field: "Incoterms", previous: "FOB Shenzhen", current: "CIF Tema", changed: true },
  { field: "Latest shipment date", previous: "2026-09-15", current: "2026-09-15", changed: false },
  { field: "Beneficiary", previous: "Shenzhen Textile Group", current: "Shenzhen Textile Group", changed: false },
];

export const TRADE_APPROVAL_DEFAULT_STATE: TradeApprovalState = "awaiting-decision";
