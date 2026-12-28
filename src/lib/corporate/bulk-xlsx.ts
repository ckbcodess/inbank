/**
 * Excel (.xlsx / .xls) parsing and template generation for Bulk Upload.
 * Kept in its own module and dynamically imported so the initial page bundle stays light.
 */

import { CSV_TEMPLATE_ROWS, fingerprint, parseRows, type BulkLine } from "./bulk";

export const SPREADSHEET_ACCEPT =
  ".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel";

export const isExcelFile = (name: string) => /\.(xlsx|xls)$/i.test(name);
export const isSupportedSpreadsheet = (name: string) => /\.(csv|xlsx|xls)$/i.test(name);

/** Reads the first worksheet of an Excel file as formatted text rows to preserve leading zeros. */
export async function parseExcelFile(
  file: File,
): Promise<{ lines: BulkLine[]; hash: string } | { problem: string }> {
  const XLSX = await import("xlsx");
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array", cellText: true, cellDates: false });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) return { problem: "This workbook has no worksheets." };
  const sheet = workbook.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    raw: false,
    defval: "",
  });
  const rows = rawRows.map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? "").trim()) : []));
  const parsed = parseRows(rows);
  if ("problem" in parsed) return parsed;
  const hash = fingerprint(rows.map((r) => r.join(",")).join("\n"));
  return { lines: parsed.lines, hash };
}

/** Downloads an `.xlsx` template with `branch_code` and `account_number` formatted as Text. */
export async function downloadExcelTemplate(): Promise<void> {
  const XLSX = await import("xlsx");
  const sheet = XLSX.utils.aoa_to_sheet(CSV_TEMPLATE_ROWS);
  // Format branch_code (col C / index 2) and account_number (col D / index 3) as Text so Excel keeps leading zeros.
  for (let r = 1; r < CSV_TEMPLATE_ROWS.length; r++) {
    for (const c of [2, 3]) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const cell = sheet[addr];
      if (cell) {
        cell.t = "s";
        cell.z = "@";
      }
    }
  }
  sheet["!cols"] = [
    { wch: 20 },
    { wch: 26 },
    { wch: 14 },
    { wch: 18 },
    { wch: 14 },
    { wch: 12 },
    { wch: 20 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheet, "Bulk Payments");
  XLSX.writeFile(wb, "bulk-payments-template.xlsx");
}
