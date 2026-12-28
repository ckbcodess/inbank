/**
 * Client-side PDF receipt/advice for a bulk payment batch, built with `pdf-lib`
 * (same PDF library used by `request-form-pdf.ts`).
 */

import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { batchTotals, formatSchedule, lineFee, railLabel, type BulkBatch } from "./bulk";

const PAGE_W = 595.28; // A4 portrait
const PAGE_H = 841.89;
const MARGIN = 40;
const LINE_H = 16;

function money(amount: number): string {
  return `GHS ${amount.toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export async function downloadBatchReceiptPdf(batch: BulkBatch, accountLabel?: string): Promise<void> {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const medium = await pdf.embedFont(StandardFonts.HelveticaBold);

  const ink = rgb(0.08, 0.08, 0.08);
  const muted = rgb(0.42, 0.42, 0.42);
  const rule = rgb(0.88, 0.88, 0.88);
  const amber = rgb(1, 0.77, 0.14);

  let page = pdf.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - MARGIN;

  const ensureSpace = (needed: number) => {
    if (y - needed >= MARGIN) return;
    page = pdf.addPage([PAGE_W, PAGE_H]);
    y = PAGE_H - MARGIN;
  };

  // Top amber accent bar + title
  page.drawRectangle({ x: MARGIN, y: y - 4, width: 32, height: 4, color: amber });
  y -= 24;
  page.drawText("GCB Bank PLC — Bulk Payment Advice", { x: MARGIN, y, size: 14, font: medium, color: ink });
  y -= 18;
  page.drawText(batch.name, { x: MARGIN, y, size: 18, font: medium, color: ink });
  y -= 18;

  const sum = batchTotals(batch);
  const meta = [
    `Batch ID: ${batch.id}`,
    `Submitted by: ${batch.submittedBy}`,
    `Submitted at: ${batch.submittedAt}`,
    ...(accountLabel ? [`From account: ${accountLabel}`] : []),
    ...(batch.schedule && batch.schedule.kind !== "now" ? [`Schedule: ${formatSchedule(batch.schedule)}`] : []),
    ...(sum.failed.count > 0 ? [`Failed, not debited: ${sum.failed.count}, ${money(sum.failed.amount)}`] : []),
    `Status: ${batch.status === "awaiting-approval" ? "Pending approval" : batch.status === "returned" ? "Returned" : "Released"}`,
  ];

  for (const line of meta) {
    page.drawText(line, { x: MARGIN, y, size: 10, font: regular, color: muted });
    y -= 14;
  }

  y -= 6;
  page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE_W - MARGIN, y }, thickness: 0.75, color: rule });
  y -= 18;

  page.drawText(`Payments: ${batch.lines.length - sum.failed.count}`, { x: MARGIN, y, size: 11, font: medium, color: ink });
  page.drawText(`Amount: ${money(sum.amount)}`, { x: MARGIN + 120, y, size: 11, font: medium, color: ink });
  page.drawText(`Fees: ${money(sum.fees)}`, { x: MARGIN + 290, y, size: 11, font: medium, color: ink });
  page.drawText(`Total: ${money(sum.debit)}`, { x: MARGIN + 400, y, size: 11, font: medium, color: ink });
  y -= 22;

  // Table header
  const drawTableHeader = () => {
    page.drawRectangle({ x: MARGIN, y: y - 4, width: PAGE_W - MARGIN * 2, height: 18, color: rgb(0.96, 0.96, 0.96) });
    page.drawText("#", { x: MARGIN + 4, y, size: 8.5, font: medium, color: muted });
    page.drawText("Recipient", { x: MARGIN + 26, y, size: 8.5, font: medium, color: muted });
    page.drawText("Bank / Account", { x: MARGIN + 165, y, size: 8.5, font: medium, color: muted });
    page.drawText("Type", { x: MARGIN + 320, y, size: 8.5, font: medium, color: muted });
    page.drawText("Amount", { x: MARGIN + 370, y, size: 8.5, font: medium, color: muted });
    page.drawText("Fee", { x: MARGIN + 432, y, size: 8.5, font: medium, color: muted });
    page.drawText("Status", { x: MARGIN + 472, y, size: 8.5, font: medium, color: muted });
    y -= 18;
  };

  drawTableHeader();

  for (const l of batch.lines) {
    ensureSpace(LINE_H + (l.failure ? 12 : 0) + 12);
    if (y === PAGE_H - MARGIN) {
      drawTableHeader();
    }
    const fee = lineFee(l);
    const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

    page.drawText(String(l.row), { x: MARGIN + 4, y, size: 8.5, font: regular, color: muted });
    page.drawText(clip(l.name, 26), { x: MARGIN + 26, y, size: 8.5, font: regular, color: ink });
    page.drawText(clip(`${l.bank} · ${l.account}`, 30), { x: MARGIN + 165, y, size: 8, font: regular, color: muted });
    page.drawText(railLabel(l.rail), { x: MARGIN + 320, y, size: 8, font: regular, color: ink });
    page.drawText(l.amount.toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }), {
      x: MARGIN + 370,
      y,
      size: 8.5,
      font: regular,
      color: ink,
    });
    page.drawText(fee > 0 ? fee.toFixed(2) : "-", { x: MARGIN + 432, y, size: 8, font: regular, color: muted });
    page.drawText(
      l.status === "waiting" ? "Pending" : l.status.charAt(0).toUpperCase() + l.status.slice(1),
      { x: MARGIN + 472, y, size: 8, font: regular, color: l.status === "failed" ? rgb(0.75, 0.15, 0.15) : ink },
    );
    y -= 14;

    if (l.failure) {
      page.drawText(clip(`Reason: ${l.failure}`, 90), { x: MARGIN + 26, y, size: 7.5, font: regular, color: rgb(0.75, 0.15, 0.15) });
      y -= 12;
    }

    page.drawLine({ start: { x: MARGIN, y: y + 4 }, end: { x: PAGE_W - MARGIN, y: y + 4 }, thickness: 0.4, color: rule });
  }

  const bytes = await pdf.save();
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${batch.id}-receipt.pdf`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
