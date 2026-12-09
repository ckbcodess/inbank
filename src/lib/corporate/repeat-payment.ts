/**
 * "Pay again" for business banking: the payment screen opened on a copy of an earlier debit. A line from a bulk
 * batch repeats as a single payment, which is the quickest way to fix one failed line (there is no batch correction
 * screen; the rest of the batch is unaffected). A trade record is resubmitted as a new version instead.
 */

import type { Transaction } from "../mock-data";

export function businessRepeatHref(t: Transaction): string | null {
  if (t.direction !== "debit" || t.tradeId) return null;
  // A wallet payment repeats on To Wallet, anything else on To Bank.
  return `/business/payments/${t.paymentMethod === "momo" ? "wallet" : "bank"}?duplicate=${t.id}`;
}
