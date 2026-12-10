/**
 * Business Term Deposits (designer, 2026-12-10): the bank's fixed-term product, opened from a business account. The rates,
 * the minimum and the maturity choices are retail's (`lib/term-deposits.ts`), one table for both. What differs is who
 * decides: an initiator's deposit goes for approval like a payment (the money leaves the account when an Authoriser
 * releases it), a Super Admin within their limit and a sole proprietor open theirs with the one-time code.
 *
 * A deposit that waits is a payment in the queue, so Tasks, the approval page and the ledger need nothing new. Its status is
 * read from that approval, never stored twice. In memory, like the queue: a reload returns to the seeded deposits.
 */

import { useMemo } from "react";
import { MOCK_TODAY, addDays } from "../treasury";
import { rateFor, type DepositInstruction } from "../term-deposits";
import type { Actor } from "../roles";
import { findApproval } from "./approvals";
import { queueChanged, useControlsVersion, canSeeAccount } from "./controls";
import { authoriseOwn, releasesOnSubmit, sendBeneficiaryPayment, submitBeneficiaryPayment } from "./payments";
import { paysWithoutApproval } from "./roles";

export interface BusinessDeposit {
  id: string;
  /** What the person quotes: ten digits. */
  reference: string;
  /** The queue item while it was waiting for approval. Seeded and sole-proprietor deposits have none. */
  approvalId?: string;
  /** The ledger entry the opening posted, so the deposit can open its payment. */
  transactionId?: string;
  accountId: string;
  principal: number;
  rate: number;
  tenureDays: number;
  instruction: DepositInstruction;
  createdOn: string;
  maturity: string;
  submittedBy: string;
}

export type DepositStatus = "active" | "awaiting" | "returned";

/** The demo starts with none (designer, 2026-12-10): Invest opens on its shelf, and a deposit appears when one is opened. */
const DEPOSITS: BusinessDeposit[] = [];

/** Whether it is earning, waiting for an Authoriser, or was sent back. */
export function depositStatus(d: BusinessDeposit): DepositStatus {
  if (!d.approvalId) return "active";
  const item = findApproval(d.approvalId);
  if (!item || item.status === "authorised") return "active";
  return item.status === "returned" ? "returned" : "awaiting";
}

/** The deposits on the accounts this person can see, newest first, re-read whenever the queue moves. */
export function useBusinessDeposits(actor: Actor | null | undefined): BusinessDeposit[] {
  const version = useControlsVersion();
  return useMemo(
    () => DEPOSITS.filter((d) => canSeeAccount(actor, d.accountId)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the version is the signal that the lists changed
    [actor, version],
  );
}

export function findDeposit(id: string): BusinessDeposit | undefined {
  return DEPOSITS.find((d) => d.id === id);
}

export interface NewBusinessDeposit {
  accountId: string;
  principal: number;
  tenureDays: number;
  instruction: DepositInstruction;
}

/** Whether this person's deposit is opened by the code alone, as a payment of theirs would be. */
export function opensDirectly(actor: Actor | null | undefined, amount: number, accountId: string | undefined): boolean {
  return Boolean(actor) && (paysWithoutApproval(actor!.role) || releasesOnSubmit(actor, amount, accountId));
}

/** Open a deposit: straight away when `opensDirectly`, otherwise as a request an Authoriser decides. */
export function openBusinessDeposit(input: NewBusinessDeposit, actor: Actor): { deposit: BusinessDeposit; transactionId: string; released: boolean } {
  const rate = rateFor(input.tenureDays);
  const reference = String(6_021_900_000 + Math.floor(Math.random() * 99_999)).slice(0, 10);
  const request = {
    fromAccountId: input.accountId,
    beneficiaryName: `${input.tenureDays}-day Term Deposit`,
    beneficiaryBank: "GCB Bank",
    beneficiaryAccount: reference,
    amount: input.principal,
    fee: 0,
    method: "deposit",
    reference: `Term deposit · ${input.tenureDays} days`,
    category: "Savings" as const,
  };
  const sole = paysWithoutApproval(actor.role);
  const own = !sole && releasesOnSubmit(actor, input.principal, input.accountId);
  let approvalId: string | undefined;
  let transactionId: string;
  if (sole) {
    transactionId = sendBeneficiaryPayment(request).transaction.id;
  } else {
    const { transaction, approval } = submitBeneficiaryPayment(request, actor.name);
    if (own) authoriseOwn(approval.id, actor.name);
    approvalId = approval.id;
    transactionId = transaction.id;
  }
  const deposit: BusinessDeposit = {
    id: `bd-${Date.now().toString(36)}`,
    reference,
    approvalId,
    transactionId,
    accountId: input.accountId,
    principal: input.principal,
    rate,
    tenureDays: input.tenureDays,
    instruction: input.instruction,
    createdOn: MOCK_TODAY,
    maturity: addDays(MOCK_TODAY, input.tenureDays),
    submittedBy: actor.name,
  };
  DEPOSITS.unshift(deposit);
  queueChanged();
  return { deposit, transactionId, released: sole || own };
}
