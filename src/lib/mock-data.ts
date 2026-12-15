/**
 * Mock domain data for the NIBS MVP prototype.
 *
 * No backend — every screen reads from here so the state models in section 13
 * can be exercised directly from the UI.
 */

import type { CardScheme } from "@/lib/card-schemes";
import { toLocalMobile } from "./phone";
import { DEFAULT_PROFILE_KIND, rowKind, type ProfileKind } from "./profile";
import type { Actor, Profile } from "./roles";
import type { TransactionKind, TransactionState } from "./states";
import type { CORPORATE_CATEGORIES } from "./corporate/ledger";
import {
  CORPORATE_ACCOUNTS,
  CORPORATE_ACTORS,
  CORPORATE_CARD_TRANSACTIONS,
  CORPORATE_CARDS,
  CORPORATE_STANDING_INSTRUCTIONS,
  CORPORATE_TRANSACTIONS,
} from "./corporate/ledger";

/* ── Actors ────────────────────────────────────────────────────────────────── */

export const RETAIL_PROFILE: Profile = {
  id: "prof-retail",
  kind: "RETAIL",
  name: "Personal Banking",
  reference: "∗∗∗∗ 5610",
};

export const CLEAN_PROFILE: Profile = {
  id: "prof-clean",
  kind: "RETAIL",
  name: "Personal Banking",
  reference: "∗∗∗∗ 0001",
};

export const SINGLE_PROFILE: Profile = {
  id: "prof-single",
  kind: "RETAIL",
  name: "Personal Banking",
  reference: "∗∗∗∗ 3130",
};

const JOINT_PROFILE: Profile = {
  id: "prof-joint",
  kind: "RETAIL",
  name: "Samuel Quartey & Esther Appiah (Joint)",
  reference: "JOINT-8844",
};

/**
 * Demo identities. Each is a separate credential — per section 12.1 no identity
 * spans both shells, which is why internal staff carry no profiles.
 */
export const ACTORS: Actor[] = [
  {
    id: "u-retail",
    name: "Ransford Gyasi",
    email: "ransford.gyasi@example.com",
    phone: "0244123821",
    role: "RETAIL_CUSTOMER",
    shell: "customer",
    profiles: [RETAIL_PROFILE],
    tradeEligible: false,
  },
  {
    id: "u-clean",
    name: "Samuel Quartey",
    email: "samuel.quartey@example.com",
    phone: "0244000001",
    role: "RETAIL_CUSTOMER",
    shell: "customer",
    profiles: [CLEAN_PROFILE],
    tradeEligible: false,
  },
  {
    id: "u-single",
    name: "Ishmael Gyan",
    email: "ishmael.gyan@example.com",
    phone: "0551200313",
    role: "RETAIL_CUSTOMER",
    shell: "customer",
    profiles: [SINGLE_PROFILE],
    tradeEligible: false,
  },
  {
    id: "u-joint",
    name: "Samuel Quartey",
    email: "samuel.quartey@example.com",
    phone: "0244200311",
    role: "RETAIL_CUSTOMER",
    shell: "customer",
    profiles: [RETAIL_PROFILE, JOINT_PROFILE],
    tradeEligible: false,
  },
  {
    id: "u-joint-either",
    name: "Elias Ayettey",
    email: "elias.ayettey@example.com",
    phone: "0244200312",
    role: "RETAIL_CUSTOMER",
    shell: "customer",
    profiles: [RETAIL_PROFILE],
    tradeEligible: false,
  },
  {
    id: "u-abena",
    name: "Abena Osei (Mobile App)",
    email: "abena.osei@example.com",
    phone: "0551200313",
    role: "RETAIL_CUSTOMER",
    shell: "customer",
    profiles: [RETAIL_PROFILE],
    tradeEligible: false,
  },
  {
    id: "u-kofi",
    name: "Kofi Mensah (COOS)",
    email: "kofi.mensah@example.com",
    phone: "0201200314",
    role: "RETAIL_CUSTOMER",
    shell: "customer",
    profiles: [RETAIL_PROFILE],
    tradeEligible: false,
  },
  {
    id: "u-yaw",
    name: "Yaw Oppong (New Device)",
    email: "yaw.oppong@example.com",
    phone: "0541200315",
    role: "RETAIL_CUSTOMER",
    shell: "customer",
    profiles: [RETAIL_PROFILE],
    tradeEligible: false,
  },
  ...CORPORATE_ACTORS,
  {
    id: "u-tradeofficer",
    name: "Nana Addo",
    email: "nana.addo@bank.internal",
    phone: "0244400511",
    role: "TRADE_OFFICER",
    shell: "admin",
    profiles: [],
    tradeEligible: false,
  },
  {
    id: "u-ops",
    name: "Abena Owusu",
    email: "abena.owusu@bank.internal",
    phone: "0244400512",
    role: "OPERATIONS_USER",
    shell: "admin",
    profiles: [],
    tradeEligible: false,
  },
  {
    id: "u-bankadmin",
    name: "Kofi Asante",
    email: "kofi.asante@bank.internal",
    phone: "0244400513",
    role: "BANK_ADMIN",
    shell: "admin",
    profiles: [],
    tradeEligible: false,
  },
  {
    id: "u-rm",
    name: "Kwame Asante",
    email: "kwame.asante@bank.internal",
    phone: "0244400514",
    role: "RELATIONSHIP_MANAGER",
    shell: "admin",
    profiles: [],
    tradeEligible: false,
  },
  // Appended, not inserted: the login fallback indexes into ACTORS.
  {
    id: "u-legacy",
    name: "Justice Oduro",
    email: "justice.oduro@example.com",
    phone: "0551234118",
    role: "RETAIL_CUSTOMER",
    shell: "customer",
    profiles: [RETAIL_PROFILE],
    tradeEligible: false,
  },
];

/** Login is by registered mobile; any common way of typing it matches. */
export function findActorByPhone(phone: string): Actor | undefined {
  const local = toLocalMobile(phone);
  return local ? ACTORS.find((a) => a.phone === local) : undefined;
}

/* ── Accounts ──────────────────────────────────────────────────────────────── */

export interface AccountSignatory {
  name: string;
  role: string;
  email: string;
  mobile: string;
  specimenUrl?: string;
}

export interface Account {
  id: string;
  name: string;
  number: string;
  type: "Current" | "Savings" | "Foreign Currency" | "Wallet" | "Virtual";
  currency: string;
  balance: number;
  available: number;
  status: "Active" | "Dormant";
  profileKind?: ProfileKind;
  isJoint?: boolean;
  jointHolders?: string[];
  mandate?: "Either to sign" | "Both to sign" | "Any two to sign" | string;
  companyName?: string;
  /** Business accounts only: where the account is held (Head Office, Kumasi). Part of the account's `name`; kept as data for grouping. */
  zone?: string;
  /** Business accounts: the product line shown under the name ("Commercial Current"). Falls back to `type`. */
  product?: string;
  relationshipManager?: { name: string; email: string; phone: string } | null;
  signatories?: AccountSignatory[];
  /**
   * Only reachable through a Dev Mode customer configuration on `/accounts`
   * (wallet customer, dormant account, just-migrated). Resolvable by id so
   * account detail links work, but never listed for the logged-in profile.
   */
  scenarioOnly?: boolean;
}

export const ACCOUNTS: Account[] = [
  {
    id: "acc-personal",
    name: "Current Account",
    number: "1001482145610",
    type: "Current",
    currency: "GHS",
    balance: 42_300.0,
    available: 42_300.0,
    status: "Active",
    profileKind: "RETAIL",
    isJoint: false,
  },
  ...CORPORATE_ACCOUNTS,
  {
    id: "acc-ret-001",
    name: "Savings Account",
    number: "4001992211000",
    type: "Savings",
    currency: "GHS",
    balance: 14_250.0,
    available: 14_250.0,
    status: "Active",
    profileKind: "RETAIL",
  },
  // Ishmael Gyan's only GCB account (the single-account persona). The rest of its history stays on this id.
  {
    id: "acc-single-001",
    name: "Current Account",
    number: "4001551203130",
    type: "Current",
    currency: "GHS",
    balance: 4_250.0,
    available: 4_250.0,
    status: "Active",
    profileKind: "RETAIL",
  },
  {
    id: "acc-wallet",
    name: "GCB Virtual Account",
    number: "024 123 4567",
    type: "Virtual",
    currency: "GHS",
    balance: 340.0,
    available: 340.0,
    status: "Active",
    profileKind: "RETAIL",
  },
  // what "Add Account" on /accounts finds after the selfie check.
];

/**
 * Every retail account held under the logged-in customer's Ghana Card. "Add
 * Account" lists these after a selfie match; ones already on the profile show
 * as added. Prototype: one fixed customer.
 */
export const GHANA_CARD_ACCOUNT_IDS = ["acc-personal", "acc-ret-001"] as const;

/**
 * Inspects browser storage to resolve active retail simulation profile:
 * - "clean": Samuel Quartey (0 cards, 0 beneficiaries, fresh unfunded account)
 * - "single": Ishmael Gyan (1 account, 1 card, 2 beneficiaries)
 * - "everyday": Ransford Gyasi (multi-account active user)
 */
export function getSimulatedRetailUser(): "clean" | "single" | "everyday" {
  if (typeof window === "undefined") return "everyday";
  try {
    const sessionRaw = window.sessionStorage.getItem("nibs-session");
    if (sessionRaw) {
      const parsed = JSON.parse(sessionRaw);
      const actorId = parsed?.state?.actor?.id;
      if (actorId === "u-clean") return "clean";
      if (actorId === "u-single") return "single";
      if (actorId === "u-retail") return "everyday";
    }
    const devRaw = window.localStorage.getItem("nibs-dev-user-simulation");
    if (devRaw) {
      const parsedDev = JSON.parse(devRaw);
      if (parsedDev?.state?.userType) return parsedDev.state.userType;
    }
  } catch {
    // storage not available
  }
  return "everyday";
}

/**
 * Foreign-currency accounts are out of scope — the BRD covers local-currency
 * accounts only, so they never surface in account lists, balances or pickers.
 * `acc-003` stays in ACCOUNTS purely so trade records and USD cards that
 * reference it still resolve through `findAccount`.
 */
export function accountsForProfile(kind: ProfileKind = DEFAULT_PROFILE_KIND): Account[] {
  if (kind === "CORPORATE") {
    return ACCOUNTS.filter(
      (a) => rowKind(a) === "CORPORATE" && a.type !== "Foreign Currency" && !a.scenarioOnly,
    );
  }

  const sim = getSimulatedRetailUser();
  if (sim === "clean") {
    return ACCOUNTS.filter((a) => a.id === "acc-personal" || a.id === "acc-wallet");
  }
  if (sim === "single") {
    return ACCOUNTS.filter((a) => a.id === "acc-single-001" || a.id === "acc-wallet");
  }

  return ACCOUNTS.filter(
    (a) => rowKind(a) === "RETAIL" && a.type !== "Foreign Currency" && !a.scenarioOnly && a.id !== "acc-clean-001" && a.id !== "acc-single-001",
  );
}

/**
 * Accounts a dashboard state builds for itself (Dev Mode's wealth, new-customer
 * and similar states). The dashboard links to them, so their detail pages must
 * resolve them too; without this they read "Account Not Found".
 */
const SCENARIO_ACCOUNTS = new Map<string, Account>();

export function registerScenarioAccounts(accounts: Account[]): void {
  for (const a of accounts) SCENARIO_ACCOUNTS.set(a.id, a);
}

export function findAccount(id: string): Account | undefined {
  return ACCOUNTS.find((a) => a.id === id) ?? SCENARIO_ACCOUNTS.get(id);
}

/* ── Transactions ──────────────────────────────────────────────────────────── */

/**
 * Spend categories are profile-specific — a corporate ledger has no "Groceries"
 * line and a personal one has no "Payroll" line. Both lists are capped at eight
 * so the dashboard breakdown never has to invent a colour; see `insights.ts`.
 */
export const RETAIL_CATEGORIES = [
  "Bills",
  "Data",
  "Education",
  "Food",
  "Household",
  "Savings",
  "Transport",
  "Donations",
  "Family & Friends",
  "Entertainment",
  "Health",
  "Remittances",
  "Shopping",
  "Other",
] as const;

export type SpendCategory =
  | (typeof CORPORATE_CATEGORIES)[number]
  | (typeof RETAIL_CATEGORIES)[number];

export const TRANSACTION_CATEGORIES = [
  { id: "all", name: "All Categories" },
  { id: "bills", name: "Bills" },
  { id: "data", name: "Data" },
  { id: "education", name: "Education" },
  { id: "food", name: "Food" },
  { id: "household", name: "Household" },
  { id: "savings", name: "Savings" },
  { id: "transport", name: "Transport" },
  { id: "donations", name: "Donations" },
  { id: "family-friends", name: "Family & Friends" },
  { id: "entertainment", name: "Entertainment" },
  { id: "health", name: "Health" },
  { id: "remittances", name: "Remittances" },
  { id: "shopping", name: "Shopping" },
  { id: "other", name: "Other" },
] as const;

/**
 * What the Method filter offers: the rails a customer pays on (the Send & Pay hub's own groupings), not how a bank
 * transfer travelled (GIP, ACH, RTGS). `transactionRail()` in `transaction-type.ts` says which rail a transaction is on.
 */
export const TRANSACTION_RAILS = [
  { id: "own-account", name: "Between My Accounts" },
  { id: "other-banks", name: "Other Banks" },
  { id: "outside-ghana", name: "Outside Ghana" },
  { id: "wallet", name: "Mobile Money" },
  { id: "airtime-data", name: "Airtime & Data" },
  { id: "bill", name: "Bills" },
  { id: "qr", name: "Scan & Pay" },
  { id: "card", name: "Card & POS" },
  { id: "cardless", name: "ATM Cash-out Code" },
  { id: "bulk", name: "Bulk Payments" },
  { id: "trade", name: "Trade" },
] as const;

export const TRANSACTION_PAYMENT_METHODS = [
  { id: "all", name: "All Methods" },
  { id: "papss", name: "PAPSS Payment" },
  { id: "airtime", name: "Airtime" },
  { id: "wallet-to-bank", name: "Wallet to Bank" },
  { id: "data", name: "Data" },
  { id: "gip", name: "GhIPSS Instant Pay (GIP)" },
  { id: "ach", name: "Direct Credit (ACH)" },
  { id: "rtgs", name: "RTGS High Value" },
  { id: "momo", name: "Mobile Money (MoMo)" },
  { id: "own-account", name: "Between My Accounts" },
  { id: "qr", name: "Scan & Pay" },
  { id: "cardless", name: "ATM Cash-out Code" },
  { id: "card", name: "Card / POS Payment" },
  { id: "bill", name: "Bill Payment" },
  { id: "bulk", name: "Bulk Upload" },
  { id: "trade", name: "Trade Portal" },
] as const;

export interface Transaction {
  id: string;
  reference: string;
  date: string;
  /** Time of day it happened, "14:05" (24-hour). Saved with every payment made in the app; seeded history may not have one. */
  time?: string;
  valueDate: string;
  description: string;
  counterparty: string;
  counterpartyAccount: string;
  /** The bank behind a bank transfer (GIP, ACH, RTGS, PAPSS), when there is one. */
  counterpartyBank?: string;
  /** The sort code a transfer to another local bank went to: the bank's on GIP, the branch's on ACH and ACH NRT. */
  sortCode?: string;
  accountId: string;
  currency: string;
  amount: number;
  direction: "debit" | "credit";
  kind: TransactionKind;
  state: TransactionState;
  channel: string;
  paymentMethod?: string;
  profileKind?: ProfileKind;
  /** Spend classification — debits only; credits are income, not a spend line. */
  category?: SpendCategory;
  /** Populated for failed states — drives the recovery path. */
  failureReason?: string;
  /** For failed-bulk: the batch this record belongs to. */
  batchId?: string;
  /** For failed-trade: the trade whose version history to open. */
  tradeId?: string;
  /** For reversed: reference of the reversing entry. */
  reversalReference?: string;
  fee?: number;
}

/**
 * The retail customer's regular payments over the last three months. Pay again is worked out from these (lib/pay-again-rank),
 * so each one is a real completed debit in the ledger: a monthly rent-style transfer, a weekly wallet top-up, a bill that
 * changes every month, an irregular one. Names, numbers and accounts are the ones Send & Pay already knows, so a tap
 * resolves the person.
 */
const REPEAT_PAYMENT_SEED: Array<{
  to: string;
  account: string;
  method: "momo" | "gip" | "airtime" | "bill";
  bank?: string;
  category: (typeof RETAIL_CATEGORIES)[number];
  payments: Array<[date: string, amount: number]>;
}> = [
  { to: "Ransford Gyasi", account: "0244 123 456", method: "momo", category: "Family & Friends", payments: [["2026-08-12", 150], ["2026-09-12", 150], ["2026-10-12", 150]] },
  { to: "Ishmael Gyan", account: "0201 987 654", method: "momo", category: "Family & Friends", payments: [["2026-10-11", 80], ["2026-10-18", 80], ["2026-10-25", 80], ["2026-11-01", 80]] },
  { to: "Justice Oduro", account: "0231445588901", method: "gip", bank: "GCB Bank", category: "Other", payments: [["2026-08-08", 500], ["2026-09-08", 500], ["2026-10-08", 500]] },
  { to: "Abena Osei", account: "108933221100", method: "gip", bank: "Stanbic Bank", category: "Household", payments: [["2026-08-25", 1200], ["2026-09-25", 1200], ["2026-10-25", 1200]] },
  { to: "Kofi Boateng", account: "0277 456 789", method: "momo", category: "Family & Friends", payments: [["2026-08-20", 40], ["2026-10-02", 60], ["2026-10-30", 40]] },
  { to: "Ransford Gyasi", account: "0244 123 456", method: "airtime", category: "Data", payments: [["2026-10-06", 20], ["2026-10-20", 20], ["2026-11-03", 10]] },
  { to: "ECG Prepaid", account: "P-8839210", method: "bill", category: "Bills", payments: [["2026-08-30", 170], ["2026-09-29", 185], ["2026-10-30", 180]] },
];

const REPEAT_PAYMENTS: Transaction[] = REPEAT_PAYMENT_SEED.flatMap((p, i) =>
  p.payments.map(([date, amount], j) => ({
    id: `txn-rep-${String(i + 1).padStart(2, "0")}${j + 1}`,
    reference: `NIB-2026-95${String(i + 1).padStart(2, "0")}${String(j + 1).padStart(2, "0")}`,
    date,
    valueDate: date,
    description: `${p.to} — ${p.method === "momo" ? "Mobile money" : p.method === "gip" ? "Bank transfer" : p.method === "airtime" ? "Airtime" : "Bill payment"}`,
    counterparty: p.to,
    counterpartyAccount: p.account,
    ...(p.bank ? { counterpartyBank: p.bank } : {}),
    accountId: "acc-ret-001",
    currency: "GHS",
    amount,
    direction: "debit" as const,
    kind: "single" as const,
    state: "completed" as const,
    channel: "Mobile Banking",
    paymentMethod: p.method,
    category: p.category,
    profileKind: "RETAIL" as const,
  })),
);

export const TRANSACTIONS: Transaction[] = [
  ...CORPORATE_TRANSACTIONS,
  ...REPEAT_PAYMENTS,
  {
    id: "txn-ret-001",
    reference: "NIB-2026-901124",
    date: "2026-08-11",
    valueDate: "2026-08-11",
    description: "Melcom Stores — Scan & Pay",
    counterparty: "Melcom Stores",
    counterpartyAccount: "GHQR-MLC-0412",
    accountId: "acc-ret-001",
    currency: "GHS",
    amount: 500.0,
    direction: "debit",
    kind: "single",
    state: "completed",
    channel: "Scan & Pay",
    paymentMethod: "qr",
    category: "Shopping",
    profileKind: "RETAIL",
  },
  {
    id: "txn-ret-002",
    reference: "NIB-2026-901125",
    date: "2026-08-11",
    valueDate: "2026-08-11",
    description: "MTN airtime top-up",
    counterparty: "MTN Ghana",
    counterpartyAccount: "0244 123 821",
    accountId: "acc-ret-001",
    currency: "GHS",
    amount: 100.0,
    direction: "debit",
    kind: "single",
    state: "failed-single",
    channel: "Airtime",
    paymentMethod: "airtime",
    category: "Data",
    profileKind: "RETAIL",
  },
  {
    id: "txn-ret-003",
    reference: "NIB-2026-901126",
    date: "2026-08-11",
    valueDate: "2026-08-11",
    description: "Wallet to bank — My MTN Mobile Money",
    counterparty: "My MTN Mobile Money",
    counterpartyAccount: "0244 556 677",
    accountId: "acc-ret-001",
    currency: "GHS",
    amount: 452.0,
    direction: "credit",
    kind: "single",
    state: "pending",
    channel: "Wallet to Bank",
    paymentMethod: "wallet-to-bank",
    profileKind: "RETAIL",
  },
  {
    id: "txn-ret-004",
    reference: "NIB-2026-901127",
    date: "2026-08-11",
    valueDate: "2026-08-11",
    description: "Mobile money — Kofi Mensah",
    counterparty: "Kofi Mensah",
    counterpartyAccount: "0244 556 677",
    accountId: "acc-ret-001",
    currency: "GHS",
    amount: 200.0,
    direction: "debit",
    kind: "single",
    state: "completed",
    channel: "Mobile Money",
    paymentMethod: "momo",
    category: "Family & Friends",
    profileKind: "RETAIL",
  },
  {
    id: "txn-ret-005",
    reference: "NIB-2026-901128",
    date: "2026-08-11",
    valueDate: "2026-08-11",
    description: "Data bundle — Telecel 5GB",
    counterparty: "Telecel Ghana",
    counterpartyAccount: "0200 123 456",
    accountId: "acc-ret-001",
    currency: "GHS",
    amount: 60.0,
    direction: "debit",
    kind: "single",
    state: "completed",
    channel: "Data",
    paymentMethod: "data",
    category: "Data",
    profileKind: "RETAIL",
  },
  {
    id: "txn-ret-006",
    reference: "NIB-2026-901129",
    date: "2026-08-11",
    valueDate: "2026-08-11",
    description: "Wallet to bank — My Telecel Cash",
    counterparty: "My Telecel Cash",
    counterpartyAccount: "0200 123 456",
    accountId: "acc-ret-001",
    currency: "GHS",
    amount: 452.0,
    direction: "credit",
    kind: "single",
    state: "failed-single",
    channel: "Wallet to Bank",
    paymentMethod: "wallet-to-bank",
    profileKind: "RETAIL",
  },
  {
    id: "txn-ret-007",
    reference: "NIB-2026-901130",
    date: "2026-08-10",
    valueDate: "2026-08-10",
    description: "SMS & Monthly Card Maintenance Fee",
    counterparty: "GCB Bank Charges",
    counterpartyAccount: "GCB-SYS-001",
    accountId: "acc-ret-001",
    currency: "GHS",
    amount: 15.0,
    direction: "debit",
    kind: "single",
    state: "completed",
    channel: "Internet Banking",
    paymentMethod: "bill",
    category: "Fees",
    profileKind: "RETAIL",
  },
  {
    id: "txn-ret-008",
    reference: "NIB-2026-901131",
    date: "2026-08-09",
    valueDate: "2026-08-09",
    description: "Wallet to Bank — MTN MoMo to GCB Account",
    counterparty: "My MTN Mobile Money",
    counterpartyAccount: "0244 9911 22",
    accountId: "acc-ret-001",
    currency: "GHS",
    amount: 1_200.0,
    direction: "credit",
    kind: "single",
    state: "completed",
    channel: "Mobile Banking",
    paymentMethod: "wallet-to-bank",
    profileKind: "RETAIL",
  },
  {
    id: "txn-ret-009",
    reference: "NIB-2026-901132",
    date: "2026-08-08",
    valueDate: "2026-08-08",
    description: "PAPSS Remittance — Family Support Kenya",
    counterparty: "K. Mensah (KCB Nairobi)",
    counterpartyAccount: "KE-KCB-449100",
    counterpartyBank: "KCB Bank Kenya",
    accountId: "acc-personal",
    currency: "GHS",
    amount: 3_500.0,
    direction: "debit",
    kind: "single",
    state: "completed",
    channel: "Internet Banking",
    paymentMethod: "papss",
    profileKind: "RETAIL",
  },
  {
    id: "txn-ret-010",
    reference: "NIB-2026-901133",
    date: "2026-08-07",
    valueDate: "2026-08-07",
    description: "Data Bundle — Telecel 20GB",
    counterparty: "Telecel Ghana",
    counterpartyAccount: "0200 1234 56",
    accountId: "acc-ret-001",
    currency: "GHS",
    amount: 120.0,
    direction: "debit",
    kind: "single",
    state: "completed",
    channel: "Data",
    paymentMethod: "data",
    category: "Data",
    profileKind: "RETAIL",
  },
  {
    id: "txn-ret-011",
    reference: "NIB-2026-901134",
    date: "2026-08-05",
    valueDate: "2026-08-05",
    description: "GhIPSS Instant Pay (GIP) — Rent Contribution",
    counterparty: "Landlord Properties",
    counterpartyAccount: "012233445566",
    counterpartyBank: "Stanbic Bank Ghana",
    accountId: "acc-ret-001",
    currency: "GHS",
    amount: 2_500.0,
    direction: "debit",
    kind: "single",
    state: "completed",
    channel: "Internet Banking",
    paymentMethod: "gip",
    category: "Rent & Facilities",
    profileKind: "RETAIL",
  },
  {
    id: "txn-ret-012",
    reference: "NIB-2026-901135",
    date: "2026-08-04",
    valueDate: "2026-08-04",
    description: "Shoprite Accra Mall — Groceries",
    counterparty: "Shoprite Ghana",
    counterpartyAccount: "010088221100",
    accountId: "acc-ret-001",
    currency: "GHS",
    amount: 320.4,
    direction: "debit",
    kind: "single",
    state: "completed",
    channel: "POS Card",
    paymentMethod: "card",
    category: "Food",
    profileKind: "RETAIL",
  },
  {
    id: "txn-ret-013",
    reference: "NIB-2026-901136",
    date: "2026-08-03",
    valueDate: "2026-08-03",
    description: "ECG Prepaid Electricity Top-up",
    counterparty: "Electricity Company of Ghana",
    counterpartyAccount: "030044556677",
    accountId: "acc-personal",
    currency: "GHS",
    amount: 250.0,
    direction: "debit",
    kind: "single",
    state: "completed",
    channel: "Internet Banking",
    paymentMethod: "bill",
    category: "Utilities",
    profileKind: "RETAIL",
  },
  {
    id: "txn-ret-014",
    reference: "NIB-2026-901137",
    date: "2026-08-02",
    valueDate: "2026-08-02",
    description: "Ghana Water Company Bill",
    counterparty: "Ghana Water Ltd",
    counterpartyAccount: "030055667788",
    accountId: "acc-personal",
    currency: "GHS",
    amount: 85.0,
    direction: "debit",
    kind: "single",
    state: "completed",
    channel: "Internet Banking",
    paymentMethod: "bill",
    category: "Utilities",
    profileKind: "RETAIL",
  },
  {
    id: "txn-ret-015",
    reference: "NIB-2026-901138",
    date: "2026-08-01",
    valueDate: "2026-08-01",
    description: "Salary Advance Settlement",
    counterparty: "Employer Ltd",
    counterpartyAccount: "1001234567890",
    counterpartyBank: "Absa Bank Ghana",
    accountId: "acc-personal",
    currency: "GHS",
    amount: 4_200.0,
    direction: "credit",
    kind: "single",
    state: "completed",
    channel: "ACH Direct Credit",
    paymentMethod: "ach",
    profileKind: "RETAIL",
  },
  {
    id: "txn-ret-016",
    reference: "NIB-2026-901139",
    date: "2026-07-30",
    valueDate: "2026-07-30",
    description: "Fuel Station Purchase — TotalEnergies",
    counterparty: "TotalEnergies Ghana",
    counterpartyAccount: "020099001122",
    accountId: "acc-personal",
    currency: "GHS",
    amount: 400.0,
    direction: "debit",
    kind: "single",
    state: "completed",
    channel: "POS Card",
    paymentMethod: "card",
    category: "Transport",
    profileKind: "RETAIL",
  },
  {
    id: "txn-ret-017",
    reference: "NIB-2026-901140",
    date: "2026-07-28",
    valueDate: "2026-07-28",
    description: "Pharmacy Settlement — Danpong",
    counterparty: "Danpong Healthcare",
    counterpartyAccount: "010033445566",
    accountId: "acc-personal",
    currency: "GHS",
    amount: 180.0,
    direction: "debit",
    kind: "single",
    state: "completed",
    channel: "POS Card",
    paymentMethod: "card",
    category: "Health",
    profileKind: "RETAIL",
  },
  {
    id: "txn-ret-018",
    reference: "NIB-2026-901141",
    date: "2026-07-25",
    valueDate: "2026-07-25",
    description: "Inter-Account Transfer to Savings",
    counterparty: "Savings Account",
    counterpartyAccount: "4001992211000",
    accountId: "acc-ret-001",
    currency: "GHS",
    amount: 1_500.0,
    direction: "credit",
    kind: "single",
    state: "completed",
    channel: "Mobile Banking",
    paymentMethod: "own-account",
    profileKind: "RETAIL",
  },
  {
    id: "txn-ret-019",
    reference: "NIB-2026-901142",
    date: "2026-07-22",
    valueDate: "2026-07-22",
    description: "Airtime Top-up — MTN 50 GHS",
    counterparty: "MTN Ghana",
    counterpartyAccount: "0244 0000 01",
    accountId: "acc-personal",
    currency: "GHS",
    amount: 50.0,
    direction: "debit",
    kind: "single",
    state: "completed",
    channel: "Mobile Banking",
    paymentMethod: "airtime",
    category: "Data",
    profileKind: "RETAIL",
  },
  {
    id: "txn-ret-020",
    reference: "NIB-2026-901143",
    date: "2026-07-20",
    valueDate: "2026-07-20",
    description: "Bolt Ride — Osu to Cantonments",
    counterparty: "Bolt Operations OU",
    counterpartyAccount: "EE-BOLT-9901",
    accountId: "acc-personal",
    currency: "GHS",
    amount: 42.0,
    direction: "debit",
    kind: "single",
    state: "completed",
    channel: "POS Card",
    paymentMethod: "card",
    category: "Transport",
    profileKind: "RETAIL",
  },
  {
    id: "txn-ret-021",
    reference: "NIB-2026-901144",
    date: "2026-07-18",
    valueDate: "2026-07-18",
    description: "ATM cash-out code — High Street",
    counterparty: "GCB ATM — High Street",
    counterpartyAccount: "ATM-044",
    accountId: "acc-personal",
    currency: "GHS",
    amount: 600.0,
    direction: "debit",
    kind: "single",
    state: "completed",
    channel: "ATM Cash-out Code",
    paymentMethod: "cardless",
    category: "Other",
    profileKind: "RETAIL",
  },
  {
    id: "txn-ret-022",
    reference: "NIB-2026-901145",
    date: "2026-07-15",
    valueDate: "2026-07-15",
    description: "GRA Withholding Tax Levy",
    counterparty: "Ghana Revenue Authority",
    counterpartyAccount: "GRA-TAX-001",
    accountId: "acc-personal",
    currency: "GHS",
    amount: 35.0,
    direction: "debit",
    kind: "single",
    state: "completed",
    channel: "Internet Banking",
    paymentMethod: "bill",
    category: "Fees",
    profileKind: "RETAIL",
  },
  {
    id: "txn-ret-023",
    reference: "NIB-2026-901146",
    date: "2026-07-12",
    valueDate: "2026-07-12",
    description: "Wallet to Bank — Telecel Cash",
    counterparty: "My Telecel Cash",
    counterpartyAccount: "0200 4433 22",
    accountId: "acc-personal",
    currency: "GHS",
    amount: 750.0,
    direction: "credit",
    kind: "single",
    state: "completed",
    channel: "Mobile Banking",
    paymentMethod: "wallet-to-bank",
    profileKind: "RETAIL",
  },
  {
    id: "txn-ret-024",
    reference: "NIB-2026-901147",
    date: "2026-07-10",
    valueDate: "2026-07-10",
    description: "Restaurant Dining — Buka Accra",
    counterparty: "Buka Restaurant",
    counterpartyAccount: "010077665544",
    accountId: "acc-personal",
    currency: "GHS",
    amount: 280.0,
    direction: "debit",
    kind: "single",
    state: "completed",
    channel: "POS Card",
    paymentMethod: "card",
    category: "Food",
    profileKind: "RETAIL",
  },
];

export function recordTransaction(txn: Transaction): void {
  const exists = TRANSACTIONS.find((t) => t.id === txn.id || t.reference === txn.reference);
  if (!exists) {
    TRANSACTIONS.unshift(txn);
  }
}

export function findTransaction(id: string): Transaction | undefined {
  if (!id) return TRANSACTIONS[0];
  const decoded = decodeURIComponent(id);
  const found = TRANSACTIONS.find(
    (t) => t.id === decoded || t.reference === decoded || t.id === id || t.reference === id
  );
  if (found) return found;

  // Gracefully provide a fallback transaction so viewing any receipt never 404s
  const isTrn = decoded.startsWith("TRN-") || decoded.startsWith("TXN-") || decoded.startsWith("GRP-");
  const template = TRANSACTIONS[0];
  const now = new Date();
  const dynamicTxn: Transaction = {
    ...template,
    id: decoded,
    reference: isTrn ? decoded : `TRN-${decoded.replace(/^txn-/, "").toUpperCase()}`,
    date: now.toISOString().slice(0, 10),
    valueDate: now.toISOString().slice(0, 10),
  };
  TRANSACTIONS.unshift(dynamicTxn);
  return dynamicTxn;
}

export const SINGLE_USER_TRANSACTIONS: Transaction[] = [
  {
    id: "txn-s-001",
    reference: "NIB-2026-909901",
    date: "2026-10-09",
    valueDate: "2026-10-09",
    description: "Salary Credit — Min of Education",
    counterparty: "Ministry of Education Ghana",
    counterpartyAccount: "010022334455",
    accountId: "acc-single-001",
    currency: "GHS",
    amount: 5200.0,
    direction: "credit",
    kind: "single",
    state: "completed",
    channel: "ACH Direct Credit",
    paymentMethod: "ach",
    profileKind: "RETAIL",
  },
  {
    id: "txn-s-002",
    reference: "NIB-2026-909902",
    date: "2026-10-08",
    valueDate: "2026-10-08",
    description: "Transfer to Mum (Yaa Gyan)",
    counterparty: "Mum (Yaa Gyan)",
    counterpartyAccount: "0244 889 900",
    accountId: "acc-single-001",
    currency: "GHS",
    amount: 500.0,
    direction: "debit",
    kind: "single",
    state: "completed",
    channel: "Mobile Money",
    paymentMethod: "momo",
    category: "Household",
    profileKind: "RETAIL",
  },
  {
    id: "txn-s-003",
    reference: "NIB-2026-909903",
    date: "2026-10-07",
    valueDate: "2026-10-07",
    description: "ECG Prepaid Electricity",
    counterparty: "Electricity Company of Ghana",
    counterpartyAccount: "P-992014",
    accountId: "acc-single-001",
    currency: "GHS",
    amount: 150.0,
    direction: "debit",
    kind: "single",
    state: "completed",
    channel: "Bills & Utilities",
    paymentMethod: "bill",
    category: "Bills",
    profileKind: "RETAIL",
  },
  {
    id: "txn-s-004",
    reference: "NIB-2026-909904",
    date: "2026-10-05",
    valueDate: "2026-10-05",
    description: "Melcom Supermarket Accra",
    counterparty: "Melcom Plus Cantonments",
    counterpartyAccount: "POS-MELCOM-882",
    accountId: "acc-single-001",
    currency: "GHS",
    amount: 249.5,
    direction: "debit",
    kind: "single",
    state: "completed",
    channel: "POS Card",
    paymentMethod: "card",
    category: "Food",
    profileKind: "RETAIL",
  },
  {
    id: "txn-s-005",
    reference: "NIB-2026-909905",
    date: "2026-10-03",
    valueDate: "2026-10-03",
    description: "MTN Airtime 0551200313",
    counterparty: "MTN Ghana",
    counterpartyAccount: "055 120 0313",
    accountId: "acc-single-001",
    currency: "GHS",
    amount: 50.0,
    direction: "debit",
    kind: "single",
    state: "completed",
    channel: "Mobile Banking",
    paymentMethod: "airtime",
    category: "Airtime & Data",
    profileKind: "RETAIL",
  },
];

export function transactionsForAccount(accountId: string): Transaction[] {
  if (accountId === "acc-clean-001") return [];
  if (accountId === "acc-single-001") return SINGLE_USER_TRANSACTIONS;
  return TRANSACTIONS.filter((t) => t.accountId === accountId);
}

export function transactionsForProfile(kind: ProfileKind = DEFAULT_PROFILE_KIND): Transaction[] {
  if (kind === "CORPORATE") {
    return TRANSACTIONS.filter((t) => rowKind(t) === "CORPORATE");
  }

  const sim = getSimulatedRetailUser();
  if (sim === "clean") return [];
  if (sim === "single") return SINGLE_USER_TRANSACTIONS;

  return TRANSACTIONS.filter((t) => rowKind(t) === "RETAIL");
}

/* ── Beneficiaries ─────────────────────────────────────────────────────────── */

export interface Beneficiary {
  id: string;
  name: string;
  accountNumber: string;
  bank: string;
  currency: string;
}

export const BENEFICIARIES: Beneficiary[] = [
  { id: "ben-1", name: "Accra Fabrics Ltd", accountNumber: "023144558890", bank: "Standard Bank Ghana", currency: "GHS" },
  { id: "ben-2", name: "Tema Logistics", accountNumber: "055477812200", bank: "Ecobank Ghana", currency: "GHS" },
  { id: "ben-3", name: "Volta Machinery Ltd", accountNumber: "066199023345", bank: "Absa Ghana", currency: "GHS" },
  { id: "ben-4", name: "Kumasi Supplies", accountNumber: "0788331200911", bank: "GCB Bank", currency: "GHS" },
  { id: "ben-5", name: "Shenzhen Textile Group", accountNumber: "CN889140023", bank: "Bank of China", currency: "USD" },
];

/* ── Cards — FR-33 (fund prepaid card), FR-34 (block / unblock) ─────────────── */

export type CardStatus = "Active" | "Blocked" | "Expired" | "Inactive";
export type CardType = "Prepaid" | "Debit" | "Virtual";
export type DeliveryStatus =
  | "processing"
  | "in_production"
  | "in_transit"
  | "out_for_delivery"
  | "ready_for_pickup"
  | "delivered";
export type DeliveryMethod = "BRANCH_PICKUP" | "DELIVERY";

export interface CourierRider {
  name: string;
  phone: string;
  company?: string;
  vehicleType?: string;
  vehiclePlate?: string;
  avatarUrl?: string;
  estimatedArrival?: string;
}

export interface GcbBranch {
  id: string;
  name: string;
  address: string;
  city: string;
  operatingHours: string;
}

export const GCB_BRANCHES: readonly GcbBranch[] = [
  {
    id: "branch-01",
    name: "GCB Head Office Branch",
    address: "High Street, Thorpe Road, Accra",
    city: "Accra",
    operatingHours: "Mon - Fri: 8:00 AM - 5:00 PM",
  },
  {
    id: "branch-02",
    name: "GCB Airport City Branch",
    address: "One Airport Square, Airport City, Accra",
    city: "Accra",
    operatingHours: "Mon - Fri: 8:30 AM - 5:00 PM, Sat: 9:00 AM - 2:00 PM",
  },
  {
    id: "branch-03",
    name: "GCB Ring Road Central Branch",
    address: "Ring Road Central, near Circle, Accra",
    city: "Accra",
    operatingHours: "Mon - Fri: 8:00 AM - 4:30 PM",
  },
  {
    id: "branch-04",
    name: "GCB Legon Campus Branch",
    address: "University of Ghana Campus, Legon, Accra",
    city: "Accra",
    operatingHours: "Mon - Fri: 8:30 AM - 4:00 PM",
  },
  {
    id: "branch-05",
    name: "GCB Kumasi Main Branch",
    address: "Harper Road, Adum, Kumasi",
    city: "Kumasi",
    operatingHours: "Mon - Fri: 8:00 AM - 5:00 PM",
  },
  {
    id: "branch-06",
    name: "GCB Takoradi Harbour Branch",
    address: "Harbour Commercial Area, Takoradi",
    city: "Takoradi",
    operatingHours: "Mon - Fri: 8:00 AM - 4:30 PM",
  },
  {
    id: "branch-07",
    name: "GCB Tamale Main Branch",
    address: "Hospital Road, Commercial Area, Tamale",
    city: "Tamale",
    operatingHours: "Mon - Fri: 8:00 AM - 4:00 PM",
  },
] as const;

export interface PaymentCard {
  id: string;
  name: string;
  /** Only the last four digits are rendered by default. */
  maskedNumber: string;
  fullNumber?: string;
  cvv?: string;
  type: CardType;
  scheme: CardScheme;
  networkType?: string;
  currency: string;
  /** Prepaid/Virtual cards carry their own balance; debit cards draw on the linked account. */
  balance: number | null;
  spendLimit?: number | null;
  linkedAccountId: string;
  holder: string;
  expiry: string;
  status: CardStatus;
  /** FR-33 applies only to eligible prepaid/virtual cards. */
  fundable: boolean;
  isVirtual?: boolean;
  singleUse?: boolean;
  profileKind?: ProfileKind;
  colorTheme?: string;
  /** Fulfillment and Delivery Tracking */
  deliveryMethod?: DeliveryMethod;
  deliveryBranch?: string;
  deliveryAddress?: string;
  deliveryStatus?: DeliveryStatus;
  trackingNumber?: string;
  estimatedDeliveryDate?: string;
  pickupCode?: string;
  deliveryCode?: string;
  courierRider?: CourierRider;
}

export const CARDS: PaymentCard[] = [
  ...CORPORATE_CARDS,
  {
    id: "card-ret-001",
    name: "Everyday Checking",
    maskedNumber: "∗∗∗∗ 9102",
    fullNumber: "4532 8901 2345 9102",
    cvv: "842",
    type: "Debit",
    scheme: "Visa",
    currency: "GHS",
    balance: null,
    linkedAccountId: "acc-personal",
    holder: "Esther Appiah",
    expiry: "12/28",
    status: "Active",
    fundable: false,
    profileKind: "RETAIL",
    colorTheme: "gold",
  },
  {
    id: "card-ret-002",
    name: "Online Subscriptions",
    maskedNumber: "∗∗∗∗ 5521",
    fullNumber: "5412 9012 3456 5521",
    cvv: "318",
    type: "Prepaid",
    scheme: "Mastercard",
    currency: "GHS",
    balance: 2_450.0,
    linkedAccountId: "acc-ret-001",
    holder: "Ransford Gyasi",
    expiry: "08/29",
    status: "Active",
    fundable: true,
    profileKind: "RETAIL",
    colorTheme: "silver",
  },
  {
    id: "card-ret-007",
    name: "Online Shopping",
    maskedNumber: "∗∗∗∗ 7730",
    fullNumber: "4532 5566 7788 7730",
    cvv: "265",
    type: "Virtual",
    scheme: "Visa",
    currency: "GHS",
    balance: 300.0,
    spendLimit: 1_500.0,
    linkedAccountId: "acc-ret-001",
    holder: "Ransford Gyasi",
    expiry: "03/29",
    status: "Active",
    fundable: true,
    isVirtual: true,
    singleUse: false,
    profileKind: "RETAIL",
    colorTheme: "blue",
  },
  {
    id: "card-ret-003",
    name: "Salary Direct Debit",
    maskedNumber: "∗∗∗∗ 2419",
    fullNumber: "4532 6677 8899 2419",
    cvv: "914",
    type: "Debit",
    scheme: "Visa",
    currency: "GHS",
    balance: null,
    linkedAccountId: "acc-ret-001",
    holder: "Ransford Gyasi",
    expiry: "09/30",
    status: "Inactive",
    fundable: false,
    profileKind: "RETAIL",
    colorTheme: "black",
    deliveryMethod: "DELIVERY",
    deliveryAddress: "Plot 12, Airport Residential, Accra",
    deliveryStatus: "in_production",
    trackingNumber: "GCB-CRD-319402",
    estimatedDeliveryDate: "3-5 business days",
  },
  {
    id: "card-ret-004",
    name: "Savings Travel Card",
    maskedNumber: "∗∗∗∗ 8301",
    fullNumber: "5412 3344 5566 8301",
    cvv: "427",
    type: "Prepaid",
    scheme: "Mastercard",
    currency: "GHS",
    balance: 850.0,
    linkedAccountId: "acc-ret-001",
    holder: "Ransford Gyasi",
    expiry: "05/29",
    status: "Inactive",
    fundable: true,
    profileKind: "RETAIL",
    colorTheme: "maroon",
    deliveryMethod: "DELIVERY",
    deliveryAddress: "Plot 12, Airport Residential, Accra",
    deliveryStatus: "delivered",
    trackingNumber: "GCB-CRD-550192",
    estimatedDeliveryDate: "Delivered on Sep 17, 2026",
  },
  {
    id: "card-ret-005",
    name: "Executive Premier Card",
    maskedNumber: "∗∗∗∗ 3491",
    fullNumber: "4532 9900 1234 3491",
    cvv: "512",
    type: "Debit",
    scheme: "Visa",
    currency: "GHS",
    balance: null,
    linkedAccountId: "acc-personal",
    holder: "Ransford Gyasi",
    expiry: "11/30",
    status: "Inactive",
    fundable: false,
    profileKind: "RETAIL",
    colorTheme: "black",
    deliveryMethod: "DELIVERY",
    deliveryAddress: "No. 14 Ridge Road, Cantonments, Accra",
    deliveryStatus: "out_for_delivery",
    trackingNumber: "GCB-EXP-884219",
    estimatedDeliveryDate: "Today • 2:00 PM - 3:30 PM",
    deliveryCode: "8419",
    courierRider: {
      name: "Kofi Mensah",
      phone: "+233 24 456 7890",
      company: "GCB Express Courier",
      vehicleType: "Dispatch Motorbike",
      vehiclePlate: "GT-5842-24",
      estimatedArrival: "Today between 2:00 PM – 3:30 PM",
    },
  },
  {
    id: "card-ret-006",
    name: "Forex Travel Prepaid",
    maskedNumber: "∗∗∗∗ 4180",
    fullNumber: "5412 1122 3344 4180",
    cvv: "394",
    type: "Prepaid",
    scheme: "Mastercard",
    currency: "GHS",
    balance: 500.0,
    linkedAccountId: "acc-ret-001",
    holder: "Ransford Gyasi",
    expiry: "10/29",
    status: "Inactive",
    fundable: true,
    profileKind: "RETAIL",
    colorTheme: "maroon",
    deliveryMethod: "BRANCH_PICKUP",
    deliveryBranch: "GCB Airport City Branch",
    deliveryStatus: "in_production",
    trackingNumber: "GCB-CRD-102948",
    estimatedDeliveryDate: "3-5 business days",
  },
  {
    id: "card-single-001",
    name: "Everyday Checking",
    maskedNumber: "∗∗∗∗ 4012",
    fullNumber: "4532 1089 3322 4012",
    cvv: "582",
    type: "Debit",
    scheme: "Visa",
    currency: "GHS",
    balance: null,
    linkedAccountId: "acc-single-001",
    holder: "Ishmael Gyan",
    expiry: "11/29",
    status: "Active",
    fundable: false,
    profileKind: "RETAIL",
    colorTheme: "gold",
  },
];

export function cardsForProfile(kind: ProfileKind = DEFAULT_PROFILE_KIND): PaymentCard[] {
  if (kind === "CORPORATE") {
    return CARDS.filter((c) => rowKind(c) === "CORPORATE");
  }

  const sim = getSimulatedRetailUser();
  if (sim === "clean") {
    return [];
  }
  if (sim === "single") {
    return CARDS.filter((c) => c.id === "card-single-001");
  }

  return CARDS.filter(
    (c) => rowKind(c) === "RETAIL" && c.id !== "card-single-001",
  );
}

export function findCard(id: string): PaymentCard | undefined {
  return CARDS.find((c) => c.id === id);
}

export function updateCard(id: string, updates: Partial<PaymentCard>): void {
  const card = CARDS.find((c) => c.id === id);
  if (card) {
    Object.assign(card, updates);
  }
}

export function addCard(card: PaymentCard): void {
  CARDS.unshift(card);
  if (card.balance && card.balance > 0) {
    addCardTransaction({
      id: `c-act-init-${Date.now()}`,
      cardId: card.id,
      title: "Initial Card Funding",
      category: "Between Accounts",
      date: "Today",
      amount: card.balance,
      direction: "credit",
      status: "completed",
    });
  }
}

/* ── Card Transactions & Activity Store ─────────────────────────────────────── */

export interface CardTransaction {
  id: string;
  cardId: string;
  title: string;
  category: string;
  date: string;
  amount: number;
  direction: "debit" | "credit";
  status: "completed" | "pending" | "failed";
}

export const CARD_TRANSACTIONS: CardTransaction[] = [
  ...CORPORATE_CARD_TRANSACTIONS,
  // card-ret-001 (Everyday Checking)
  {
    id: "c-act-501",
    cardId: "card-ret-001",
    title: "Accra Mall Pharmacy",
    category: "Health & Wellness",
    date: "15 Aug 2026",
    amount: 180.0,
    direction: "debit",
    status: "completed",
  },
  {
    id: "c-act-502",
    cardId: "card-ret-001",
    title: "MaxMart Grocery",
    category: "Groceries",
    date: "11 Aug 2026",
    amount: 340.0,
    direction: "debit",
    status: "completed",
  },
  // card-ret-002 (Online Subscriptions)
  {
    id: "c-act-601",
    cardId: "card-ret-002",
    title: "Netflix Premium Subscription",
    category: "Entertainment",
    date: "14 Aug 2026",
    amount: 95.0,
    direction: "debit",
    status: "completed",
  },
  {
    id: "c-act-602",
    cardId: "card-ret-002",
    title: "Spotify Family Plan",
    category: "Entertainment",
    date: "10 Aug 2026",
    amount: 45.0,
    direction: "debit",
    status: "completed",
  },
];

export function getCardTransactions(cardId: string): CardTransaction[] {
  return CARD_TRANSACTIONS.filter((t) => t.cardId === cardId);
}

export function addCardTransaction(txn: CardTransaction): void {
  CARD_TRANSACTIONS.unshift(txn);
}

/**
 * FR-34 — block/unblock a card. Mutates in place, like `addCard`, so the change
 * survives navigation within the session; callers bump their own state to
 * re-render.
 */
export function setCardStatus(id: string, status: CardStatus): void {
  const card = CARDS.find((c) => c.id === id);
  if (card) card.status = status;
}

/** FR-33 — prepaid/virtual card funding. Debit cards draw on their linked
 *  account and carry no balance of their own, so they are not fundable. */
export function fundCard(id: string, amount: number): boolean {
  const card = CARDS.find((c) => c.id === id);
  if (!card || !card.fundable || card.balance === null || amount <= 0) return false;
  card.balance = Math.round((card.balance + amount) * 100) / 100;
  return true;
}

/* ── FX rates — FR-30 (Bank's published daily rates) ────────────────────────── */

export interface FxRate {
  pair: string;
  base: string;
  quote: string;
  currencyName?: string;
  buy: number;
  sell: number;
  mid: number;
  /** Day-on-day change in the mid rate, as a percentage. */
  changePct: number;
}

/**
 * FR-30 is a *published rates* board — reference data, not a dealing screen.
 * Bank of Ghana (BOG) Daily Interbank Foreign Exchange Rates.
 * Reflects official interbank market fixings.
 */
/**
 * Prototype stand-in for a daily feed: always today's 08:30 (UTC) fixing, so the
 * board never reads stale. Replace with the feed's own timestamp.
 */
export const FX_PUBLISHED_AT = `${new Date().toISOString().slice(0, 10)}T08:30:00Z`;
export const BOG_WEIGHTED_MEDIAN_RATE = 11.6600;

export const FX_RATES: FxRate[] = [
  { pair: "USD/GHS", base: "USD", quote: "GHS", currencyName: "US Dollar", buy: 11.6542, sell: 11.6658, mid: 11.6600, changePct: 0.12 },
  { pair: "GBP/GHS", base: "GBP", quote: "GHS", currencyName: "Pound Sterling", buy: 15.4593, sell: 15.4759, mid: 15.4676, changePct: -0.24 },
  { pair: "EUR/GHS", base: "EUR", quote: "GHS", currencyName: "Euro", buy: 13.2572, sell: 13.2704, mid: 13.2638, changePct: 0.18 },
  { pair: "CHF/GHS", base: "CHF", quote: "GHS", currencyName: "Swiss Franc", buy: 14.0156, sell: 14.0282, mid: 14.0219, changePct: 0.08 },
  { pair: "CAD/GHS", base: "CAD", quote: "GHS", currencyName: "Canadian Dollar", buy: 8.2269, sell: 8.2345, mid: 8.2307, changePct: -0.15 },
  { pair: "AUD/GHS", base: "AUD", quote: "GHS", currencyName: "Australian Dollar", buy: 8.1872, sell: 8.1960, mid: 8.1916, changePct: 0.32 },
  { pair: "ZAR/GHS", base: "ZAR", quote: "GHS", currencyName: "South African Rand", buy: 0.7106, sell: 0.7110, mid: 0.7108, changePct: -0.41 },
  { pair: "CNY/GHS", base: "CNY", quote: "GHS", currencyName: "Chinese Yuan", buy: 1.7366, sell: 1.7379, mid: 1.7373, changePct: 0.05 },
  { pair: "JPY/GHS", base: "JPY", quote: "GHS", currencyName: "Japanese Yen", buy: 0.0741, sell: 0.0742, mid: 0.0742, changePct: 0.21 },
  { pair: "NZD/GHS", base: "NZD", quote: "GHS", currencyName: "New Zealand Dollar", buy: 6.9400, sell: 6.9472, mid: 6.9436, changePct: 0.14 },
  { pair: "DKK/GHS", base: "DKK", quote: "GHS", currencyName: "Danish Krone", buy: 1.7766, sell: 1.7783, mid: 1.7775, changePct: 0.09 },
  { pair: "NOK/GHS", base: "NOK", quote: "GHS", currencyName: "Norwegian Krone", buy: 1.1350, sell: 1.1363, mid: 1.1357, changePct: -0.11 },
  { pair: "SEK/GHS", base: "SEK", quote: "GHS", currencyName: "Swedish Krona", buy: 1.1560, sell: 1.1573, mid: 1.1567, changePct: -0.07 },
  { pair: "NGN/GHS", base: "NGN", quote: "GHS", currencyName: "Nigerian Naira", buy: 0.00876, sell: 0.00878, mid: 0.00877, changePct: -0.85 },
];

export function findFxRate(currency: string): FxRate | undefined {
  return FX_RATES.find((r) => r.base === currency.toUpperCase());
}

/**
 * Local-currency equivalent of a foreign balance, at the published mid rate.
 *
 * Any figure shown in a currency the customer does not think in is a figure
 * they have to convert in their head. Wherever a non-GHS amount appears, the
 * GHS equivalent belongs beside it. Returns null for GHS (nothing to convert)
 * and for currencies with no published rate — better to show nothing than a
 * number the bank has not published.
 */
export function toLocalEquivalent(amount: number, currency: string): number | null {
  if (currency.toUpperCase() === "GHS") return null;
  const rate = findFxRate(currency);
  if (!rate) return null;
  return Math.round(amount * rate.mid * 100) / 100;
}

/* ── Billers & standing instructions — FR-05 ────────────────────────────────── */

export type BillerCategory =
  | "Bills & Utilities"
  | "Education"
  | "Giving & Donations"
  | "Government Services"
  | "Healthcare"
  | "Merchant Payments"
  | "Others"
  | "Subscriptions";

export interface Biller {
  id: string;
  name: string;
  category: BillerCategory;
  reference: string;
}

export const BILLERS: Biller[] = [
  // Bills & Utilities
  { id: "bil-001", name: "ECG Prepaid", category: "Bills & Utilities", reference: "Meter number" },
  { id: "bil-001b", name: "ECG Postpaid", category: "Bills & Utilities", reference: "Account number" },
  { id: "bil-002", name: "Ghana Water (GWCL)", category: "Bills & Utilities", reference: "Account number" },
  { id: "bil-002b", name: "NEDCo Power Ghana", category: "Bills & Utilities", reference: "Meter number" },

  // Education
  { id: "bil-008", name: "University of Ghana (Legon)", category: "Education", reference: "Student ID / Index No." },
  { id: "bil-008b", name: "KNUST Tuition & Fees", category: "Education", reference: "Student ID" },
  { id: "bil-008c", name: "WAEC Exams Portal", category: "Education", reference: "Index number" },
  { id: "bil-008d", name: "UCC Cape Coast", category: "Education", reference: "Registration number" },

  // Giving & Donations
  { id: "bil-010", name: "ICGC Christ Temple", category: "Giving & Donations", reference: "Member ID / Phone" },
  { id: "bil-010b", name: "Action Chapel International", category: "Giving & Donations", reference: "Member ID / Pledge Code" },
  { id: "bil-010c", name: "Catholic Archdiocese of Accra", category: "Giving & Donations", reference: "Parish / Donor ID" },
  { id: "bil-010d", name: "Ghana Red Cross Society", category: "Giving & Donations", reference: "Donor ID" },

  // Government Services
  // Each agency with its own biller, then Ghana.gov, which asks for the agency first (src/lib/government-services.ts)
  { id: "bil-gov-ahpc", name: "Allied Health Professions Council of Ghana", category: "Government Services", reference: "Invoice Number" },
  { id: "bil-gov-fc", name: "Forestry Commission", category: "Government Services", reference: "Invoice Number" },
  { id: "bil-gov-ghlink", name: "Ghana Link", category: "Government Services", reference: "Invoice Number" },
  { id: "bil-gov-mps", name: "Meridian Port Services (MPS)", category: "Government Services", reference: "Invoice Number" },
  { id: "bil-gov-parker", name: "Parker Consulting / COCOSHE Project", category: "Government Services", reference: "Invoice Number" },
  { id: "bil-gov-ssnit", name: "Social Security and National Insurance Trust (SSNIT)", category: "Government Services", reference: "Invoice Number" },
  { id: "bil-gov-sltf", name: "Student Loan Trust Fund", category: "Government Services", reference: "Invoice Number" },
  { id: "bil-gov-tdc", name: "TDC Development Company Limited", category: "Government Services", reference: "Invoice Number" },
  { id: "bil-004b", name: "Ghana.gov", category: "Government Services", reference: "Invoice Number" },

  // Healthcare
  { id: "bil-009", name: "National Health Insurance (NHIS)", category: "Healthcare", reference: "Membership ID" },
  { id: "bil-009b", name: "Korle Bu Teaching Hospital", category: "Healthcare", reference: "Hospital Folder / Patient ID" },
  { id: "bil-009c", name: "37 Military Hospital", category: "Healthcare", reference: "Patient ID" },

  // Merchant Payments
  { id: "bil-011", name: "Melcom Ghana", category: "Merchant Payments", reference: "Till / Merchant Number" },
  { id: "bil-011b", name: "Shoprite Ghana", category: "Merchant Payments", reference: "Invoice / Order No." },
  { id: "bil-011c", name: "Game Stores Ghana", category: "Merchant Payments", reference: "Customer / Till ID" },

  // Others
  { id: "bil-003", name: "MTN Ghana Broadband", category: "Others", reference: "Mobile / Account number" },
  { id: "bil-003b", name: "Telecel Fixed Broadband", category: "Others", reference: "Broadband account ID" },
  { id: "bil-005", name: "SIC Insurance", category: "Others", reference: "Policy number" },
  { id: "bil-005b", name: "Enterprise Life Insurance", category: "Others", reference: "Policy number" },
  { id: "bil-005c", name: "Ghana Post / Courier EMS", category: "Others", reference: "Tracking / Account ID" },

  // Subscriptions
  { id: "bil-006", name: "DStv", category: "Subscriptions", reference: "Smartcard number" },
  { id: "bil-006b", name: "MultiChoice", category: "Subscriptions", reference: "Smartcard number" },
  { id: "bil-007", name: "StarTimes Ghana", category: "Subscriptions", reference: "Smartcard number" },
  { id: "bil-007b", name: "GOtv Ghana", category: "Subscriptions", reference: "IUC number" },
  { id: "bil-007c", name: "Showmax Ghana", category: "Subscriptions", reference: "Mobile number" },
];

export type InstructionFrequency = "Once" | "Daily" | "Weekly" | "Custom" | "Monthly" | "Quarterly" | "Half Yearly" | "Yearly";

export interface StandingInstruction {
  id: string;
  beneficiary: string;
  accountId: string;
  amount: number;
  currency: string;
  frequency: InstructionFrequency;
  /** With frequency "Custom": run again after this many days. */
  intervalDays?: number;
  nextRun: string;
  /** When it first ran (or will). Older orders use nextRun. */
  startDate?: string;
  /** Last payment, when the order has an end date. */
  endDate?: string;
  status: "Active" | "Paused";
  /** What the customer calls it. The primary label everywhere. */
  shortName?: string;
  /** "To Bank", "To Wallet", "Airtime"...: the kind of payment. */
  transactionType?: string;
  /** What the payment is for, so the business home can sort upcoming payments. Left out, it counts as "other". */
  purpose?: "utility" | "rent" | "other";
  /** What appears on each payment's statement line. */
  narration?: string;
  /** A payment to another local bank: the bank, how the money travels, and the sort code it goes to. */
  bank?: string;
  paymentMethod?: string;
  sortCode?: string;
}

export const STANDING_INSTRUCTIONS: StandingInstruction[] = [
  ...CORPORATE_STANDING_INSTRUCTIONS,
  // Retail
  {
    id: "si-r01",
    beneficiary: "ECG Prepaid — Home meter",
    accountId: "acc-personal",
    amount: 150,
    currency: "GHS",
    frequency: "Monthly",
    nextRun: "2026-08-28",
    status: "Active",
    shortName: "Home electricity",
    transactionType: "To Bank",
  },
  {
    id: "si-r02",
    beneficiary: "Kofi Osei — Rent contribution",
    accountId: "acc-personal",
    amount: 1_200,
    currency: "GHS",
    frequency: "Monthly",
    nextRun: "2026-09-30",
    status: "Active",
    shortName: "Rent contribution",
    transactionType: "To Wallet",
  },
  {
    id: "si-r03",
    beneficiary: "DSTV Family — Living room",
    accountId: "acc-ret-001",
    amount: 245,
    currency: "GHS",
    frequency: "Monthly",
    nextRun: "2026-09-26",
    status: "Active",
    shortName: "DSTV",
    transactionType: "To Bank",
  },
  {
    id: "si-r04",
    beneficiary: "Ransford Gyasi — Upkeep",
    accountId: "acc-personal",
    amount: 500,
    currency: "GHS",
    frequency: "Weekly",
    nextRun: "2026-09-19",
    status: "Active",
    shortName: "Ama's upkeep",
    transactionType: "To Wallet",
  },
  {
    id: "si-r05",
    beneficiary: "Enterprise Life — Education plan",
    accountId: "acc-ret-001",
    amount: 300,
    currency: "GHS",
    frequency: "Monthly",
    nextRun: "2026-10-05",
    status: "Active",
    shortName: "Education plan",
    transactionType: "To Bank",
  },
  {
    id: "si-s01",
    beneficiary: "Yaa Gyan (Mum) — Family support",
    accountId: "acc-single-001",
    amount: 200,
    currency: "GHS",
    frequency: "Monthly",
    nextRun: "2026-10-15",
    status: "Active",
    shortName: "Family support",
    transactionType: "To Wallet",
  },
];

let standingSeq = STANDING_INSTRUCTIONS.length;

/* Scheduled payments survive a refresh: the list is mirrored to this browser's storage (there is no backend). */
// v2: the business orders gained a purpose and new seeds, which a copy saved earlier would hide.
const STANDING_KEY = "nibs-standing-orders-v2";
const STANDING_SEED: StandingInstruction[] = STANDING_INSTRUCTIONS.map((s) => ({ ...s }));

function persistStanding(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STANDING_KEY, JSON.stringify(STANDING_INSTRUCTIONS));
  } catch {
    /* storage unavailable: keep working in memory */
  }
}

if (typeof window !== "undefined") {
  try {
    const raw = window.localStorage.getItem(STANDING_KEY);
    const stored = raw ? (JSON.parse(raw) as unknown) : null;
    if (Array.isArray(stored)) STANDING_INSTRUCTIONS.splice(0, STANDING_INSTRUCTIONS.length, ...(stored as StandingInstruction[]));
  } catch {
    /* ignore a corrupt entry */
  }
}

/** Back to the seeded orders (demo reset). */
export function resetStandingInstructions(): void {
  STANDING_INSTRUCTIONS.splice(0, STANDING_INSTRUCTIONS.length, ...STANDING_SEED.map((s) => ({ ...s })));
  persistStanding();
}

/** Pause or resume a standing instruction (mutates in place, like fundCard). */
export function setStandingStatus(id: string, status: "Active" | "Paused"): void {
  const si = STANDING_INSTRUCTIONS.find((s) => s.id === id);
  if (si) si.status = status;
  persistStanding();
}

/** Permanently cancel (remove) a standing instruction. */
export function cancelStandingInstruction(id: string): void {
  const i = STANDING_INSTRUCTIONS.findIndex((s) => s.id === id);
  if (i >= 0) STANDING_INSTRUCTIONS.splice(i, 1);
  persistStanding();
}

/** Create a new instruction, or update an existing one when `id` is supplied. */
export function saveStandingInstruction(input: Omit<StandingInstruction, "id"> & { id?: string }): StandingInstruction {
  if (input.id) {
    const si = STANDING_INSTRUCTIONS.find((s) => s.id === input.id);
    if (si) {
      Object.assign(si, input);
      persistStanding();
      return si;
    }
  }
  standingSeq += 1;
  const created: StandingInstruction = { ...input, id: `si-${String(standingSeq).padStart(3, "0")}` };
  STANDING_INSTRUCTIONS.unshift(created);
  persistStanding();
  return created;
}

/* ── Notifications — FR-22 ──────────────────────────────────────────────────── */

export type NotificationKind = "submission" | "approval" | "rejection" | "status";

/** The icon a notification shows, by name. The notifications panel maps each name to its glyph. */
export type NotificationIcon =
  | "ArrowDownLeft"
  | "ArrowUpRight"
  | "Phone"
  | "Tv"
  | "FileText"
  | "Smartphone"
  | "TrendingUp"
  | "CreditCard"
  | "Repeat"
  | "PiggyBank"
  | "Zap"
  | "Wallet"
  | "KeyRound"
  | "Laptop"
  | "UserPlus";

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  /** What the notification is about. Without one the panel shows a bell. */
  icon?: NotificationIcon;
  title: string;
  body: string;
  date: string;
  read: boolean;
  /** Filed away by the customer. The feed's starting state; what the customer does later is kept in `lib/notifications-store`. */
  archived?: boolean;
  /** Where the notification resolves to, when it refers to an object. */
  href?: string;
}

export const NOTIFICATIONS: AppNotification[] = [
  // Referrals: a friend who used your link or code. Only names and a status, never their money.
  {
    id: "ntf-ref-002",
    kind: "status",
    icon: "UserPlus",
    title: "Efua O. joined with your link",
    body: "They have signed up. You will hear again when they open an account.",
    date: "2026-11-14T10:20:00Z",
    read: false,
    href: "/overview?settings=referral",
  },
  {
    id: "ntf-ref-001",
    kind: "status",
    icon: "UserPlus",
    title: "Akosua M. opened an account",
    body: "They joined with your code.",
    date: "2026-11-12T15:05:00Z",
    read: false,
    href: "/overview?settings=referral",
  },
  {
    id: "ntf-ret-001",
    kind: "status",
    icon: "ArrowDownLeft",
    title: "Money received",
    body: "GHS 452.00 from My MTN Mobile Money reached your account.",
    date: "2026-08-11T09:14:00Z",
    read: false,
    href: "/transactions?open=txn-ret-003",
  },
  {
    id: "ntf-ret-002",
    kind: "status",
    icon: "ArrowUpRight",
    title: "Payment sent",
    body: "GHS 500.00 to Melcom Stores was paid from your account.",
    date: "2026-08-10T16:20:00Z",
    read: false,
    href: "/transactions?open=txn-ret-001",
  },
  {
    id: "ntf-ret-003",
    kind: "status",
    icon: "Phone",
    title: "Airtime topped up",
    body: "GHS 100.00 of MTN airtime was added.",
    date: "2026-08-09T14:41:00Z",
    read: true,
    href: "/transactions?open=txn-ret-002",
  },
  {
    id: "ntf-ret-004",
    kind: "status",
    icon: "Tv",
    title: "Bill paid",
    body: "GHS 150.00 to DStv Family was paid from your account.",
    date: "2026-08-07T10:12:00Z",
    read: true,
  },
  {
    id: "ntf-ret-005",
    kind: "status",
    icon: "FileText",
    title: "Statement ready",
    body: "Your July statement for your Savings Account is ready to download.",
    date: "2026-08-05T08:05:00Z",
    read: true,
    archived: true,
    href: "/reports",
  },
  {
    id: "ntf-ret-006",
    kind: "status",
    icon: "Smartphone",
    title: "New device login",
    body: "Your account was logged in on a new Android phone. If this wasn't you, contact us straight away.",
    date: "2026-08-03T19:52:00Z",
    read: true,
    archived: true,
  },
  {
    id: "ntf-ret-007",
    kind: "status",
    icon: "TrendingUp",
    title: "Interest credited",
    body: "GHS 18.40 interest was added to your Savings Account.",
    date: "2026-11-11T06:00:00Z",
    read: false,
  },
  {
    id: "ntf-ret-008",
    kind: "status",
    icon: "CreditCard",
    title: "Card payment",
    body: "GHS 84.50 at Shoprite Accra Mall on your Visa Debit ending 4410.",
    date: "2026-11-11T17:42:00Z",
    read: false,
  },
  {
    id: "ntf-ret-009",
    kind: "status",
    icon: "Repeat",
    title: "Standing order paid",
    body: "GHS 1,200.00 to Kojo Asante was paid from your Current Account.",
    date: "2026-11-10T08:00:00Z",
    read: true,
  },
  {
    id: "ntf-ret-010",
    kind: "status",
    icon: "ArrowDownLeft",
    title: "Money received",
    body: "GHS 250.00 from Abena Mensah reached your account.",
    date: "2026-11-10T13:20:00Z",
    read: true,
  },
  {
    id: "ntf-ret-011",
    kind: "status",
    icon: "PiggyBank",
    title: "Savings goal reached",
    body: "Your Holiday fund goal of GHS 2,000.00 is complete.",
    date: "2026-11-09T09:30:00Z",
    read: true,
  },
  {
    id: "ntf-ret-012",
    kind: "status",
    icon: "Zap",
    title: "Electricity bill paid",
    body: "GHS 150.00 to ECG Prepaid. Your token is in your SMS.",
    date: "2026-11-08T18:05:00Z",
    read: true,
  },
  {
    id: "ntf-ret-013",
    kind: "status",
    icon: "Wallet",
    title: "Wallet top-up",
    body: "GHS 100.00 from MTN Mobile Money was added to your GCB Virtual Account.",
    date: "2026-11-06T14:00:00Z",
    read: true,
  },
  {
    id: "ntf-ret-014",
    kind: "status",
    icon: "KeyRound",
    title: "Password changed",
    body: "Your login password was changed. If this wasn't you, contact us straight away.",
    date: "2026-11-05T11:15:00Z",
    read: true,
  },
  {
    id: "ntf-ret-015",
    kind: "status",
    icon: "Laptop",
    title: "New login",
    body: "Your account was logged in on a Chrome browser in Accra.",
    date: "2026-11-04T07:40:00Z",
    read: true,
  },
];

/* ── Audit log — FR-21, NFR-05 (immutable, searchable) ──────────────────────── */

export interface AuditEvent {
  id: string;
  timestamp: string;
  actor: string;
  role: string;
  action: string;
  target: string;
  channel: "Internet Banking" | "Admin Portal";
  ip: string;
}

export const AUDIT_EVENTS: AuditEvent[] = [
  {
    id: "aud-001",
    timestamp: "2026-08-11T09:14:22Z",
    actor: "Kwabena Mensah",
    role: "Authoriser",
    action: "Approved payment",
    target: "TXN-2026-0001 · GHS 84,200.00",
    channel: "Internet Banking",
    ip: "102.176.44.18",
  },
  {
    id: "aud-002",
    timestamp: "2026-08-11T08:58:03Z",
    actor: "Ransford Gyasi",
    role: "Initiator",
    action: "Submitted payment for approval",
    target: "TXN-2026-0001",
    channel: "Internet Banking",
    ip: "102.176.44.02",
  },
  {
    id: "aud-003",
    timestamp: "2026-08-10T17:31:47Z",
    actor: "Efua Danso",
    role: "Bank Admin",
    action: "Suspended customer user",
    target: "Yaw Boateng · Reason: pending KYC refresh",
    channel: "Admin Portal",
    ip: "10.20.5.114",
  },
  {
    id: "aud-004",
    timestamp: "2026-08-10T15:02:10Z",
    actor: "Efua Danso",
    role: "Bank Admin",
    action: "Changed user limits",
    target: "Yaw Boateng · Daily limit GHS 50,000 → GHS 25,000",
    channel: "Admin Portal",
    ip: "10.20.5.114",
  },
  {
    id: "aud-005",
    timestamp: "2026-08-09T14:41:55Z",
    actor: "Ransford Gyasi",
    role: "Initiator",
    action: "Blocked card",
    target: "Payroll Prepaid ∗∗∗∗ 6654 · Reason: reported lost by holder",
    channel: "Internet Banking",
    ip: "102.176.44.02",
  },
  {
    id: "aud-006",
    timestamp: "2026-08-09T09:12:31Z",
    actor: "Kojo Antwi",
    role: "Trade Officer",
    action: "Returned trade request for clarification",
    target: "LC-2026-0043",
    channel: "Admin Portal",
    ip: "10.20.5.088",
  },
];

/* ── Fee concessions — FR-37 ────────────────────────────────────────────────── */

export interface FeeConcession {
  id: string;
  customer: string;
  feeType: string;
  /** Percentage discount off the standard tariff. */
  concessionPct: number;
  effectiveFrom: string;
  effectiveTo: string;
  status: "Active" | "Pending approval" | "Expired";
  approvedBy: string;
}

export const FEE_CONCESSIONS: FeeConcession[] = [
  {
    id: "fee-001",
    customer: "Ridge Logistics Ltd",
    feeType: "Outward transfer — GIP",
    concessionPct: 50,
    effectiveFrom: "2026-01-01",
    effectiveTo: "2026-12-31",
    status: "Active",
    approvedBy: "Efua Danso",
  },
  {
    id: "fee-002",
    customer: "Accra Textiles Plc",
    feeType: "LC issuance commission",
    concessionPct: 25,
    effectiveFrom: "2026-03-01",
    effectiveTo: "2027-02-28",
    status: "Active",
    approvedBy: "Efua Danso",
  },
  {
    id: "fee-003",
    customer: "Nsawam Foods Ltd",
    feeType: "Bulk payment processing",
    concessionPct: 100,
    effectiveFrom: "2026-09-01",
    effectiveTo: "2027-08-31",
    status: "Pending approval",
    approvedBy: "—",
  },
  {
    id: "fee-004",
    customer: "Tema Steel Works",
    feeType: "Account maintenance",
    concessionPct: 15,
    effectiveFrom: "2025-01-01",
    effectiveTo: "2025-12-31",
    status: "Expired",
    approvedBy: "Efua Danso",
  },
];

/* ── Formatting helpers ────────────────────────────────────────────────────── */

export function formatMoney(amount: number, currency = "GHS", showAmounts?: boolean): string {
  const visible = showAmounts ?? true;
  if (!visible) {
    const symbol =
      currency.toUpperCase() === "USD"
        ? "$"
        : currency.toUpperCase() === "EUR"
        ? "€"
        : currency.toUpperCase() === "GBP"
        ? "£"
        : "GHS";
    return `${symbol} ∗∗∗∗∗∗`;
  }
  if (currency.toUpperCase() === "GHS" || currency === "GH₵") {
    return `GHS ${new Intl.NumberFormat("en-GH", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount)}`;
  }
  return new Intl.NumberFormat("en-GH", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatDate(iso: string): string {
  if (!iso || iso === "—") return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(d);
}

/** Month first, no year ("Aug 11"), for lists where the year is obvious. A date from another year keeps its year. */
export function formatShortDate(iso: string): string {
  if (!iso || iso === "—") return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }) }).format(d);
}

/** Audit (FR-21) and notifications (FR-22) need time-of-day, not just the date. */
export function formatDateTime(iso: string): string {
  if (!iso || iso === "—") return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

/** Relative age for notification rows; falls back to the absolute date. */
export function formatRelative(iso: string, now: Date = new Date("2026-08-11T10:00:00Z")): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const mins = Math.round((now.getTime() - d.getTime()) / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days <= 7) return `${days}d ago`;
  return formatDate(iso);
}
