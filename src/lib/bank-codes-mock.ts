/**
 * MOCK DATA. Sort codes for the banks in the payment bank list (`BANKS` in `components/payments/flows/shared.tsx`), and
 * how a payment to another bank is routed. The numbers are placeholders for the prototype, not the banks' real codes;
 * replace `BANK_PREFIX` and `BRANCHES` with the bank's directory when it is supplied.
 *
 * GIP reaches a bank by its one sort code. ACH and ACH NRT go to a branch, so the customer picks the branch and its
 * sort code travels. Everything that shows, saves or sends a sort code asks `routeSortCode`, so the rule lives here.
 */

export interface BankBranch {
  name: string;
  sortCode: string;
}

export interface MockBankCodes {
  /** The bank's own sort code (6 digits), used by GIP. */
  sortCode: string;
  /** Head Office first, then A to Z. */
  branches: readonly BankBranch[];
}

const HEAD_OFFICE = "Head Office";

/** The first four digits of every code at a bank. */
const BANK_PREFIX: Readonly<Record<string, string>> = {
  "Absa Bank Ghana Limited": "0301",
  "Access Bank Ltd": "2801",
  "Adehyeman Savings and Loans": "9001",
  "Advans Ghana Savings and Loans": "9002",
  "Affinity Ghana Savings and Loans": "9003",
  "Agricultural Development Bank (ADB)": "0201",
  "ARB Apex Bank Limited": "0401",
  "Bank of Africa": "0501",
  "Bestpoint Savings and Loans": "9004",
  "CAL Bank Limited": "0601",
  "Consolidated Bank Ghana": "0701",
  "Ecobank Ghana Ltd": "0801",
  Etranzact: "9901",
  "Fidelity Bank Limited": "0901",
  "First Atlantic Bank": "1101",
  "First Bank Ghana Ltd": "1201",
  "First National Bank (FNB)": "1301",
  "GCB Bank PLC": "0101",
  "Guaranty Trust Bank (GTBank)": "1401",
  "Letshego Savings and Loans": "9005",
  "National Investment Bank (NIB)": "1501",
  OmniBSIC: "1601",
  "Prudential Bank Ltd": "1701",
  "PSS Approval": "9902",
  "Republic Bank Limited": "1801",
  "Services Integrity Savings & Loans": "9006",
  "Sinapi Aba Savings and Loans": "9007",
  "Société Générale Ghana (SG Ghana)": "1901",
  "Stanbic Bank": "2001",
  "Standard Chartered Bank": "2101",
  TransFlow: "9903",
  "United Bank for Africa (UBA)": "2201",
  "Universal Merchant Bank (UMB)": "2301",
  "Zenith Bank Ghana Ltd": "2401",
};

/** In the order their codes were issued, which is not the order they are listed in. */
const BRANCHES = [
  HEAD_OFFICE,
  "Kumasi Main",
  "Tema Main",
  "Takoradi",
  "Ho",
  "Tamale",
  "Cape Coast",
  "Koforidua",
  "Sunyani",
  "East Cantonments",
  "Osu",
  "Madina",
  "Spintex",
  "Wa",
  "Bolgatanga",
];

/** Payment companies on the bank list that have one office and no branches. */
const SINGLE_OFFICE = new Set(["Etranzact", "PSS Approval", "TransFlow"]);

export const MOCK_BANK_CODES: Readonly<Record<string, MockBankCodes>> = Object.fromEntries(
  Object.entries(BANK_PREFIX).map(([bank, prefix]) => {
    const names = SINGLE_OFFICE.has(bank) ? [HEAD_OFFICE] : BRANCHES;
    const branches = names
      .map((name, i) => ({ name, sortCode: `${prefix}${String(i + 2).padStart(2, "0")}` }))
      .sort((a, b) => Number(b.name === HEAD_OFFICE) - Number(a.name === HEAD_OFFICE) || a.name.localeCompare(b.name));
    return [bank, { sortCode: `${prefix}01`, branches }];
  }),
);

/** Shorter or older names for banks on the list, as saved beneficiaries, the ledger and uploaded files write them. */
const ALIASES: Readonly<Record<string, string>> = {
  absa: "Absa Bank Ghana Limited",
  access: "Access Bank Ltd",
  adb: "Agricultural Development Bank (ADB)",
  cal: "CAL Bank Limited",
  calbank: "CAL Bank Limited",
  cbg: "Consolidated Bank Ghana",
  consolidated: "Consolidated Bank Ghana",
  ecobank: "Ecobank Ghana Ltd",
  fidelity: "Fidelity Bank Limited",
  gcb: "GCB Bank PLC",
  gtbank: "Guaranty Trust Bank (GTBank)",
  nib: "National Investment Bank (NIB)",
  prudential: "Prudential Bank Ltd",
  republic: "Republic Bank Limited",
  stanbic: "Stanbic Bank",
  standardchartered: "Standard Chartered Bank",
  uba: "United Bank for Africa (UBA)",
  umb: "Universal Merchant Bank (UMB)",
  zenith: "Zenith Bank Ghana Ltd",
};

/** "Ecobank Ghana" → "ecobank": the name without the words every bank shares. */
const bare = (name: string) =>
  name
    .toLowerCase()
    .replace(/\(.*?\)/g, "")
    .replace(/\b(bank|ghana|gh|limited|ltd|plc)\b/g, "")
    .replace(/[^a-z]/g, "");

/** The bank's name as the bank list has it. A name that isn't on the list (a bank abroad, a wallet) comes back as it was. */
export function listedBank(name: string): string {
  if (!name || MOCK_BANK_CODES[name]) return name;
  const key = bare(name);
  return ALIASES[key] ?? Object.keys(MOCK_BANK_CODES).find((b) => key !== "" && bare(b) === key) ?? name;
}

/** The methods a payment to another local bank can travel by. */
export const LOCAL_BANK_METHODS = ["gip", "ach", "ach-nrt"] as const;

/** ACH and ACH NRT go to a branch, so one has to be chosen. GIP goes to the bank. */
export const needsBranch = (method: string | undefined) => method === "ach" || method === "ach-nrt";

export const bankBranches = (bank: string): readonly BankBranch[] => MOCK_BANK_CODES[listedBank(bank)]?.branches ?? [];

/**
 * The sort code a payment travels with: the bank's own on GIP, the chosen branch's on ACH and ACH NRT. Empty when the
 * branch still has to be chosen, or `branchCode` belongs to another bank.
 */
export function routeSortCode(bank: string, method: string | undefined, branchCode?: string): string {
  if (!needsBranch(method)) return MOCK_BANK_CODES[listedBank(bank)]?.sortCode ?? "";
  return bankBranches(bank).some((b) => b.sortCode === branchCode) ? (branchCode ?? "") : "";
}

/** A sort code for reading: "Ho · 030106" for a branch, the code alone for a bank. */
export function sortCodeText(bank: string, sortCode: string | undefined): string {
  const branch = bankBranches(bank).find((b) => b.sortCode === sortCode);
  return branch ? `${branch.name} · ${branch.sortCode}` : (sortCode ?? "");
}
