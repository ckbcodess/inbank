/**
 * Bulk payments (BRD v2 §13 portal bulk payment, §14, BRL-21, SEC-19, FR-COR-39). A batch is many payments from one
 * account, entered on screen or uploaded as a CSV. Every line is checked before anything is submitted: required
 * fields, the account number's shape, the payment type, the amount, and duplicates (a line repeated inside the file,
 * or the whole file submitted before). Lines that fail come back with the reason, can be fixed in place or removed,
 * and can be downloaded as an error report. The batch then takes one batch ID and travels the same approval path as
 * a single payment (an Authoriser releases it with a code), against the initiator's limit for its
 * total. On release each line goes out on its own payment type and reports its own status.
 *
 * A batch may go without the lines that fail. They are kept on it as "left out", with why, for the initiator and the
 * approver to see, and can be fixed and sent as a follow-up batch. A line already in a batch (same account, amount and
 * reference) is refused, so sending an edited file again can't pay anyone twice.
 *
 * Payment types are the single transfer's: GCB, GIP, ACH, ACH NRT and mobile money, with fees from the shared table, so
 * a fee reads the same here as on a single payment. A mobile money line carries the network in the bank column and the
 * number in the account column. ACH and ACH NRT go to a branch, so their lines need its sort code; GIP takes the bank's
 * own and fills it in. Express, GhanaPay rules and OBVAM wait on the bank (see WORKING_LOG).
 *
 * Mock data, in memory, like the rest of the prototype's store.
 */

import { detectTelcoNetwork, getDetailedFeeBreakdown, NETWORKS, PAYMENT_METHODS } from "@/components/payments/flows/shared";
import { LOCAL_BANK_METHODS, needsBranch, routeSortCode } from "../bank-codes-mock";
import { csvRows, splitCsvRow } from "../csv";
import { recordTransaction, type Transaction } from "../mock-data";
import { operatorFromName } from "../operators";
import { isCompleteGhanaMobile, toLocalMobile } from "../phone";
import { roundMoney, sumMoney } from "../money";
import { APPROVAL_QUEUE, type ApprovalItem } from "./approvals";
import { destinationOf, GCB_BANK } from "./beneficiaries";
import { approvalPath, queueChanged } from "./controls";

/** The ways money reaches an account at another bank. */
export const BANK_RAILS = LOCAL_BANK_METHODS;
export const BULK_RAILS = ["gcb", ...BANK_RAILS, "momo"] as const;
export type BulkRail = (typeof BULK_RAILS)[number];

export function railLabel(id: string): string {
  if (id === "gcb") return "GCB";
  if (id === "momo") return "Mobile money";
  return PAYMENT_METHODS.find((m) => m.id === id)?.shortName ?? id.toUpperCase();
}

export function feeFor(rail: string): number {
  if (rail === "gcb" || rail === "momo") {
    return getDetailedFeeBreakdown({ rail: rail === "momo" ? "momo" : "bank", bankCategory: "gcb" }).feeAmount;
  }
  return PAYMENT_METHODS.find((m) => m.id === rail)?.fee ?? 0;
}

export interface BulkLine {
  /** Position in the batch, from 1. */
  row: number;
  name: string;
  bank: string;
  /** Another bank only: the bank's sort code on GIP, the branch's on ACH and ACH NRT. */
  sortCode?: string;
  account: string;
  rail: string;
  amount: number;
  reference: string;
}

export type LineStatus = "paid" | "processing" | "failed" | "waiting";

export interface BatchLine extends BulkLine {
  status: LineStatus;
  /** Why it failed at the receiving bank, when it did. */
  failure?: string;
}

/** A payment the batch went without, and why. `row` is its line in what was uploaded. */
export interface LeftOutLine extends BulkLine {
  problem: string;
}

export interface BulkBatch {
  id: string;
  name: string;
  accountId: string;
  fileName?: string;
  /** A fingerprint of the uploaded file, to stop the same file being submitted twice (SEC-19). */
  fileHash?: string;
  submittedBy: string;
  submittedAt: string;
  status: "awaiting-approval" | "returned" | "released";
  lines: BatchLine[];
  leftOut?: LeftOutLine[];
  /** The follow-up batch that took the left-out payments on. */
  leftOutSentAs?: string;
  /** The ledger entry and the approval item it created. */
  transactionId?: string;
  approvalId?: string;
}

/* ── Checking lines ────────────────────────────────────────────────────────── */

const digits = (s: string) => s.replace(/\D/g, "");

export type LineField = "name" | "bank" | "sortCode" | "account" | "rail" | "reference" | "amount";

export interface LineIssue {
  /** The column at fault. A repeat sits with the reference: changing it, or removing the line, is the way out. */
  field: LineField;
  /** Said inside the cell, in a few words. */
  short: string;
  /** The full sentence, for the error report and Left Out. */
  message: string;
}

/** What's wrong with a line, if anything, and where. Duplicates are found across the whole batch. */
export function lineIssues(line: BulkLine, all: BulkLine[]): LineIssue[] {
  const issues: LineIssue[] = [];
  const add = (field: LineField, short: string, message: string) => issues.push({ field, short, message });
  if (!line.name.trim()) add("name", "Add name", "Add the recipient's name.");
  const n = digits(line.account).length;
  if (line.rail === "momo") {
    if (!NETWORKS.includes(line.bank)) add("bank", "Add network", "Add the mobile network.");
    if (!isCompleteGhanaMobile(line.account)) add("account", "Needs 10 digits", "The mobile number should be 10 digits.");
  } else {
    if (!line.bank.trim()) add("bank", "Add bank", "Add the recipient's bank.");
    if (line.bank.trim() && needsBranch(line.rail) && !routeSortCode(line.bank, line.rail, line.sortCode)) {
      if (!line.sortCode) add("sortCode", "Add branch code", "Add the branch code. ACH and NRT need one.");
      else add("sortCode", "Not at this bank", "This branch code isn't one of the bank's branches.");
    }
    if (n === 0) add("account", "Add number", "Add the account number.");
    else if (line.rail === "gcb" && n !== 10 && n !== 13) add("account", "Needs 10 or 13 digits", "A GCB account number is 10 or 13 digits.");
    else if (n < 10 || n > 16 || /[^\d\s-]/.test(line.account)) add("account", "Needs 10 to 16 digits", "The account number should be 10 to 16 digits.");
    if (line.rail !== "gcb" && line.bank && destinationOf(line.bank) === "gcb") add("rail", "Use GCB", "Use GCB as the payment type for a GCB account.");
  }
  if (line.rail === "gcb" && line.bank && destinationOf(line.bank) !== "gcb") add("rail", "Bank isn't GCB", "GCB is only for GCB accounts.");
  if (!BULK_RAILS.includes(line.rail as BulkRail)) add("rail", "Unknown type", "Use GCB, GIP, ACH, NRT or MOMO as the payment type.");
  if (!(line.amount > 0)) add("amount", "Add amount", "The amount should be more than zero.");
  const twin = all.find(
    (o) =>
      o.row < line.row &&
      digits(o.account) === digits(line.account) &&
      o.amount === line.amount &&
      o.reference.trim().toLowerCase() === line.reference.trim().toLowerCase(),
  );
  if (twin && n > 0) add("reference", `Repeats line ${twin.row}`, `Same as line ${twin.row}: same account, amount and reference.`);
  const sent = n > 0 ? alreadyIn(line) : undefined;
  if (sent) add("reference", `Already in ${sent.id}`, `Already in ${sent.id}. Change the reference to pay again.`);
  return issues;
}

export function lineErrors(line: BulkLine, all: BulkLine[]): string[] {
  return lineIssues(line, all).map((i) => i.message);
}

/**
 * A batch that already carries this payment. A failed or returned one doesn't count, as nothing was paid. A line with
 * no reference isn't matched: the same amount to the same person again is ordinary.
 */
function alreadyIn(line: BulkLine): BulkBatch | undefined {
  const reference = line.reference.trim().toLowerCase();
  if (!reference) return undefined;
  return BULK_BATCHES.find(
    (b) =>
      b.status !== "returned" &&
      b.lines.some(
        (o) =>
          o.status !== "failed" &&
          digits(o.account) === digits(line.account) &&
          o.amount === line.amount &&
          o.reference.trim().toLowerCase() === reference,
      ),
  );
}

/** Left-out payments as lines to work on again. */
export function toDrafts(leftOut: LeftOutLine[]): BulkLine[] {
  return renumber(leftOut.map(({ row, name, bank, sortCode, account, rail, amount, reference }) => ({ row, name, bank, sortCode, account, rail, amount, reference })));
}

export function renumber(lines: BulkLine[]): BulkLine[] {
  return lines.map((l, i) => ({ ...l, row: i + 1 }));
}

export function totals(lines: BulkLine[]) {
  const amount = sumMoney(lines.map((l) => l.amount));
  const fees = sumMoney(lines.map((l) => feeFor(l.rail)));
  return { amount, fees, debit: roundMoney(amount + fees) };
}

/* ── CSV ───────────────────────────────────────────────────────────────────── */

export const CSV_HEADER = "name,bank,branch_code,account_number,payment_type,amount,reference";

/** A template with two example lines, so the first upload has the right columns. */
export const CSV_TEMPLATE = `${CSV_HEADER}
Ama Darko,Absa Bank Ghana Limited,030104,0119223477120,ACH,3800.00,October salary
Yaw Mensah,Ecobank Ghana Ltd,080101,1441009873311,GIP,4100.00,October salary
Akua Boakye,GCB Bank PLC,,1001223477990,GCB,3950.00,October salary
Kofi Boateng,AT Money,,0277456789,MOMO,1200.00,October salary
`;

/** Fills what the payment type already says: GCB's name, the bank's sort code on GIP, a wallet's network, a number's leading zero. */
function normaliseLine(line: BulkLine): BulkLine {
  if (line.rail === "gcb") return { ...line, bank: line.bank || GCB_BANK };
  if (line.rail === "gip") return { ...line, sortCode: routeSortCode(line.bank, "gip") || undefined };
  if (line.rail !== "momo") return line;
  const account = toLocalMobile(line.account) || line.account;
  const operator = operatorFromName(line.bank);
  const network = NETWORKS.find((w) => operator && operatorFromName(w) === operator) ?? detectTelcoNetwork(account)?.walletName;
  return { ...line, account, bank: network ?? line.bank };
}

/** Why a file can't be taken at all, before its lines are read. */
export const FILE_NOT_CSV = "That isn't a CSV file. Save it as CSV, then upload it.";
export const FILE_UNREADABLE = "We couldn't read the file. Try again.";
export const duplicateProblem = (b: BulkBatch) => `Already submitted as ${b.id} on ${b.submittedAt.slice(0, 10)}.`;

/** A spreadsheet drops a code's leading zero ("030104" comes back as 30104), so it is put back. */
const sortCodeCell = (v: string) => (digits(v) ? digits(v).padStart(6, "0") : undefined);

/** Reads a CSV in the template's columns. Returns the lines, or why the file can't be read at all. */
export function parseCsv(text: string): { lines: BulkLine[] } | { problem: string } {
  const rows = csvRows(text);
  if (rows.length === 0) return { problem: "The file is empty." };
  const header = splitCsvRow(rows[0]).map((h) => h.toLowerCase());
  const col = (name: string) => header.indexOf(name);
  // Files made from the first template call this column sort_code.
  const branchCol = Math.max(col("branch_code"), col("sort_code"));
  const needed = ["name", "bank", "account_number", "payment_type", "amount"];
  const missing = needed.filter((n) => col(n) < 0);
  if (missing.length > 0) {
    return { problem: `The file is missing the ${missing.join(", ")} column${missing.length > 1 ? "s" : ""}. Use the template.` };
  }
  if (rows.length === 1) return { problem: "The file has no payment lines under the header." };
  const lines = rows.slice(1).map((r, i) => {
    const c = splitCsvRow(r);
    const type = (c[col("payment_type")] ?? "").toLowerCase().replace(/\s+/g, "-");
    return normaliseLine({
      row: i + 1,
      name: c[col("name")] ?? "",
      bank: c[col("bank")] ?? "",
      sortCode: branchCol >= 0 ? sortCodeCell(c[branchCol] ?? "") : undefined,
      account: c[col("account_number")] ?? "",
      rail: type === "nrt" ? "ach-nrt" : type === "mobile-money" ? "momo" : type,
      amount: Number((c[col("amount")] ?? "").replace(/[^0-9.]/g, "")) || 0,
      reference: col("reference") >= 0 ? (c[col("reference")] ?? "") : "",
    });
  });
  return { lines };
}

/** The lines that need attention, with the reason, as a CSV to fix and upload again. */
export function errorReportCsv(lines: BulkLine[]): string {
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const rows = lines
    .map((l) => ({ l, errors: lineErrors(l, lines) }))
    .filter((x) => x.errors.length > 0)
    .map(({ l, errors }) =>
      [String(l.row), l.name, l.bank, l.sortCode ?? "", l.account, l.rail.toUpperCase(), String(l.amount), l.reference, errors.join(" ")].map(esc).join(","),
    );
  return [`line,${CSV_HEADER},problem`, ...rows].join("\n");
}

/** A short, stable fingerprint of a file's content. */
export function fingerprint(text: string): string {
  let h = 5381;
  const norm = text.replace(/\r\n?/g, "\n").trim();
  for (let i = 0; i < norm.length; i++) h = ((h << 5) + h + norm.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/* ── Batches ───────────────────────────────────────────────────────────────── */

function seedLines(lines: Omit<BatchLine, "row">[]): BatchLine[] {
  return lines.map((l, i) => ({ ...l, row: i + 1 }));
}

export const BULK_BATCHES: BulkBatch[] = [
  {
    id: "batch-0091",
    name: "Payroll — August",
    accountId: "acc-002",
    fileName: "payroll-august-2026.csv",
    fileHash: "seed-0091",
    submittedBy: "Ransford Gyasi",
    submittedAt: "2026-08-10 08:40",
    status: "released",
    transactionId: "txn-002",
    lines: seedLines([
      { name: "Ama Darko", bank: "Absa Bank Ghana Limited", account: "0119223477120", rail: "ach", amount: 3_800, reference: "August salary", status: "paid" },
      { name: "Yaw Mensah", bank: "Ecobank Ghana Limited", account: "1441009873311", rail: "gip", amount: 4_100, reference: "August salary", status: "paid" },
      { name: "Akua Boakye", bank: "GCB Bank PLC", account: "1001223477990", rail: "gcb", amount: 3_950, reference: "August salary", status: "paid" },
      { name: "Kofi Nyarko", bank: "Stanbic Bank Ghana Limited", account: "9040007712345", rail: "ach", amount: 4_400, reference: "August salary", status: "processing" },
      { name: "Efua Owusu", bank: "Fidelity Bank Ghana Limited", account: "2400118856001", rail: "ach-nrt", amount: 3_650, reference: "August salary", status: "paid" },
    ]),
  },
  {
    id: "batch-0090",
    name: "Payroll — July",
    accountId: "acc-002",
    fileName: "payroll-july-2026.csv",
    fileHash: "seed-0090",
    submittedBy: "Ransford Gyasi",
    submittedAt: "2026-08-08 09:05",
    status: "released",
    leftOut: [
      {
        row: 4,
        name: "Efua Owusu",
        bank: "Fidelity Bank Limited",
        account: "24001188",
        rail: "gip",
        amount: 3_650,
        reference: "July salary",
        problem: "The account number should be 10 to 16 digits.",
      },
    ],
    lines: seedLines([
      { name: "Ama Darko", bank: "Absa Bank Ghana Limited", account: "0119223477120", rail: "ach", amount: 3_800, reference: "July salary", status: "paid" },
      { name: "Yaw Mensah", bank: "Ecobank Ghana Limited", account: "1441009873311", rail: "gip", amount: 4_100, reference: "July salary", status: "paid" },
      {
        name: "Kwesi Amoah",
        bank: "Absa Bank Ghana Limited",
        account: "0119223477810",
        rail: "ach",
        amount: 4_200,
        reference: "July salary",
        status: "failed",
        failure: "The receiving bank says this account is closed. Nothing was debited for this line.",
      },
    ]),
  },
];

export function findBatch(id: string): BulkBatch | undefined {
  return BULK_BATCHES.find((b) => b.id === id);
}

/** A batch already submitted from the same file, if there is one. */
export function duplicateOf(hash: string): BulkBatch | undefined {
  return BULK_BATCHES.find((b) => b.fileHash === hash && b.status !== "returned");
}

let seq = 91;

function stampNow() {
  const d = new Date().toISOString();
  return { day: d.slice(0, 10), time: d.slice(11, 16) };
}

/**
 * Submit a checked batch for approval: one ledger entry for the total (awaiting approval) and one approval item
 * that carries the batch ID. `lines` are the ones that passed; `leftOut` are kept on the batch, not paid. `follows` is
 * the batch whose left-out payments these are.
 */
export function submitBatch(input: {
  name: string;
  accountId: string;
  lines: BulkLine[];
  leftOut?: LeftOutLine[];
  follows?: string;
  submittedBy: string;
  fileName?: string;
  fileHash?: string;
  /** A To Group payment is a batch too; it travels as "group" so Tasks and history name it, not "Bulk Payments". */
  method?: "bulk" | "group";
}): BulkBatch {
  seq += 1;
  const id = `batch-${String(seq).padStart(4, "0")}`;
  const { day, time } = stampNow();
  const { amount, fees } = totals(input.lines);
  const reference = `NIB-2026-${String(Math.floor(100000 + Math.random() * 899999))}`;

  const transaction: Transaction = {
    id: `txn-${id}`,
    reference,
    date: day,
    time,
    valueDate: day,
    description: input.name,
    counterparty: input.lines.length === 1 ? "1 payee" : `${input.lines.length} payees`,
    counterpartyAccount: "—",
    accountId: input.accountId,
    currency: "GHS",
    amount,
    direction: "debit",
    kind: "bulk",
    state: "awaiting-approval",
    channel: "Bulk Upload",
    paymentMethod: input.method ?? "bulk",
    fee: fees,
    batchId: id,
    category: "Suppliers",
    profileKind: "CORPORATE",
  };
  recordTransaction(transaction);

  const submittedAt = `${day} ${time}`;
  const approval: ApprovalItem = {
    id: `apr-${id}`,
    reference,
    type: "payment",
    description: input.name,
    counterparty: `${input.name} · ${transaction.counterparty}`,
    currency: "GHS",
    amount,
    accountId: input.accountId,
    batchId: id,
    submittedBy: input.submittedBy,
    submittedAt,
    priority: "standard",
    steps: approvalPath(input.submittedBy),
    current: 0,
    status: "open",
    trail: [{ by: input.submittedBy, role: "Initiator", action: "submitted", at: submittedAt }],
  };
  APPROVAL_QUEUE.unshift(approval);

  const batch: BulkBatch = {
    id,
    name: input.name,
    accountId: input.accountId,
    fileName: input.fileName,
    fileHash: input.fileHash,
    submittedBy: input.submittedBy,
    submittedAt,
    status: "awaiting-approval",
    lines: input.lines.map((l) => ({ ...l, status: "waiting" })),
    leftOut: input.leftOut?.length ? input.leftOut : undefined,
    transactionId: transaction.id,
    approvalId: approval.id,
  };
  BULK_BATCHES.unshift(batch);
  const source = input.follows ? findBatch(input.follows) : undefined;
  if (source) source.leftOutSentAs = id;
  queueChanged();
  return batch;
}

/**
 * Release an authorised batch: each line goes out on its own payment type. In the prototype GIP lines are paid at
 * once (as are GCB and mobile money), ACH and ACH NRT lines are processing, and an account number ending 0000 fails at the receiving bank, so the
 * per-line statuses and a failed line can be seen.
 */
export function releaseBatch(id: string): void {
  const batch = findBatch(id);
  if (!batch) return;
  batch.status = "released";
  for (const line of batch.lines) {
    if (digits(line.account).endsWith("0000")) {
      line.status = "failed";
      line.failure = "The receiving bank could not find this account. Nothing was debited for this line.";
    } else line.status = line.rail === "ach" || line.rail === "ach-nrt" ? "processing" : "paid";
  }
}

export function returnBatch(id: string): void {
  const batch = findBatch(id);
  if (batch) batch.status = "returned";
  // A returned follow-up paid nobody, so the batch it came from can send those again.
  for (const b of BULK_BATCHES) if (b.leftOutSentAs === id) b.leftOutSentAs = undefined;
}
