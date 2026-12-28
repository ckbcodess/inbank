/**
 * Bulk payments (BRD v2 §13 portal bulk payment, §14, BRL-21, SEC-19, FR-COR-39). A batch is many payments from one
 * account, uploaded as a CSV (sheet is read-only). Every line is checked before anything is submitted: required
 * fields, the account number's shape, Excel scientific notation, negative/invalid amounts, the payment type,
 * duplicates (a line repeated inside the file, already in a prior batch, or the whole file submitted before), and
 * simulated name verification (BRL-17).
 *
 * A batch may go without the lines that fail. They are kept on it as "left out", with why, for the initiator and the
 * approver to see, and can be fixed and sent as a follow-up batch. Lines that fail at the receiving bank after release
 * can also be exported or retried as a follow-up batch.
 *
 * Payment types are the single transfer's: GCB, GIP, ACH, ACH NRT and mobile money, with fees from the shared table, so
 * a fee reads the same here as on a single payment. A mobile money line carries the network in the bank column and the
 * number in the account column. ACH and ACH NRT go to a branch, so their lines need its sort code; GIP takes the bank's
 * own and fills it in. Express, GhanaPay rules and OBVAM wait on the bank (see WORKING_LOG).
 *
 * Mock data, in memory, like the rest of the prototype's store.
 */

import { detectTelcoNetwork, getDetailedFeeBreakdown, NETWORKS, PAYMENT_METHODS } from "@/components/payments/flows/shared";
import { LOCAL_BANK_METHODS, MOCK_BANK_CODES, listedBank, needsBranch, routeSortCode } from "../bank-codes-mock";
import { csvRows, looksLikeExcelScientific, splitCsvRow } from "../csv";
import { formatShortDate, recordTransaction, type Transaction } from "../mock-data";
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

/** Upload limits (OI-09 placeholder values until the bank confirms production targets). */
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_BATCH_LINES = 2_000;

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
  /** Set when the raw amount cell wasn't a valid positive number (e.g. negative or non-numeric). */
  rawAmount?: string;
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

export type BatchScheduleKind = "now" | "later" | "repeat";
export type BatchRepeatFrequency = "Weekly" | "Monthly" | "Quarterly";

export interface BatchSchedule {
  kind: BatchScheduleKind;
  startDate?: string; // YYYY-MM-DD
  startTime?: string; // HH:mm
  frequency?: BatchRepeatFrequency;
  endDate?: string; // YYYY-MM-DD
  status?: "active" | "paused" | "cancelled";
}

export function formatSchedule(schedule?: BatchSchedule): string {
  if (!schedule || schedule.kind === "now") return "Send immediately";
  if (schedule.kind === "later") {
    const date = schedule.startDate || "Date not set";
    return schedule.startTime ? `On ${date} at ${schedule.startTime}` : `On ${date}`;
  }
  const freq = schedule.frequency ?? "Monthly";
  const start = schedule.startDate ? ` starting ${schedule.startDate}` : "";
  const end = schedule.endDate ? ` until ${schedule.endDate}` : "";
  return `${freq}${start}${end}`;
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
  schedule?: BatchSchedule;
  lines: BatchLine[];
  leftOut?: LeftOutLine[];
  /** The follow-up batch that took the left-out payments on. */
  leftOutSentAs?: string;
  /** The follow-up batch that retried bank-failed payments. */
  failedRetriedAs?: string;
  /** The ledger entry and the approval item it created. */
  transactionId?: string;
  approvalId?: string;
  /** Who approved or returned a sample batch that has no approval item behind it. Real ones read the approval's trail. */
  decided?: { by: string; at: string };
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

export interface LineWarning {
  field: LineField;
  short: string;
  message: string;
}

export type NameCheckStatus = "matched" | "mismatch" | "unverified";

export interface NameCheckResult {
  status: NameCheckStatus;
  resolvedName?: string;
}

/**
 * Simulated account / wallet name enquiry (BRL-17).
 * - Accounts ending `0000` cannot be verified (matches `releaseBatch` bank failure).
 * - Accounts ending `9999` return a mismatched mock name so reviewers can inspect the mismatch state.
 * - Valid lines resolve as matched.
 */
export function verifyLineName(line: BulkLine): NameCheckResult {
  const d = digits(line.account);
  if (!line.name.trim() || d.length < 10) return { status: "unverified" };
  if (d.endsWith("0000")) return { status: "unverified" };
  if (d.endsWith("9999")) {
    const parts = line.name.trim().split(/\s+/);
    const resolvedName = parts.length > 1 ? `${parts[0]} K. ${parts[parts.length - 1]}` : `${line.name.trim()} Enterprise`;
    return { status: "mismatch", resolvedName };
  }
  return { status: "matched", resolvedName: line.name.trim() };
}

/** What's wrong with a line, if anything, and where. Duplicates are found across the whole batch. */
export function lineIssues(line: BulkLine, all: BulkLine[]): LineIssue[] {
  const issues: LineIssue[] = [];
  const add = (field: LineField, short: string, message: string) => issues.push({ field, short, message });
  if (!line.name.trim()) add("name", "Add name", "Add the recipient's name.");
  const accountScientific = looksLikeExcelScientific(line.account);
  const n = digits(line.account).length;
  if (accountScientific) {
    add("account", "Excel shortened", "Excel turned this account number into scientific notation. Format the column as Text and re-save as CSV.");
  } else if (line.rail === "momo") {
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
  if (line.amount < 0) {
    add("amount", "Negative amount", "The amount cannot be negative.");
  } else if (!(line.amount > 0)) {
    add("amount", line.rawAmount ? "Invalid amount" : "Add amount", line.rawAmount ? `Could not read "${line.rawAmount}" as an amount.` : "The amount should be more than zero.");
  }
  if (!accountScientific && n > 0) {
    const twin = all.find(
      (o) =>
        o.row < line.row &&
        digits(o.account) === digits(line.account) &&
        o.amount === line.amount &&
        o.reference.trim().toLowerCase() === line.reference.trim().toLowerCase(),
    );
    if (twin) add("reference", `Repeats line ${twin.row}`, `Same as line ${twin.row}: same account, amount and reference.`);
    const sent = alreadyIn(line);
    if (sent) add("reference", `Already in ${sent.id}`, `Already in ${sent.id}. Change the reference to pay again.`);
  }
  return issues;
}

/**
 * Non-blocking warnings: same account and amount as a prior non-returned batch when the reference is blank
 * or different, so accidental double payroll runs are caught without blocking legitimate repeat payments.
 */
export function lineWarnings(line: BulkLine, all: BulkLine[]): LineWarning[] {
  const warnings: LineWarning[] = [];
  const d = digits(line.account);
  if (d.length === 0 || !(line.amount > 0) || looksLikeExcelScientific(line.account)) return warnings;

  const ref = line.reference.trim().toLowerCase();
  if (!ref) {
    const prior = BULK_BATCHES.find(
      (b) =>
        b.status !== "returned" &&
        b.lines.some((o) => o.status !== "failed" && digits(o.account) === d && o.amount === line.amount),
    );
    if (prior) {
      warnings.push({
        field: "reference",
        short: `Similar in ${prior.id}`,
        message: `Same account and amount appeared in ${prior.id} (no reference provided to verify).`,
      });
    }
    const twinDifferentRef = all.find(
      (o) => o.row < line.row && digits(o.account) === d && o.amount === line.amount && o.reference.trim().toLowerCase() !== ref,
    );
    if (twinDifferentRef) {
      warnings.push({
        field: "reference",
        short: `Matches line ${twinDifferentRef.row}`,
        message: `Same account and amount as line ${twinDifferentRef.row} with a different reference.`,
      });
    }
  }
  return warnings;
}

export function lineErrors(line: BulkLine, all: BulkLine[]): string[] {
  return lineIssues(line, all).map((i) => i.message);
}

/**
 * A batch that already carries this payment. A failed or returned one doesn't count, as nothing was paid. A line with
 * no reference isn't hard-blocked (handled as a soft warning in `lineWarnings`).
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

/** Left-out or failed payments as lines to work on again. */
export function toDrafts(lines: Array<Pick<BulkLine, "row" | "name" | "bank" | "sortCode" | "account" | "rail" | "amount" | "reference">>): BulkLine[] {
  return renumber(lines.map(({ row, name, bank, sortCode, account, rail, amount, reference }) => ({ row, name, bank, sortCode, account, rail, amount, reference })));
}

export function renumber(lines: BulkLine[]): BulkLine[] {
  return lines.map((l, i) => ({ ...l, row: i + 1 }));
}

export function totals(lines: BulkLine[]) {
  const amount = sumMoney(lines.map((l) => (l.amount > 0 ? l.amount : 0)));
  const fees = sumMoney(lines.map((l) => feeFor(l.rail)));
  return { amount, fees, debit: roundMoney(amount + fees) };
}

/** The fee a batch line was charged. A failed line was never debited, so it carries none (to confirm with the bank). */
export function lineFee(line: BatchLine): number {
  return line.status === "failed" ? 0 : feeFor(line.rail);
}

/**
 * A batch's statement: what was in the file, less what didn't go, plus fees, is what left the account. Use this for any
 * figure about a submitted batch; `totals` is for lines not yet sent, where nothing can have failed.
 */
export function batchTotals(batch: BulkBatch) {
  const amountOf = (lines: BulkLine[]) => totals(lines).amount;
  const failedLines = batch.lines.filter((l) => l.status === "failed");
  const notSentLines = batch.leftOut ?? [];
  const amount = amountOf(batch.lines.filter((l) => l.status !== "failed"));
  const fees = sumMoney(batch.lines.map(lineFee));
  return {
    inFile: { count: batch.lines.length + notSentLines.length, amount: amountOf([...batch.lines, ...notSentLines]) },
    notSent: { count: notSentLines.length, amount: amountOf(notSentLines) },
    failed: { count: failedLines.length, amount: amountOf(failedLines) },
    /** What reached or is on its way to payees, before fees. */
    amount,
    fees,
    debit: roundMoney(amount + fees),
  };
}

/** "2026-08-25 09:15" as "Aug 25, 09:15". */
export function formatBatchTimestamp(value: string): string {
  const date = formatShortDate(value.slice(0, 10));
  const time = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(value) ? value.slice(11, 16) : "";
  return time ? `${date}, ${time}` : date;
}

/* ── CSV ───────────────────────────────────────────────────────────────────── */

export const CSV_HEADER = "name,bank,branch_code,account_number,payment_type,amount,reference";

/** Template rows for downloadCsv (UTF-8 BOM safe). */
export const CSV_TEMPLATE_ROWS: string[][] = [
  CSV_HEADER.split(","),
  ["Ama Darko", "Absa Bank Ghana Limited", "030104", "0119223477120", "ACH", "3800.00", "October salary"],
  ["Yaw Mensah", "Ecobank Ghana Ltd", "080101", "1441009873311", "GIP", "4100.00", "October salary"],
  ["Akua Boakye", "GCB Bank PLC", "", "1001223477990", "GCB", "3950.00", "October salary"],
  ["Kofi Boateng", "AT Money", "", "0277456789", "MOMO", "1200.00", "October salary"],
];

/** A template with example lines, so the first upload has the right columns. */
export const CSV_TEMPLATE = `${CSV_TEMPLATE_ROWS.map((r) => r.join(",")).join("\n")}\n`;

/** Downloadable reference of valid bank names, GIP sort codes, and ACH/NRT branch codes. */
export function bankCodesReferenceRows(): string[][] {
  const rows: string[][] = [["bank", "payment_type", "branch_name", "branch_code"]];
  for (const [bank, entry] of Object.entries(MOCK_BANK_CODES)) {
    rows.push([bank, "GIP", "Bank Sort Code", entry.sortCode]);
    for (const branch of entry.branches) {
      rows.push([bank, "ACH / NRT", branch.name, branch.sortCode]);
    }
  }
  return rows;
}

/** Fills what the payment type already says: canonical bank name, GCB's name, GIP sort code, wallet network, leading zero. */
function normaliseLine(line: BulkLine): BulkLine {
  if (looksLikeExcelScientific(line.account)) return line;
  if (line.rail === "gcb") return { ...line, bank: line.bank ? listedBank(line.bank) : GCB_BANK };
  if (line.rail === "gip") {
    const bank = listedBank(line.bank);
    return { ...line, bank, sortCode: routeSortCode(bank, "gip") || undefined };
  }
  if (line.rail !== "momo") {
    return { ...line, bank: listedBank(line.bank) };
  }
  const account = toLocalMobile(line.account) || line.account;
  const operator = operatorFromName(line.bank);
  const network = NETWORKS.find((w) => operator && operatorFromName(w) === operator) ?? detectTelcoNetwork(account)?.walletName;
  return { ...line, account, bank: network ?? line.bank };
}

/** Why a file can't be taken at all, before its lines are read. */
export const FILE_NOT_CSV = "Upload a CSV or Excel (.xlsx) file.";
export const FILE_NOT_SPREADSHEET = "Upload a CSV or Excel (.xlsx) file.";
export const FILE_UNREADABLE = "We couldn't read the file. Try again.";
export const FILE_TOO_LARGE = "This file is larger than 5 MB. Split it into smaller batches and upload again.";
export const FILE_TOO_MANY_ROWS = `This file has more than ${MAX_BATCH_LINES.toLocaleString("en-GH")} payments. Split it into smaller batches.`;
export const duplicateProblem = (b: BulkBatch) => `Already submitted as ${b.id} on ${b.submittedAt.slice(0, 10)}.`;

/** A spreadsheet drops a code's leading zero ("030104" comes back as 30104), so it is put back. */
const sortCodeCell = (v: string) => {
  if (looksLikeExcelScientific(v)) return v.trim();
  return digits(v) ? digits(v).padStart(6, "0") : undefined;
};

/** Parses an amount cell safely without stripping a minus sign or hiding malformed decimals. */
function parseAmount(raw: string): { amount: number; rawAmount?: string } {
  const cleaned = raw.replace(/\s+/g, "").replace(/,/g, "").replace(/^(GHS|GH₵|₵)/i, "");
  if (!cleaned) return { amount: 0 };
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return { amount: 0, rawAmount: raw.trim() };
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return { amount: 0, rawAmount: raw.trim() };
  return { amount: n };
}

export function parseRows(rows: string[][]): { lines: BulkLine[] } | { problem: string } {
  const clean = rows.filter((r) => r.some((cell) => String(cell ?? "").trim() !== ""));
  if (clean.length === 0) return { problem: "The file is empty." };
  const header = clean[0].map((h) => String(h ?? "").trim().toLowerCase());
  const col = (name: string) => header.indexOf(name);
  // Files made from the first template call this column sort_code.
  const branchCol = Math.max(col("branch_code"), col("sort_code"));
  const needed = ["name", "bank", "account_number", "payment_type", "amount"];
  const missing = needed.filter((n) => col(n) < 0);
  if (missing.length > 0) {
    return { problem: `The file is missing the ${missing.join(", ")} column${missing.length > 1 ? "s" : ""}. Use the template.` };
  }
  if (clean.length === 1) return { problem: "The file has no payment lines under the header." };
  if (clean.length - 1 > MAX_BATCH_LINES) return { problem: FILE_TOO_MANY_ROWS };
  const lines = clean.slice(1).map((r, i) => {
    const c = r.map((v) => String(v ?? "").trim());
    const type = (c[col("payment_type")] ?? "").toLowerCase().replace(/\s+/g, "-");
    const { amount, rawAmount } = parseAmount(c[col("amount")] ?? "");
    return normaliseLine({
      row: i + 1,
      name: c[col("name")] ?? "",
      bank: c[col("bank")] ?? "",
      sortCode: branchCol >= 0 ? sortCodeCell(c[branchCol] ?? "") : undefined,
      account: c[col("account_number")] ?? "",
      rail: type === "nrt" ? "ach-nrt" : type === "mobile-money" ? "momo" : type,
      amount,
      rawAmount,
      reference: col("reference") >= 0 ? (c[col("reference")] ?? "") : "",
    });
  });
  return { lines };
}

/** Reads a CSV in the template's columns. Returns the lines, or why the file can't be read at all. */
export function parseCsv(text: string): { lines: BulkLine[] } | { problem: string } {
  const rows = csvRows(text);
  if (rows.length === 0) return { problem: "The file is empty." };
  return parseRows(rows.map((r) => splitCsvRow(r)));
}

/** Rows of failed / invalid lines for UTF-8 BOM downloadCsv. */
export function errorReportRows(lines: BulkLine[]): string[][] {
  const rows = lines
    .map((l) => ({ l, errors: lineErrors(l, lines) }))
    .filter((x) => x.errors.length > 0)
    .map(({ l, errors }) => [
      String(l.row),
      l.name,
      l.bank,
      l.sortCode ?? "",
      l.account,
      l.rail.toUpperCase(),
      l.rawAmount ?? String(l.amount),
      l.reference,
      errors.join(" "),
    ]);
  return [["line", ...CSV_HEADER.split(","), "problem"], ...rows];
}

/** Left-out lines directly as CSV rows (when already separated from the active sheet). */
export function leftOutReportRows(lines: LeftOutLine[]): string[][] {
  return [
    ["line", ...CSV_HEADER.split(","), "problem"],
    ...lines.map((l) => [
      String(l.row),
      l.name,
      l.bank,
      l.sortCode ?? "",
      l.account,
      l.rail.toUpperCase(),
      l.rawAmount ?? String(l.amount),
      l.reference,
      l.problem,
    ]),
  ];
}

/** Full settlement report rows for a batch detail page. */
export function batchReportRows(batch: BulkBatch): string[][] {
  return [
    ["line", "name", "bank", "branch_code", "account_number", "payment_type", "amount", "fee", "reference", "status", "failure"],
    ...batch.lines.map((l) => [
      String(l.row),
      l.name,
      l.bank,
      l.sortCode ?? "",
      l.account,
      l.rail.toUpperCase(),
      l.amount.toFixed(2),
      lineFee(l).toFixed(2),
      l.reference,
      l.status,
      l.failure ?? "",
    ]),
  ];
}

/** Failed lines from a released batch, formatted in template columns plus the bank failure reason. */
export function failedBatchLinesRows(batch: BulkBatch): string[][] {
  return [
    ["line", ...CSV_HEADER.split(","), "failure"],
    ...batch.lines
      .filter((l) => l.status === "failed")
      .map((l) => [
        String(l.row),
        l.name,
        l.bank,
        l.sortCode ?? "",
        l.account,
        l.rail.toUpperCase(),
        l.amount.toFixed(2),
        l.reference,
        l.failure ?? "",
      ]),
  ];
}

/** The lines that need attention, with the reason, as a CSV string (with UTF-8 BOM). */
export function errorReportCsv(lines: BulkLine[]): string {
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return `\uFEFF${errorReportRows(lines).map((r) => r.map(esc).join(",")).join("\r\n")}\r\n`;
}

/** A short, stable fingerprint of a file's content. */
export function fingerprint(text: string): string {
  let h = 5381;
  const norm = text.replace(/\r\n?/g, "\n").trim();
  for (let i = 0; i < norm.length; i++) h = ((h << 5) + h + norm.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/* ── Draft persistence (prototype localStorage) ────────────────────────────── */

const DRAFT_KEY = "nibs:bulk-draft:v1";

export interface BulkDraft {
  savedAt: string;
  batchName: string;
  fromId: string;
  file: { name: string; hash: string } | null;
  lines: BulkLine[];
  aside: LeftOutLine[];
  schedule?: BatchSchedule;
}

export function saveDraft(draft: Omit<BulkDraft, "savedAt">): void {
  try {
    const payload: BulkDraft = { ...draft, savedAt: new Date().toISOString() };
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private-mode failures.
  }
}

export function loadDraft(): BulkDraft | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BulkDraft;
    if (!Array.isArray(parsed?.lines) || parsed.lines.length === 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearDraft(): void {
  try {
    window.localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Ignore storage errors.
  }
}

/* ── Batches ───────────────────────────────────────────────────────────────── */

function seedLines(lines: Omit<BatchLine, "row">[]): BatchLine[] {
  return lines.map((l, i) => ({ ...l, row: i + 1 }));
}

/** Deterministic extra batches so Past Batches pagination, filters, and search show real scale. */
const EXTRA_TITLES = [
  "Supplier Settlement",
  "Vendor Payouts",
  "Casual Labour",
  "Transport Allowances",
  "Regional Stipends",
  "Monthly Retainers",
  "Field Operations",
  "Utility Reimbursements",
  "Fuel Cards Top-up",
  "Agency Fees",
];

const EXTRA_SENDERS = ["Ransford Gyasi", "Abena Boateng", "Kwame Mensah"];

const EXTRA_BATCHES: BulkBatch[] = Array.from({ length: 28 }, (_, i) => {
  const num = 89 - i;
  const id = `batch-${String(num).padStart(4, "0")}`;
  const month = String(Math.max(1, 8 - Math.floor((i + 1) / 4))).padStart(2, "0");
  const day = String(Math.max(1, 28 - ((i * 3) % 26))).padStart(2, "0");
  const status: BulkBatch["status"] =
    i === 0 ? "awaiting-approval" : i === 3 || i === 12 ? "returned" : "released";
  const hasFailed = status === "released" && (i === 2 || i === 9 || i === 17);
  const lineCount = 4 + (i % 6);
  const lines: BatchLine[] = Array.from({ length: lineCount }, (_, j) => ({
    row: j + 1,
    name: ["Ama Darko", "Yaw Mensah", "Akua Boakye", "Kofi Nyarko", "Efua Owusu", "Kwesi Amoah", "Esi Quaye", "Fiifi Ofori", "Abena Sarpong"][(i + j) % 9],
    bank: ["Absa Bank Ghana Limited", "Ecobank Ghana Ltd", "GCB Bank PLC", "Stanbic Bank", "Fidelity Bank Limited"][(i + j) % 5],
    sortCode: (i + j) % 5 === 2 ? undefined : ["030104", "080101", undefined, "200102", "090105"][(i + j) % 5],
    account: (i + j) % 5 === 2 ? `10012234${String(10000 + i * 17 + j)}` : `01192234${String(10000 + i * 19 + j)}`,
    rail: (i + j) % 5 === 2 ? "gcb" : ["ach", "gip", "gcb", "ach", "ach-nrt"][(i + j) % 5],
    amount: 1_200 + ((i * 3 + j * 7) % 10) * 350,
    reference: `${EXTRA_TITLES[i % EXTRA_TITLES.length]} ${month}`,
    status:
      status === "awaiting-approval" || status === "returned"
        ? "waiting"
        : hasFailed && j === 0
          ? "failed"
          : i === 1 && j === 1
            ? "processing"
            : "paid",
    failure: hasFailed && j === 0 ? "The receiving bank rejected this account. Nothing was debited for this line." : undefined,
  }));
  const schedule: BatchSchedule | undefined =
    i === 0
      ? { kind: "later", startDate: "2026-09-01", startTime: "08:00", status: "active" }
      : i === 4
        ? { kind: "repeat", frequency: "Monthly", startDate: "2026-08-25", status: "active" }
        : i === 11
          ? { kind: "repeat", frequency: "Monthly", startDate: "2026-07-28", status: "paused" }
          : undefined;
  return {
    id,
    name: `${EXTRA_TITLES[i % EXTRA_TITLES.length]} — ${month}/2026`,
    accountId: "acc-002",
    fileName: `${EXTRA_TITLES[i % EXTRA_TITLES.length].toLowerCase().replace(/\s+/g, "-")}-${month}.csv`,
    fileHash: `seed-${num}`,
    submittedBy: EXTRA_SENDERS[i % EXTRA_SENDERS.length],
    submittedAt: `2026-${month}-${day} 09:${String((i * 7) % 60).padStart(2, "0")}`,
    decided:
      status === "awaiting-approval"
        ? undefined
        : { by: "Esther Appiah", at: `2026-${month}-${day} 11:${String((i * 11) % 60).padStart(2, "0")}` },
    status,
    schedule,
    lines,
  };
});

export const BULK_BATCHES: BulkBatch[] = [
  {
    id: "batch-0092",
    name: "Monthly Staff Stipends",
    accountId: "acc-001",
    fileName: "staff-stipends-monthly.csv",
    fileHash: "seed-0092",
    submittedBy: "Ransford Gyasi",
    submittedAt: "2026-08-25 09:15",
    decided: { by: "Esther Appiah", at: "2026-08-25 10:40" },
    status: "released",
    schedule: { kind: "repeat", frequency: "Monthly", startDate: "2026-09-25", status: "active" },
    lines: seedLines([
      { name: "Ama Darko", bank: "Absa Bank Ghana Limited", sortCode: "030104", account: "0119223477120", rail: "ach", amount: 1_200, reference: "Transport stipend", status: "paid" },
      { name: "Yaw Mensah", bank: "Ecobank Ghana Ltd", sortCode: "080101", account: "1441009873311", rail: "gip", amount: 1_500, reference: "Field allowance", status: "paid" },
      { name: "Akua Boakye", bank: "GCB Bank PLC", account: "1001223477990", rail: "gcb", amount: 1_100, reference: "Transport stipend", status: "paid" },
      { name: "Kofi Nyarko", bank: "Stanbic Bank", sortCode: "200102", account: "9040007712345", rail: "ach", amount: 1_350, reference: "Meal stipend", status: "paid" },
    ]),
  },
  {
    id: "batch-0091",
    name: "Payroll — August",
    accountId: "acc-002",
    fileName: "payroll-august-2026.csv",
    fileHash: "seed-0091",
    submittedBy: "Ransford Gyasi",
    submittedAt: "2026-08-10 08:40",
    decided: { by: "Esther Appiah", at: "2026-08-10 11:05" },
    status: "released",
    schedule: { kind: "repeat", frequency: "Monthly", startDate: "2026-08-28", status: "active" },
    transactionId: "txn-002",
    lines: seedLines([
      { name: "Ama Darko", bank: "Absa Bank Ghana Limited", sortCode: "030104", account: "0119223477120", rail: "ach", amount: 3_800, reference: "August salary", status: "paid" },
      { name: "Yaw Mensah", bank: "Ecobank Ghana Ltd", sortCode: "080101", account: "1441009873311", rail: "gip", amount: 4_100, reference: "August salary", status: "paid" },
      { name: "Akua Boakye", bank: "GCB Bank PLC", account: "1001223477990", rail: "gcb", amount: 3_950, reference: "August salary", status: "paid" },
      { name: "Kofi Nyarko", bank: "Stanbic Bank", sortCode: "200102", account: "9040007712345", rail: "ach", amount: 4_400, reference: "August salary", status: "processing" },
      { name: "Efua Owusu", bank: "Fidelity Bank Limited", sortCode: "090105", account: "2400118856001", rail: "ach-nrt", amount: 3_650, reference: "August salary", status: "paid" },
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
    decided: { by: "Esther Appiah", at: "2026-08-08 09:50" },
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
      { name: "Ama Darko", bank: "Absa Bank Ghana Limited", sortCode: "030104", account: "0119223477120", rail: "ach", amount: 3_800, reference: "July salary", status: "paid" },
      { name: "Yaw Mensah", bank: "Ecobank Ghana Ltd", sortCode: "080101", account: "1441009873311", rail: "gip", amount: 4_100, reference: "July salary", status: "paid" },
      {
        name: "Kwesi Amoah",
        bank: "Absa Bank Ghana Limited",
        sortCode: "030104",
        account: "0119223477810",
        rail: "ach",
        amount: 4_200,
        reference: "July salary",
        status: "failed",
        failure: "The receiving bank says this account is closed. Nothing was debited for this line.",
      },
    ]),
  },
  ...EXTRA_BATCHES,
];

/** Pause, resume, or cancel a scheduled/repeating batch's future runs. */
export function updateBatchScheduleStatus(id: string, status: "active" | "paused" | "cancelled"): BulkBatch | undefined {
  const batch = findBatch(id);
  if (!batch?.schedule || batch.schedule.kind === "now") return undefined;
  batch.schedule = { ...batch.schedule, status };
  return batch;
}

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
 * the batch whose left-out payments these are. `followsFailed` marks a retry of bank-failed lines.
 */
export function submitBatch(input: {
  name: string;
  accountId: string;
  lines: BulkLine[];
  leftOut?: LeftOutLine[];
  follows?: string;
  followsFailed?: string;
  schedule?: BatchSchedule;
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
    valueDate: input.schedule?.kind === "later" && input.schedule.startDate ? input.schedule.startDate : day,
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
    schedule: input.schedule,
    lines: input.lines.map((l) => ({ ...l, status: "waiting" })),
    leftOut: input.leftOut?.length ? input.leftOut : undefined,
    transactionId: transaction.id,
    approvalId: approval.id,
  };
  BULK_BATCHES.unshift(batch);
  const source = input.follows ? findBatch(input.follows) : undefined;
  if (source) source.leftOutSentAs = id;
  const failedSource = input.followsFailed ? findBatch(input.followsFailed) : undefined;
  if (failedSource) failedSource.failedRetriedAs = id;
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
  for (const b of BULK_BATCHES) {
    if (b.leftOutSentAs === id) b.leftOutSentAs = undefined;
    if (b.failedRetriedAs === id) b.failedRetriedAs = undefined;
  }
}
