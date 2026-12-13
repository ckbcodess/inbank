/**
 * Reads a list of GCB accounts from a spreadsheet, for the Accounts step of corporate enrolment ("Upload a List").
 *
 * One account per row: its number under "Account Number" and the name shown on it under "Account Name" (designer,
 * 2026-12-13). The name column is optional, so files made from the older one-column template still read; a row without a
 * name comes in with an empty one, which the Accounts step then asks for. CSV only (designer, 2026-12-13). Each number is checked with
 * the same rules as a typed one (`accountNumberProblem`). Good numbers come back; the rest come back with their row and
 * the reason, so one bad row doesn't send the whole file back. Nothing is added here: the dialog shows the numbers and
 * the Accounts step adds them once the person confirms.
 */

import { GCB_ACCOUNT_DIGITS, accountNumberProblem, cleanAccountNumber } from "@/lib/corporate-enrolment";
import { CSV_ACCEPT, CSV_ONLY, downloadCsv, looksLikeExcelScientific, splitCsvRow } from "@/lib/csv";
import type { SheetRow } from "@/lib/xlsx";

export const ACCOUNT_LIST_HEADER = "Account Number";
export const ACCOUNT_NAME_HEADER = "Account Name";

/** The file types the upload accepts. */
export const ACCOUNT_LIST_ACCEPT = CSV_ACCEPT;

/** Headings the reader accepts for each column, compared without case, spaces or punctuation. */
const HEADINGS = ["accountnumber", "account", "number"];
const NAME_HEADINGS = ["accountname", "name", "nameonaccount", "accounttitle"];

const headingKey = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");

export interface AccountListResult {
  /** In file order, without duplicate numbers. `number` is digits only; `name` is trimmed, and empty when not given. */
  accounts: { number: string; name: string }[];
  /** One per row that wasn't added. `row` is the row number a spreadsheet shows. */
  problems: { row: number; reason: string }[];
}

/** How to fill each column of the template, for the upload dialog's guide, from the same headers the reader checks. */
export function accountFillGuide(): { column: string; optional: boolean; what: string }[] {
  return [
    {
      column: ACCOUNT_LIST_HEADER,
      optional: false,
      what: `The ${GCB_ACCOUNT_DIGITS}-digit GCB account number, one per row. In Excel, format the column as Text first so the number isn't shortened.`,
    },
    {
      column: ACCOUNT_NAME_HEADER,
      optional: true,
      what: "The name on the account, as on a statement. Left empty, you enter it on the next screen.",
    },
  ];
}

/** The template: the heading row only, so no example account is uploaded by mistake. */
export function downloadAccountTemplate(): void {
  downloadCsv("GCB-accounts-template.csv", [[ACCOUNT_LIST_HEADER, ACCOUNT_NAME_HEADER]]);
}

/** The file's rows as cells. CSV only; row numbers match what a spreadsheet shows. */
export async function readAccountFile(file: File): Promise<{ rows: SheetRow[] } | { problem: string }> {
  if (!/\.csv$/i.test(file.name)) return { problem: CSV_ONLY };
  try {
    const text = (await file.text()).replace(/^\uFEFF/, "");
    const rows = text
      .split(/\r\n|\r|\n/)
      .map((line, i) => ({ row: i + 1, cells: splitCsvRow(line) }))
      .filter((r) => r.cells.some((c) => c !== ""));
    return { rows };
  } catch {
    return { problem: "This file cannot be read. Please save it as a CSV file and try again." };
  }
}

/** Checks the rows: the heading row first, then one account per row. Blank rows are skipped. */
export function parseAccountRows(rows: readonly SheetRow[]): AccountListResult | { problem: string } {
  if (rows.length === 0) return { problem: "The file is empty." };
  const column = rows[0].cells.findIndex((c) => HEADINGS.includes(headingKey(c)));
  if (column < 0) return { problem: `The file has no ${ACCOUNT_LIST_HEADER} column. Please use the template.` };
  const nameColumn = rows[0].cells.findIndex((c, i) => i !== column && NAME_HEADINGS.includes(headingKey(c)));

  const accounts: AccountListResult["accounts"] = [];
  const problems: AccountListResult["problems"] = [];
  for (const { row, cells } of rows.slice(1)) {
    const raw = (cells[column] ?? "").trim();
    if (!raw) continue;
    if (looksLikeExcelScientific(raw)) {
      problems.push({ row, reason: "Excel has shortened this number. Format the column as Text, type it again and save." });
      continue;
    }
    const problem = accountNumberProblem(raw);
    if (problem) {
      problems.push({ row, reason: problem });
      continue;
    }
    const digits = cleanAccountNumber(raw);
    if (accounts.some((a) => a.number === digits)) {
      problems.push({ row, reason: "This account is listed more than once." });
      continue;
    }
    accounts.push({ number: digits, name: nameColumn < 0 ? "" : (cells[nameColumn] ?? "").trim() });
  }
  if (accounts.length === 0 && problems.length === 0) {
    return { problem: "The file has no account numbers under the heading row." };
  }
  return { accounts, problems };
}
