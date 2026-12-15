/**
 * Business payments: initiators submit for approval; a sole proprietor's payment goes straight out after the code.
 * When an initiator prepares a beneficiary payment, it is recorded as "awaiting approval" on the company's ledger and
 * waits for an Authoriser. Nothing leaves the account until it is authorised. The Authoriser can send it back to the initiator with a comment instead; the ledger
 * entry then reads "sent back" and nothing was debited. Every step settles the same transaction, so the queue,
 * the receipt and the initiator's view tell one story.
 *
 * Someone who holds both sides (a Super Admin) releases their own payment in one step with the code (RTM FR-COR-07):
 * it still gets a queue item and a trail, so the approval history and the daily limits see it like any other.
 *
 * Mock data, in memory: a reload returns to the seeded queue and ledger, like the rest of the prototype's store.
 */

import { APPROVAL_QUEUE, currentStep, type ApprovalItem } from "./approvals";
import { releaseBatch, returnBatch } from "./bulk";
import { approvalPath, dailyRoomLeft, paymentLimitFor, queueChanged, recordRelease } from "./controls";
import { can, paysWithoutApproval } from "./roles";
import { recordTransaction, TRANSACTIONS, type SpendCategory, type Transaction } from "../mock-data";
import { roundMoney } from "../money";
import type { Actor } from "../roles";

export interface BeneficiaryPaymentRequest {
  fromAccountId: string;
  beneficiaryName: string;
  beneficiaryBank: string;
  beneficiaryAccount: string;
  amount: number;
  fee: number;
  /** How it travels: gcb, gip, ach, ach-nrt or momo. */
  method: string;
  /** Another bank only: the bank's sort code on GIP, the branch's on ACH and ACH NRT. */
  sortCode?: string;
  /** What the invoice or reference says; it becomes the payment's narration. */
  reference: string;
  /** The ledger category, where it isn't a beneficiary payment (a term deposit files under Savings). */
  category?: SpendCategory;
}

let sequence = 0;

function stamp(date = new Date()) {
  const day = date.toISOString().slice(0, 10);
  const time = date.toISOString().slice(11, 16);
  return { day, time };
}

function buildBeneficiaryTransaction(
  request: BeneficiaryPaymentRequest,
  state: Transaction["state"],
): { transaction: Transaction; suffix: string } {
  sequence += 1;
  const { day, time } = stamp();
  const suffix = `${Date.now().toString(36)}${sequence}`;
  const reference = `NIB-2026-${String(Math.floor(100000 + Math.random() * 899999))}`;

  const transaction: Transaction = {
    id: `txn-bus-${suffix}`,
    reference,
    date: day,
    time,
    valueDate: day,
    description: request.reference || `Payment to ${request.beneficiaryName}`,
    counterparty: request.beneficiaryName,
    counterpartyAccount: request.beneficiaryAccount,
    counterpartyBank: request.beneficiaryBank,
    sortCode: request.sortCode,
    accountId: request.fromAccountId,
    currency: "GHS",
    amount: roundMoney(request.amount),
    direction: "debit",
    kind: "single",
    state,
    channel: "Internet Banking",
    paymentMethod: request.method,
    fee: request.fee,
    category: request.category ?? "Suppliers",
    profileKind: "CORPORATE",
  };
  return { transaction, suffix };
}

/** Send a beneficiary payment directly (sole proprietors). Goes straight out with state: "pending", no approval queue. */
export function sendBeneficiaryPayment(request: BeneficiaryPaymentRequest): { transaction: Transaction } {
  const { transaction } = buildBeneficiaryTransaction(request, "pending");
  recordTransaction(transaction);
  queueChanged();
  return { transaction };
}

/** Submit a beneficiary payment for approval. Returns the ledger entry and the queue item it created. */
export function submitBeneficiaryPayment(
  request: BeneficiaryPaymentRequest,
  submittedBy: string,
): { transaction: Transaction; approval: ApprovalItem } {
  const { transaction, suffix } = buildBeneficiaryTransaction(request, "awaiting-approval");
  recordTransaction(transaction);

  const submittedAt = `${transaction.date} ${transaction.time ?? ""}`.trim();
  const approval: ApprovalItem = {
    id: `apr-${suffix}`,
    reference: transaction.reference,
    type: "payment",
    description: request.reference ? `${request.reference} — ${request.beneficiaryName}` : `Payment to ${request.beneficiaryName}`,
    counterparty: request.beneficiaryName,
    currency: "GHS",
    amount: roundMoney(request.amount),
    accountId: request.fromAccountId,
    submittedBy,
    submittedAt,
    priority: "standard",
    steps: approvalPath(submittedBy),
    current: 0,
    status: "open",
    trail: [{ by: submittedBy, role: "Initiator", action: "submitted", at: submittedAt }],
  };
  APPROVAL_QUEUE.unshift(approval);

  queueChanged();
  return { transaction, approval };
}

function nowStamp(): string {
  const { day, time } = stamp();
  return `${day} ${time}`;
}

function ledgerEntry(item: ApprovalItem): Transaction | undefined {
  return TRANSACTIONS.find((t) => t.reference === item.reference);
}

/**
 * Take the waiting step. The last step authorises it, and the payment is on its way (pending until it settles). Seeded requests have no ledger entry, so only the queue moves.
 */
export function approveStep(approvalId: string, by: string, comment?: string): ApprovalItem | undefined {
  const item = APPROVAL_QUEUE.find((a) => a.id === approvalId);
  const step = item ? currentStep(item) : undefined;
  if (!item || !step || (step.assignedTo && step.assignedTo !== by)) return undefined;
  const at = nowStamp();
  const note = comment?.trim() || undefined;
  step.by = by;
  step.at = at;
  step.comment = note;

  const last = item.current === item.steps.length - 1;
  if (last) {
    item.status = "authorised";
    item.trail.push({ by, role: "Authoriser", action: "authorised", at, comment: note });
    if (item.currency === "GHS") recordRelease(item.amount, item.accountId);
    if (item.batchId) releaseBatch(item.batchId);
    const txn = ledgerEntry(item);
    if (txn) txn.state = "pending";
  } else {
    item.current += 1;
    // Only if the bank asks for more than one Authoriser ("two to sign"): this one signed, the next is waiting.
    item.trail.push({ by, role: "Authoriser", action: "authorised", at, comment: note });
  }
  queueChanged();
  return item;
}

/** Send the request back to the initiator with a comment (BRL-10). Nothing was debited. */
export function sendBack(approvalId: string, by: string, comment: string): ApprovalItem | undefined {
  const item = APPROVAL_QUEUE.find((a) => a.id === approvalId);
  const step = item ? currentStep(item) : undefined;
  if (!item || !step || (step.assignedTo && step.assignedTo !== by)) return undefined;
  const at = nowStamp();
  item.status = "returned";
  item.trail.push({ by, role: "Authoriser", action: "returned", at, comment: comment.trim() });
  if (item.batchId) returnBatch(item.batchId);
  const txn = ledgerEntry(item);
  if (txn) {
    txn.state = "returned";
    txn.failureReason = comment.trim();
  }
  queueChanged();
  return item;
}

/**
 * Whether this person's own payment leaves in one step (RTM FR-COR-07): they hold both initiating and authorising
 * rights, the amount is within their limit, and today's room on the account covers it. Otherwise it goes down the
 * usual approval path. A sole proprietor pays directly instead, outside the company limits.
 */
export function releasesOnSubmit(
  actor: Pick<Actor, "id" | "role"> | null | undefined,
  amount: number,
  accountId: string | undefined,
): boolean {
  if (!actor || paysWithoutApproval(actor.role) || !can(actor, "straight-through")) return false;
  const limit = paymentLimitFor(actor);
  return limit !== undefined && amount <= limit && amount <= dailyRoomLeft(accountId);
}

/**
 * Release a payment its initiator may authorise themselves: every step is theirs, the trail says so, the daily
 * limits count it, and a batch's lines go out. Call it straight after submitting, once `releasesOnSubmit` agreed.
 */
export function authoriseOwn(approvalId: string, by: string): ApprovalItem | undefined {
  const item = APPROVAL_QUEUE.find((a) => a.id === approvalId);
  if (!item || item.status !== "open") return undefined;
  const at = nowStamp();
  item.steps = [{ kind: "authorise", assignedTo: by, by, at }];
  item.current = 0;
  item.status = "authorised";
  item.trail.push({ by, role: "Authoriser", action: "authorised", at });
  if (item.currency === "GHS") recordRelease(item.amount, item.accountId);
  if (item.batchId) releaseBatch(item.batchId);
  const txn = ledgerEntry(item);
  if (txn) txn.state = "pending";
  queueChanged();
  return item;
}
