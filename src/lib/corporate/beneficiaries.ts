/**
 * Business beneficiaries: the company's saved beneficiaries and groups of them (BRD v2 corporate "beneficiaries and
 * groups under maker-checker"; BRL-17, BRL-19). One store for the Beneficiaries page, Single Transfer and Bulk Transfer.
 *
 * A beneficiary's name is looked up from the bank and account number, never typed. A new beneficiary, or new bank details
 * on an old one, waits for an Authoriser before it can be paid from the list: changed account details are how
 * invoice fraud works. Someone who holds both sides (a Super Admin, a sole proprietor) saves it approved.
 *
 * A group is a named set of approved beneficiaries with an amount each. It has no approval of its own: it can only hold
 * approved beneficiaries, and paying it is a bulk batch, which is approved like any payment.
 *
 * Mock data, in memory, like the rest of the prototype's store.
 */

import { MOCK_BANK_CODES, routeSortCode } from "../bank-codes-mock";
import { operatorFromName } from "../operators";
import type { Actor } from "../roles";
import { queueChanged } from "./controls";
import { can } from "./roles";

export interface Beneficiary {
  id: string;
  /** As the receiving bank holds it. */
  name: string;
  bank: string;
  account: string;
  /** Another bank only: how it is paid (gip, ach or ach-nrt) and the sort code that goes with it. */
  method?: string;
  sortCode?: string;
  status: "approved" | "pending" | "returned";
  addedBy: string;
  /** "2026-08-11 10:02" */
  addedAt: string;
  decidedBy?: string;
  decidedAt?: string;
  /** Why the Authoriser returned it. */
  comment?: string;
}

export interface GroupMember {
  beneficiaryId: string;
  amount: number;
}

export interface BeneficiaryGroup {
  id: string;
  name: string;
  members: GroupMember[];
}

export const GCB_BANK = "GCB Bank PLC";

/** Where a payment goes. A saved beneficiary says it by its provider: GCB, another bank, or a wallet network. */
export type Destination = "gcb" | "bank" | "momo";

export function destinationOf(bank: string): Destination {
  if (operatorFromName(bank)) return "momo";
  return /\bGCB\b/i.test(bank) ? "gcb" : "bank";
}

/** How a kind reads on the page: one beneficiary ("GCB Account") and the filter's plural ("GCB Accounts"). */
export const DESTINATION_LABEL: Record<Destination, { one: string; many: string }> = {
  gcb: { one: "GCB Account", many: "GCB Accounts" },
  bank: { one: "Other Bank", many: "Other Banks" },
  momo: { one: "Mobile Wallet", many: "Mobile Wallets" },
};

/** The page that pays this beneficiary, opened with it filled in. */
export const payHref = (b: { id: string; bank: string }) =>
  `/business/payments/${destinationOf(b.bank) === "momo" ? "wallet" : "bank"}?beneficiary=${b.id}`;

/**
 * How a payment to this bank travels. Only another bank in Ghana has a method and sort code (a PAPSS bank has neither);
 * one saved without a method goes by GIP.
 */
export function routeFor(bank: string, method?: string, branchCode?: string): { method?: string; sortCode?: string } {
  if (destinationOf(bank) !== "bank" || !MOCK_BANK_CODES[bank]) return {};
  const by = method || "gip";
  return { method: by, sortCode: routeSortCode(bank, by, branchCode) || undefined };
}

const seed = (id: string, name: string, bank: string, account: string, method?: string, branchCode?: string): Beneficiary => ({
  id,
  name,
  bank,
  account,
  ...routeFor(bank, method, branchCode),
  status: "approved",
  addedBy: "Ransford Gyasi",
  addedAt: "2026-07-02 09:15",
});

const beneficiaries: Beneficiary[] = [
  seed("sup-1", "Accra Fabrics Ltd", "Ecobank Ghana Ltd", "1441002219087"),
  seed("sup-2", "Tema Dye Works", "Absa Bank Ghana Limited", "0119220045518", "ach", "030104"),
  seed("sup-3", "Kumasi Threads Enterprise", "Fidelity Bank Limited", "2400110032764"),
  { ...seed("sup-4", "Volta Packaging Co", "Stanbic Bank", "9040003318820"), status: "pending", addedAt: "2026-08-11 14:20" },
  seed("sup-5", "Madina Haulage Services", GCB_BANK, "1001223478011"),
  seed("sup-6", "Kofi Boateng", "AT Money", "0277456789"),
];

const groups: BeneficiaryGroup[] = [
  {
    id: "grp-1",
    name: "Monthly Materials",
    members: [
      { beneficiaryId: "sup-1", amount: 18_500 },
      { beneficiaryId: "sup-2", amount: 6_200 },
      { beneficiaryId: "sup-3", amount: 9_750 },
    ],
  },
];

let seq = 10;
const nowStamp = () => new Date().toISOString().slice(0, 16).replace("T", " ");
const digits = (s: string) => s.replace(/\D/g, "");

export const listBeneficiaries = (): Beneficiary[] => [...beneficiaries].sort((a, b) => a.name.localeCompare(b.name));
export const listGroups = (): BeneficiaryGroup[] => [...groups].sort((a, b) => a.name.localeCompare(b.name));
export const findBeneficiary = (id: string) => beneficiaries.find((s) => s.id === id);
export const findGroup = (id: string) => groups.find((g) => g.id === id);

/** The saved beneficiary with these bank details, other than `exceptId`. */
export function beneficiaryWith(bank: string, account: string, exceptId?: string): Beneficiary | undefined {
  return beneficiaries.find((s) => s.id !== exceptId && s.bank === bank && digits(s.account) === digits(account));
}

/** Whether what this person saves is usable at once, with no one else to approve it. */
export const approvesOwnBeneficiaries = (actor: Actor | null | undefined) => can(actor, "straight-through");

/** Add a beneficiary, or save new bank details on one. Either way it needs approval unless the person approves their own. */
export function saveBeneficiary(actor: Actor, input: { id?: string; name: string; bank: string; account: string; method?: string; sortCode?: string }): Beneficiary {
  const own = approvesOwnBeneficiaries(actor);
  const at = nowStamp();
  const record: Beneficiary = {
    id: input.id ?? `sup-${++seq}`,
    name: input.name,
    bank: input.bank,
    account: digits(input.account),
    ...(input.method ? { method: input.method, sortCode: input.sortCode } : {}),
    status: own ? "approved" : "pending",
    addedBy: actor.name,
    addedAt: at,
    ...(own ? { decidedBy: actor.name, decidedAt: at } : {}),
  };
  const i = beneficiaries.findIndex((s) => s.id === record.id);
  if (i >= 0) beneficiaries[i] = record;
  else beneficiaries.push(record);
  queueChanged();
  return record;
}

export function decideBeneficiary(id: string, by: string, approve: boolean, comment?: string): void {
  const s = findBeneficiary(id);
  if (!s || s.status !== "pending") return;
  s.status = approve ? "approved" : "returned";
  s.decidedBy = by;
  s.decidedAt = nowStamp();
  s.comment = approve ? undefined : comment;
  queueChanged();
}

/** Removing is immediate: it only takes a payee away. Groups drop it too. */
export function removeBeneficiary(id: string): void {
  const i = beneficiaries.findIndex((s) => s.id === id);
  if (i < 0) return;
  beneficiaries.splice(i, 1);
  for (const g of groups) g.members = g.members.filter((m) => m.beneficiaryId !== id);
  queueChanged();
}

export function saveGroup(input: { id?: string; name: string; members: GroupMember[] }): void {
  const record = { id: input.id ?? `grp-${++seq}`, name: input.name, members: input.members };
  const i = groups.findIndex((g) => g.id === record.id);
  if (i >= 0) groups[i] = record;
  else groups.push(record);
  queueChanged();
}

export function removeGroup(id: string): void {
  const i = groups.findIndex((g) => g.id === id);
  if (i >= 0) groups.splice(i, 1);
  queueChanged();
}
