/**
 * Reads a list of GCB account numbers from a spreadsheet, for the Accounts step of corporate enrolment ("Upload a List").
 *
 * One number per row, under a column headed "Account Number": the Excel template, or a CSV. Each number is checked with
 * the same rules as a typed one (`accountNumberProblem`). Good numbers come back; the rest come back with their row and
 * the reason, so one bad row doesn't send the whole file back. Nothing is added here: the dialog shows the numbers and
 * the Accounts step adds them once the person confirms.
 */

import { accountNumberProblem, cleanAccountNumber } from "@/lib/corporate-enrolment";
import { splitCsvRow } from "@/lib/csv";
import { downloadXlsx, readXlsxRows, type SheetRow } from "@/lib/xlsx";

export const ACCOUNT_LIST_HEADER = "Account Number";

/** The file types the upload accepts. */
export const ACCOUNT_LIST_ACCEPT = ".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv";

/** Headings the reader accepts for the column, compared without case, spaces or punctuation. */
const HEADINGS = ["accountnumber", "account", "number"];

const headingKey = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");

export interface AccountListResult {
  /** Digits only, in file order, without duplicates. */
  numbers: string[];
  /** One per row that wasn't added. `row` is the row number a spreadsheet shows. */
  problems: { row: number; reason: string }[];
}

/** The template: one column, text-formatted so a typed number stays whole. */
export function downloadAccountTemplate(): void {
  downloadXlsx("GCB-account-numbers-template.xlsx", [
    {
      name: "Accounts",
      columns: [{ header: ACCOUNT_LIST_HEADER, width: 24, text: true }],
      rows: [],
    },
  ]);
}

/** The file's rows as cells, from an Excel workbook's first sheet or a CSV. Row numbers match what a spreadsheet shows. */
export async function readAccountFile(file: File): Promise<{ rows: SheetRow[] } | { problem: string }> {
  const unreadable = "This file cannot be read. Please save it as an Excel workbook (.xlsx) and try again.";
  if (/\.xlsx$/i.test(file.name)) {
    try {
      return { rows: await readXlsxRows(await file.arrayBuffer()) };
    } catch {
      return { problem: unreadable };
    }
  }
  if (/\.csv$/i.test(file.name)) {
    try {
      const text = (await file.text()).replace(/^﻿/, "");
      const rows = text
        .split(/\r\n|\r|\n/)
        .map((line, i) => ({ row: i + 1, cells: splitCsvRow(line) }))
        .filter((r) => r.cells.some((c) => c !== ""));
      return { rows };
    } catch {
      return { problem: unreadable };
    }
  }
  return { problem: "Please upload the Excel template (.xlsx) or a CSV file." };
}

/** Checks the rows: the heading row first, then one account number per row. Blank rows are skipped. */
export function parseAccountRows(rows: readonly SheetRow[]): AccountListResult | { problem: string } {
  if (rows.length === 0) return { problem: "The file is empty." };
  const column = rows[0].cells.findIndex((c) => HEADINGS.includes(headingKey(c)));
  if (column < 0) return { problem: `The file has no ${ACCOUNT_LIST_HEADER} column. Please use the template.` };

  const numbers: string[] = [];
  const problems: AccountListResult["problems"] = [];
  for (const { row, cells } of rows.slice(1)) {
    const raw = (cells[column] ?? "").trim();
    if (!raw) continue;
    const problem = accountNumberProblem(raw);
    if (problem) {
      problems.push({ row, reason: problem });
      continue;
    }
    const digits = cleanAccountNumber(raw);
    if (numbers.includes(digits)) {
      problems.push({ row, reason: "This account is listed more than once." });
      continue;
    }
    numbers.push(digits);
  }
  if (numbers.length === 0 && problems.length === 0) {
    return { problem: "The file has no account numbers under the heading row." };
  }
  return { numbers, problems };
}
