/**
 * The letter that goes with a change request (designer, 2026-12-18): the business asks the bank for one change, lists
 * what it is, and the people its account mandate needs sign it on the template page at the end. A Word document, printed
 * and signed outside the app, as the enrolment letter is, and built from the same pieces (`docx-kit.ts`).
 */

import { AlignmentType, Document, Footer, Packer, PageNumber, Paragraph, TextRun } from "docx";
import {
  FONT,
  INK,
  MUTED,
  PAGE,
  USABLE,
  grid,
  heading,
  muted,
  para,
  run,
  scaleWidths,
  signatoryPage,
} from "@/components/corporate/onboarding/docx-kit";

export interface ChangeLetterData {
  business: string;
  reference?: string;
  title: string;
  details: { label: string; value: string }[];
  /** The long date, as the letter is dated. */
  date: string;
}

const REFERENCE_PLACEHOLDER = "Reference given on submission";

async function buildChangeLetter(data: ChangeLetterData): Promise<Blob> {
  const reference = data.reference ?? REFERENCE_PLACEHOLDER;
  const cols = scaleWidths([{ label: "Detail", width: 3000 }, { label: "Request", width: 6000 }], USABLE);

  const children = [
    para([run("GCB Bank PLC", { bold: true, size: 26 })], { after: 40 }),
    muted("Internet Banking (Corporate)", 240),
    para([run("Date: ", { color: MUTED }), run(data.date)], { after: 40 }),
    para([run("Reference: ", { color: MUTED }), run(reference)], { after: 240 }),
    para([run("The Manager, Channels and Digital Banking", { bold: true })], { after: 40 }),
    para("GCB Bank PLC, Accra", { after: 240 }),
    para([run(`Request: ${data.title}`, { bold: true, size: 24 })], { after: 200 }),
    para(
      `We, ${data.business}, ask GCB Bank PLC to make the change below to our Internet Banking (Corporate) service.`,
      { after: 160 },
    ),
    heading("What We Are Asking For", { before: 120 }),
    grid(
      cols,
      data.details.map((d) => [d.label, d.value]),
      [AlignmentType.LEFT, AlignmentType.LEFT],
    ),
    para(
      "This request is made with the authority of the people who sign the page that follows, as our account mandate requires. Please confirm to us once it has been done.",
      { before: 240, after: 160 },
    ),
    para("Yours faithfully,", { before: 120, after: 40 }),
    para([run(data.business, { bold: true })], { after: 0 }),
    new Paragraph({ pageBreakBefore: true, children: [] }),
    ...signatoryPage({
      title: "Signatures",
      business: data.business,
      reference,
      intro: `Signed for ${data.business} by the people our account mandate requires. Write your name and position, sign and date on as many lines as the mandate needs.`,
    }),
  ];

  const doc = new Document({
    creator: "GCB Bank PLC",
    title: `${data.title} · ${reference}`,
    description: "GCB Internet Banking (Corporate) change request",
    styles: { default: { document: { run: { font: FONT, size: 20, color: INK } } } },
    sections: [
      {
        properties: {
          page: {
            size: { width: PAGE.width, height: PAGE.height },
            margin: { top: 1134, bottom: 1134, left: PAGE.margin, right: PAGE.margin, footer: 567 },
          },
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  run(`${data.title}  ·  Page `, { size: 15, color: MUTED }),
                  new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 15, color: MUTED }),
                  run(" of ", { size: 15, color: MUTED }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONT, size: 15, color: MUTED }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  return Packer.toBlob(doc);
}

/** Downloads the letter, filled in for this request, ready to print and sign. */
export async function downloadChangeLetter(data: ChangeLetterData): Promise<void> {
  const blob = await buildChangeLetter(data);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `GCB-change-request-${data.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.docx`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
