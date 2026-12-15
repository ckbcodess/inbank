/**
 * Pay again for the business home: who the company pays again and again, as tiles that open the payment form already
 * filled in. The ranking is retail's (`lib/pay-again-rank`): it reads the ledger and returns who is likely next. This
 * file only decides which payments can be repeated here and where a tile goes.
 *
 * - **Repeatable:** a completed transfer to a bank account or a mobile money wallet, which the To Bank and To Wallet
 *   forms can reopen on the same recipient. A tax payment, a payroll batch or a biller reference has no account to
 *   reopen, so none of them is suggested.
 * - **Where it opens:** the form on a copy of the latest payment to them (`?duplicate=`), so the amount is filled and
 *   can be changed.
 * - **Not enough history yet:** the company's approved beneficiaries fill the strip, since a saved beneficiary is someone the
 *   company has already said it pays. A beneficiary waiting for approval can't be paid, so it never appears.
 */

import type { Transaction } from "../mock-data";
import { rankPayAgain } from "../pay-again-rank";
import { destinationOf, listBeneficiaries } from "./beneficiaries";
import { businessRepeatHref } from "./repeat-payment";

export interface BusinessPayee {
  /** Stable across amounts, for React keys. */
  key: string;
  name: string;
  /** The bank or wallet network they are paid through. */
  detail: string;
  href: string;
}

const MAX_PAYEES = 6;
const REPEATABLE_METHODS = ["gip", "ach", "ach-nrt", "momo"];

const onlyDigits = (s: string) => s.replace(/\D/g, "");
/** A phone number or account number, as against a biller reference like "ECG-5540021". */
const hasAccountNumber = (t: Transaction) => /^[\d\s]+$/.test(t.counterpartyAccount) && onlyDigits(t.counterpartyAccount).length >= 8;

/** `?from=` opens the form on the account the person is looking at; a repeat of an earlier payment keeps its own. */
function from(href: string, accountId: string): string {
  return `${href}${href.includes("?") ? "&" : "?"}from=${encodeURIComponent(accountId)}`;
}

export function businessPayAgain(records: Transaction[], today: string, accountId: string): BusinessPayee[] {
  const repeatable = records.filter(
    (t) => t.kind === "single" && t.state === "completed" && t.direction === "debit" && REPEATABLE_METHODS.includes(t.paymentMethod ?? "") && hasAccountNumber(t),
  );

  const payees: BusinessPayee[] = [];
  const seen = new Set<string>();
  for (const ranked of rankPayAgain(repeatable, today)) {
    const latest = repeatable
      .filter((t) => t.counterparty === ranked.name)
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    const href = latest && businessRepeatHref(latest);
    if (!href) continue;
    seen.add(ranked.name.toLowerCase());
    payees.push({ key: `paid:${ranked.name.toLowerCase()}`, name: ranked.name, detail: ranked.detail, href: from(href, accountId) });
  }

  for (const s of listBeneficiaries()) {
    if (payees.length >= MAX_PAYEES) break;
    if (s.status !== "approved" || seen.has(s.name.toLowerCase())) continue;
    const rail = destinationOf(s.bank) === "momo" ? "wallet" : "bank";
    payees.push({ key: `saved:${s.id}`, name: s.name, detail: s.bank, href: from(`/business/payments/${rail}?beneficiary=${s.id}`, accountId) });
  }

  return payees.slice(0, MAX_PAYEES);
}
