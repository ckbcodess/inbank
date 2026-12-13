/** Splits one CSV row into trimmed cells, keeping commas and doubled quotes inside quoted cells. */
export function splitCsvRow(row: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < row.length; i++) {
    const ch = row[i];
    if (ch === '"') {
      if (quoted && row[i + 1] === '"') {
        cur += '"';
        i++;
      } else quoted = !quoted;
    } else if (ch === "," && !quoted) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out.map((c) => c.trim());
}

/** The rows of a CSV that have anything in them, without the byte-order mark Excel adds. */
export function csvRows(text: string): string[] {
  return text
    .replace(/^﻿/, "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .filter((r) => r.trim() !== "");
}

/** One cell, quoted when it holds a comma, a quote or a line break. */
function csvCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** Downloads rows as a CSV. The byte-order mark makes Excel read it as UTF-8, so names with accents survive. */
export function downloadCsv(filename: string, rows: readonly (readonly string[])[]): void {
  const text = `\uFEFF${rows.map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`;
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

/** What to say when a file isn't a CSV: the uploads take CSV only (designer, 2026-12-13). */
export const CSV_ONLY = "Please upload a CSV file. In Excel, choose File, then Save As, then CSV.";

/** The file types an upload offers: CSV only. */
export const CSV_ACCEPT = ".csv,text/csv";

/** A number Excel has turned into scientific notation ("1.00123E+12") when the column wasn't text. */
export function looksLikeExcelScientific(value: string): boolean {
  return /^\d+(\.\d+)?e\+\d+$/i.test(value.trim());
}
