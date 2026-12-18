/**
 * GCB's Internet Banking Corporate Application Form (GCB/IBCAF/2014/038), filled in from the answers (designer,
 * 2026-12-18: "identical to the original, generated uniquely for each user").
 *
 * The bank's own PDF is the template and is never redrawn: `public/forms/gcb-internet-banking-corporate-form.pdf` is loaded as it is
 * and each customer's details are written into its boxes, so the cover, the logo, the fonts, the bands and the terms
 * are the bank's, to the point. Only the filled-in text is ours. The boxes are measured from that PDF (in points, from
 * the top left, as a PDF viewer reports them); if the bank issues a new form, re-measure these and nothing else moves.
 *
 * What the form holds: 8 accounts, 6 viewers, 4 initiators and 4 authorisers. The rest are in the letter of request,
 * which the form itself asks to be attached; a small note beside each table says so. Where the bank's form has no place
 * for something we collect (whether a user can authorize their own transaction, Statutory Payments), it is written under
 * the person's name in small type rather than dropped. The signatories sign on a template sheet of 20 blank rows,
 * inserted after the form's own page, because the form has room for six.
 *
 * Account codes under a transaction are letters A, B, C, the same as the letter's: our reading of "Assign Account Codes
 * (Per 7 above)"; the bank has not confirmed it.
 */

import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import {
  BANK_FORM_NUMBER,
  accountCodesFor,
  approvesPayments,
  authorizesOwn,
  preparesPayments,
  roleActs,
  type CorporateUserDraft,
  type EnrolledAccountSummary,
} from "@/lib/corporate-enrolment";
import { displayDateOfBirth } from "@/lib/date-of-birth";
import { SIGNATORY_SLOTS } from "./docx-kit";
import type { RequestLetterData } from "./request-letter";

/** Where the bank's blank form is served from. */
export const FORM_TEMPLATE_URL = "/forms/gcb-internet-banking-corporate-form.pdf";

const PAGE_H = 841.89;
const PAGE_W = 595.276;
const INK = rgb(0.1, 0.1, 0.14);
const RULE = rgb(0.14, 0.12, 0.13);
const WHITE = rgb(1, 1, 1);
const BAND = rgb(1, 0.93, 0.67);

/** A box on the page: left, top, right, bottom, in points from the top left. */
type Box = readonly [x0: number, y0: number, x1: number, y1: number];

/* ── Positions measured from the bank's PDF ────────────────────────────────────────────────────────────────────── */

const COVER = {
  company: [136.7, 301.7, 543.0, 321.7] as Box,
  dateX0: 136.7,
  datePitch: 20.06,
  dateTop: 327.3,
  dateBottom: 347.4,
};

const DETAILS = {
  fullName: [103.4, 131.7, 556.0, 151.4] as Box,
  postal1: [103.4, 177.8, 556.0, 197.5] as Box,
  postal2: [103.4, 200.9, 556.0, 220.5] as Box,
  location1: [103.4, 223.9, 556.0, 243.6] as Box,
  location2: [103.4, 246.4, 286.4, 266.1] as Box,
  landmark: [373.0, 246.4, 556.0, 266.1] as Box,
  town: [103.4, 269.8, 286.4, 289.5] as Box,
  suburb: [373.0, 269.8, 556.0, 289.5] as Box,
  sole: [103.4, 295.5, 119.1, 311.2] as Box,
  company: [303.5, 295.5, 319.2, 311.2] as Box,
  telephone: [103.4, 316.5, 286.4, 336.2] as Box,
  mobile: [373.0, 316.5, 556.0, 336.2] as Box,
  email: [103.4, 362.6, 556.0, 382.3] as Box,
};

const ACCOUNTS = {
  rows: 8,
  top: 448.2,
  rowH: 22.04,
  nameX: [62.0, 301.5] as const,
  numberX0: 301.5,
  numberPitch: 20.06,
  numberCells: 13,
  noteRight: 562.2,
  noteBaseline: 633,
};

const VIEWERS = {
  rows: 6,
  top: 678.6,
  rowH: 22.04,
  cols: [33.2, 236.5, 377.9, 465.1, 562.2] as const,
  bandRight: 562.4,
  bandBaseline: 651.5,
};

/** The page of initiators and authorisers: the same columns in both tables, so one set of x positions. */
const USERS = {
  rows: 4,
  rowH: 22.0,
  initiatorsTop: 222.1,
  authorisersTop: 386.9,
  name: [48.5, 207.8] as const,
  /** FT, TD, TI, BU: the code columns. */
  codes: [
    [207.8, 226.8],
    [226.8, 246.2],
    [246.2, 264.7],
    [264.7, 282.7],
  ] as const,
  limit: [282.7, 335.7] as const,
  email: [335.7, 442.2] as const,
  dob: [442.2, 498.3] as const,
  mobile: [498.3, 562.1] as const,
  initiatorsNoteBaseline: 318,
  authorisersNoteBaseline: 481.5,
  noteRight: 562.1,
};

/** The columns that carry the four transaction codes, in the form's order. */
const CODE_SERVICES = ["transfers", "deposits", "trade", "bulk"] as const;

/* ── Drawing helpers ───────────────────────────────────────────────────────────────────────────────────────────── */

/** The characters the standard fonts can write; anything else (ɛ, ɔ, ŋ) is flattened to its base letter or "?". */
function safe(font: PDFFont, text: string): string {
  let out = "";
  for (const ch of text.normalize("NFC")) {
    try {
      font.encodeText(ch);
      out += ch;
    } catch {
      const base = ch.normalize("NFD").replace(/[̀-ͯ]/g, "");
      try {
        font.encodeText(base);
        out += base;
      } catch {
        out += "?";
      }
    }
  }
  return out;
}

interface Ink {
  page: PDFPage;
  font: PDFFont;
  bold: PDFFont;
  italic: PDFFont;
}

/** Writes text with its baseline `baseline` points from the top, shrinking until it fits `maxWidth`. */
function write(
  ink: Ink,
  text: string,
  x: number,
  baseline: number,
  opts: { size?: number; min?: number; maxWidth?: number; align?: "left" | "center" | "right"; font?: PDFFont } = {},
): void {
  const font = opts.font ?? ink.font;
  const clean = safe(font, text.trim());
  if (!clean) return;
  let size = opts.size ?? 9;
  const min = opts.min ?? 5;
  const maxWidth = opts.maxWidth ?? Infinity;
  while (size > min && font.widthOfTextAtSize(clean, size) > maxWidth) size -= 0.25;
  const width = font.widthOfTextAtSize(clean, size);
  const left = opts.align === "center" ? x - width / 2 : opts.align === "right" ? x - width : x;
  ink.page.drawText(clean, { x: left, y: PAGE_H - baseline, size, font, color: INK });
}

/** Writes text in a box, left-aligned with a little padding and centred vertically. */
function inBox(ink: Ink, text: string, box: Box, opts: { size?: number; min?: number; pad?: number; align?: "left" | "center" } = {}): void {
  const [x0, y0, x1, y1] = box;
  const pad = opts.pad ?? 6;
  const size = opts.size ?? 9;
  const baseline = (y0 + y1) / 2 + size * 0.34;
  if (opts.align === "center") {
    write(ink, text, (x0 + x1) / 2, baseline, { size, min: opts.min, maxWidth: x1 - x0 - pad * 2, align: "center" });
  } else {
    write(ink, text, x0 + pad, baseline, { size, min: opts.min, maxWidth: x1 - x0 - pad * 2 });
  }
}

/** Splits text over two lines at a space, so a long address uses both of the form's boxes. */
function twoLines(font: PDFFont, text: string, size: number, width: number): [string, string] {
  const clean = safe(font, text.trim());
  if (font.widthOfTextAtSize(clean, size) <= width) return [clean, ""];
  const words = clean.split(/\s+/);
  let first = "";
  for (let i = 0; i < words.length; i++) {
    const next = first ? `${first} ${words[i]}` : words[i];
    if (font.widthOfTextAtSize(next, size) > width) return [first, words.slice(i).join(" ")];
    first = next;
  }
  return [first, ""];
}

/** A cross in a box: the form's tick for "Sole Proprietor" or "Company". */
function cross(ink: Ink, box: Box): void {
  const [x0, y0, x1, y1] = box;
  const inset = 3.2;
  for (const [ax, ay, bx, by] of [
    [x0 + inset, y0 + inset, x1 - inset, y1 - inset],
    [x0 + inset, y1 - inset, x1 - inset, y0 + inset],
  ]) {
    ink.page.drawLine({ start: { x: ax, y: PAGE_H - ay }, end: { x: bx, y: PAGE_H - by }, thickness: 1.4, color: INK });
  }
}

function whiteOut(page: PDFPage, box: Box): void {
  const [x0, y0, x1, y1] = box;
  page.drawRectangle({ x: x0, y: PAGE_H - y1, width: x1 - x0, height: y1 - y0, color: WHITE });
}

function rect(page: PDFPage, box: Box, opts: { fill?: ReturnType<typeof rgb>; border?: boolean }): void {
  const [x0, y0, x1, y1] = box;
  page.drawRectangle({
    x: x0,
    y: PAGE_H - y1,
    width: x1 - x0,
    height: y1 - y0,
    color: opts.fill,
    borderColor: opts.border ? RULE : undefined,
    borderWidth: opts.border ? 0.6 : 0,
  });
}

function line(page: PDFPage, x0: number, y0: number, x1: number, y1: number): void {
  page.drawLine({ start: { x: x0, y: PAGE_H - y0 }, end: { x: x1, y: PAGE_H - y1 }, thickness: 0.6, color: RULE });
}

/** Digits into a row of comb cells, one to a cell. */
function comb(ink: Ink, digits: string, x0: number, pitch: number, baseline: number, size: number): void {
  [...digits].forEach((d, i) => write(ink, d, x0 + pitch * (i + 0.5), baseline, { size, align: "center" }));
}

/* ── The form's content ────────────────────────────────────────────────────────────────────────────────────────── */

function coverPage(ink: Ink, data: RequestLetterData, today: Date): void {
  inBox(ink, data.business.name, COVER.company, { size: 11, pad: 7, min: 7 });

  // The placeholder letters (D D M M Y Y Y Y) are the bank's printing: cover each, leaving the tick marks between them.
  for (let i = 0; i < 8; i++) {
    const left = COVER.dateX0 + COVER.datePitch * i + 1;
    whiteOut(ink.page, [left, COVER.dateTop + 0.6, left + COVER.datePitch - 2, COVER.dateBottom - 0.4]);
  }
  const dd = String(today.getDate()).padStart(2, "0");
  const mm = String(today.getMonth() + 1).padStart(2, "0");
  comb(ink, `${dd}${mm}${today.getFullYear()}`, COVER.dateX0, COVER.datePitch, COVER.dateBottom - 5, 11);
}

function businessDetails(ink: Ink, data: RequestLetterData): void {
  const { business } = data;
  const size = 9;
  inBox(ink, business.name, DETAILS.fullName, { size });

  const postal = [business.postBox.trim() ? `P.O. Box ${business.postBox.trim()}` : "", business.postalAddress.trim()]
    .filter(Boolean)
    .join(", ");
  const postalWidth = DETAILS.postal1[2] - DETAILS.postal1[0] - 12;
  const [p1, p2] = twoLines(ink.font, postal, size, postalWidth);
  inBox(ink, p1, DETAILS.postal1, { size });
  inBox(ink, p2, DETAILS.postal2, { size });

  const location = [business.buildingNumber.trim(), business.street.trim()].filter(Boolean).join(" ");
  const [l1, l2] = twoLines(ink.font, location, size, DETAILS.location1[2] - DETAILS.location1[0] - 12);
  inBox(ink, l1, DETAILS.location1, { size });
  inBox(ink, l2, DETAILS.location2, { size });
  inBox(ink, business.landmark, DETAILS.landmark, { size });
  inBox(ink, business.town, DETAILS.town, { size });
  // Suburb isn't asked for, so its box stays empty.

  cross(ink, business.kind === "sole" ? DETAILS.sole : DETAILS.company);
  inBox(ink, business.phone, DETAILS.telephone, { size });
  inBox(ink, business.secondaryPhone, DETAILS.mobile, { size });
  inBox(ink, business.email, DETAILS.email, { size });
}

function accountsTable(ink: Ink, accounts: readonly EnrolledAccountSummary[]): void {
  accounts.slice(0, ACCOUNTS.rows).forEach((a, i) => {
    const top = ACCOUNTS.top + ACCOUNTS.rowH * i;
    inBox(ink, a.name, [ACCOUNTS.nameX[0], top, ACCOUNTS.nameX[1], top + ACCOUNTS.rowH], { size: 9 });
    const digits = a.number.replace(/\s/g, "");
    if (/^\d{1,13}$/.test(digits)) {
      comb(ink, digits, ACCOUNTS.numberX0, ACCOUNTS.numberPitch, top + 19.6, 10);
    } else {
      // Not a plain 13-digit number: written across, so nothing is cut off.
      write(ink, a.number, ACCOUNTS.numberX0 + 8, top + 15, { size: 9, maxWidth: ACCOUNTS.numberPitch * ACCOUNTS.numberCells - 12 });
    }
  });
  const extra = accounts.length - ACCOUNTS.rows;
  if (extra > 0) {
    write(ink, `+${extra} more: see the letter of request`, ACCOUNTS.noteRight, ACCOUNTS.noteBaseline, {
      size: 7,
      align: "right",
      font: ink.italic,
    });
  }
}

function viewersTable(ink: Ink, viewers: readonly CorporateUserDraft[]): void {
  const c = VIEWERS.cols;
  viewers.slice(0, VIEWERS.rows).forEach((u, i) => {
    const top = VIEWERS.top + VIEWERS.rowH * i;
    const row = (k: number, text: string) => inBox(ink, text, [c[k], top, c[k + 1], top + VIEWERS.rowH], { size: 8, pad: 5, min: 5.5 });
    row(0, u.name);
    row(1, u.email);
    row(2, displayDateOfBirth(u.dateOfBirth ?? ""));
    row(3, u.mobile ?? "");
  });
  const extra = viewers.length - VIEWERS.rows;
  if (extra > 0) {
    write(ink, `+${extra} more: see letter`, VIEWERS.bandRight, VIEWERS.bandBaseline, { size: 6.5, align: "right", font: ink.italic });
  }
}

/** The limit as the form's narrow column carries it: "GHS 10,000", with pesewas only when there are some. */
function limitText(amount: number): string {
  const whole = Number.isInteger(amount);
  return `GHS ${new Intl.NumberFormat("en-GH", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 }).format(amount)}`;
}

/** Initiators' and authorisers' rows. `top` is where the first row starts. */
function usersTable(
  ink: Ink,
  people: readonly CorporateUserDraft[],
  accounts: readonly EnrolledAccountSummary[],
  top: number,
  noteBaseline: number,
): void {
  people.slice(0, USERS.rows).forEach((u, i) => {
    const rowTop = top + USERS.rowH * i;
    const rowBottom = rowTop + USERS.rowH;
    const cell = (x: readonly [number, number], text: string, size = 7.5, min = 5) =>
      inBox(ink, text, [x[0], rowTop, x[1], rowBottom], { size, pad: 4, min });

    // What the bank's form has no place for goes under the name, in small type.
    const extras = [
      authorizesOwn(u) ? "Approves own transactions" : "",
      u.services.includes("statutory") ? "Statutory Payments" : "",
    ].filter(Boolean);
    if (extras.length > 0) {
      write(ink, u.name, USERS.name[0] + 5, rowTop + 10, { size: 8.5, min: 6, maxWidth: USERS.name[1] - USERS.name[0] - 10 });
      write(ink, extras.join(" · "), USERS.name[0] + 5, rowTop + 18.4, {
        size: 5.8,
        min: 4.5,
        maxWidth: USERS.name[1] - USERS.name[0] - 10,
        font: ink.italic,
      });
    } else {
      cell(USERS.name, u.name, 8.5, 6);
    }

    // The account letters go under each transaction the person may perform.
    const codes = accountCodesFor(u, accounts).replace(/, /g, ",");
    CODE_SERVICES.forEach((id, k) => {
      if (u.services.includes(id)) cell(USERS.codes[k], codes, 7, 4);
    });

    if (roleActs(u.roles)) cell(USERS.limit, limitText(u.limit), 7, 4.5);
    cell(USERS.email, u.email, 7);
    cell(USERS.dob, displayDateOfBirth(u.dateOfBirth ?? ""), 7.5);
    cell(USERS.mobile, u.mobile ?? "", 7.5, 5.5);
  });
  const extra = people.length - USERS.rows;
  if (extra > 0) {
    write(ink, `+${extra} more: see the letter of request`, USERS.noteRight, noteBaseline, { size: 6.5, align: "right", font: ink.italic });
  }
}

/* ── The signatory sheet ───────────────────────────────────────────────────────────────────────────────────────── */

/**
 * Twenty blank rows for the signatories to fill in (designer, 2026-12-18), in the form's own columns and colours. It
 * follows the form's page, which has room for six, and the terms come after it.
 */
function signatorySheet(pdf: PDFDocument, fonts: Omit<Ink, "page">, data: RequestLetterData): void {
  const page = pdf.insertPage(3, [PAGE_W, PAGE_H]);
  const ink: Ink = { page, ...fonts };
  const left = 33.2;
  const right = 562.1;
  const cols = [left, 268.6, 467.3, right] as const;

  write(ink, "Signatories to the Account(s)", left, 70, { size: 13, font: ink.bold });
  write(ink, `${data.business.name} · ${BANK_FORM_NUMBER} · ${data.reference}`, left, 86, { size: 8.5, font: ink.italic });
  write(
    ink,
    "Each person who signs for the business writes their name, signs and dates below. This sheet continues the form's own signature block.",
    left,
    102,
    { size: 8.5, maxWidth: right - left },
  );

  const headTop = 118;
  const headH = 20;
  rect(page, [left - 0.2, headTop, right + 0.1, headTop + headH], { fill: BAND });
  const heads = ["Names of Signatories to Account(s)", "Signature", "Date"];
  heads.forEach((h, i) => {
    const x0 = cols[i];
    const x1 = cols[i + 1];
    write(ink, h, i === 0 ? x0 + 12 : (x0 + x1) / 2, headTop + 13.8, { size: 10.5, font: ink.bold, align: i === 0 ? "left" : "center" });
  });

  const rowH = 30.4;
  const tableTop = headTop + headH + 3;
  const tableBottom = tableTop + rowH * SIGNATORY_SLOTS;
  rect(page, [left, tableTop, right, tableBottom], { border: true });
  for (let r = 1; r < SIGNATORY_SLOTS; r++) line(page, left, tableTop + rowH * r, right, tableTop + rowH * r);
  for (const x of [cols[1], cols[2]]) line(page, x, tableTop, x, tableBottom);

  write(ink, "I/We have carefully read and accepted the GCB Internet Banking customer Terms & Conditions.", left, tableBottom + 16, {
    size: 8.5,
    font: ink.bold,
  });
  write(ink, "www.gcbbank.com.gh", right, tableBottom + 32, { size: 8.5, font: ink.italic, align: "right" });
}

/* ── Build ─────────────────────────────────────────────────────────────────────────────────────────────────────── */

/**
 * The bank's form, with this request's details written in. `template` is the blank form's bytes; the browser fetches it,
 * and tests may pass it directly.
 */
export async function buildRequestFormPdf(data: RequestLetterData, template?: ArrayBuffer | Uint8Array): Promise<Blob> {
  let bytes: ArrayBuffer | Uint8Array;
  if (template) bytes = template;
  else {
    const res = await fetch(FORM_TEMPLATE_URL);
    if (!res.ok) throw new Error(`The bank's form could not be loaded (${res.status}).`);
    bytes = await res.arrayBuffer();
  }
  const pdf = await PDFDocument.load(bytes);
  const fonts = {
    font: await pdf.embedFont(StandardFonts.Helvetica),
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
    italic: await pdf.embedFont(StandardFonts.HelveticaOblique),
  };
  const [cover, details, users] = pdf.getPages();

  const initiators = data.users.filter((u) => preparesPayments(u.roles));
  const authorisers = data.users.filter((u) => approvesPayments(u.roles));
  // Viewers are the people who hold only that role; initiators and authorisers see everything by default.
  const viewers = data.users.filter((u) => !roleActs(u.roles));

  coverPage({ page: cover, ...fonts }, data, new Date());
  const onDetails: Ink = { page: details, ...fonts };
  businessDetails(onDetails, data);
  accountsTable(onDetails, data.accounts);
  viewersTable(onDetails, viewers);
  const onUsers: Ink = { page: users, ...fonts };
  usersTable(onUsers, initiators, data.accounts, USERS.initiatorsTop, USERS.initiatorsNoteBaseline);
  usersTable(onUsers, authorisers, data.accounts, USERS.authorisersTop, USERS.authorisersNoteBaseline);
  signatorySheet(pdf, fonts, data);

  pdf.setTitle(`GCB Internet Banking Corporate Application Form · ${data.business.name}`);
  pdf.setSubject(`${BANK_FORM_NUMBER} · ${data.reference}`);
  return new Blob([(await pdf.save()) as BlobPart], { type: "application/pdf" });
}
