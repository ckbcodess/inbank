/**
 * One place that decides how an account is named on screen.
 * Business accounts that sit in different zones read "Current Account · HO". Inside business banking the
 * company is already known, so the label carries only what tells the accounts apart. Where the company is
 * not obvious (admin, a user who holds several companies), pass `withCompany` to get
 * "Adinkra Textiles (HO) Current Account". Accounts without a zone keep their plain name.
 */
import type { Account } from "./mock-data";

type Labelled = Pick<Account, "name" | "zone" | "companyName">;

export function accountLabel(account: Labelled, opts?: { withCompany?: boolean }): string {
  if (opts?.withCompany && account.companyName) {
    const company = account.companyName.replace(/\s+(Ltd|Limited|PLC)\.?$/i, "");
    return account.zone ? `${company} (${account.zone}) ${account.name}` : `${company} ${account.name}`;
  }
  return account.zone ? `${account.name} · ${account.zone}` : account.name;
}
