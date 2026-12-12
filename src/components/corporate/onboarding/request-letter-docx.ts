/**
 * The letter of request as a Word document (.docx), for the customer to print on their letterhead, sign and upload.
 * It says the same as the HTML preview in request-letter.ts, laid out as a proper document: A4, a title with an amber
 * rule, tables for accounts, codes and users, and a footer with page numbers. Word and Google Docs both open it, and it
 * prints the same in either theme because it has its own colours.
 */

import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  WidthType,
  type ParagraphChild,
} from "docx";
import {
  BANK_FORM_NUMBER,
  CORPORATE_ROLE_LINE,
  CORPORATE_ROLES,
  CORPORATE_SERVICES,
  DEFAULT_SERVICES_LABEL,
  businessAddressLine,
  lastFour,
  roleActs,
  roleLabel,
  type CorporateUserDraft,
} from "@/lib/corporate-enrolment";
import { displayDateOfBirth } from "@/lib/date-of-birth";
import { formatMoney } from "@/lib/mock-data";
import type { RequestLetterData } from "./request-letter";

const FONT = "Arial";
const INK = "111111";
const MUTED = "5F5F5F";
const RULE = "BDBDBD";
const HEAD_FILL = "F3F3F3";
const AMBER = "FFC423";

/** A4 in twips, with 20mm side margins. Usable width is what the tables share. */
const PAGE = { width: 11906, height: 16838, margin: 1134 };
const USABLE = PAGE.width - PAGE.margin * 2;

const border = { style: BorderStyle.SINGLE, size: 4, color: RULE };
const cellBorders = { top: border, bottom: border, left: border, right: border };

function run(text: string, opts: { bold?: boolean; size?: number; color?: string; italics?: boolean } = {}): TextRun {
  return new TextRun({
    text,
    font: FONT,
    size: opts.size ?? 20,
    bold: opts.bold,
    italics: opts.italics,
    color: opts.color ?? INK,
  });
}

function para(
  children: ParagraphChild[] | string,
  opts: {
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
    before?: number;
    after?: number;
    line?: number;
  } = {},
): Paragraph {
  return new Paragraph({
    children: typeof children === "string" ? [run(children)] : children,
    alignment: opts.align,
    spacing: { before: opts.before ?? 0, after: opts.after ?? 120, line: opts.line ?? 300 },
  });
}

function heading(text: string, opts: { before?: number } = {}): Paragraph {
  return new Paragraph({
    children: [run(text, { bold: true, size: 22 })],
    spacing: { before: opts.before ?? 280, after: 120 },
    keepNext: true,
  });
}

function muted(text: string, after = 120): Paragraph {
  return new Paragraph({ children: [run(text, { size: 17, color: MUTED })], spacing: { before: 60, after } });
}

function cell(
  text: string,
  width: number,
  opts: { bold?: boolean; align?: (typeof AlignmentType)[keyof typeof AlignmentType]; head?: boolean; size?: number } = {},
): TableCell {
  return new TableCell({
    width: { size: width, type: WidthType.DXA },
    borders: cellBorders,
    shading: opts.head ? { type: ShadingType.CLEAR, color: "auto", fill: HEAD_FILL } : undefined,
    margins: { top: 60, bottom: 60, left: 80, right: 80 },
    children: [
      new Paragraph({
        alignment: opts.align,
        spacing: { before: 0, after: 0 },
        children: [run(text, { bold: opts.bold || opts.head, size: opts.size ?? (opts.head ? 16 : 17) })],
      }),
    ],
  });
}

/** A table whose columns are fixed in twips, so Word lays it out the same way every time. */
function grid(headers: { label: string; width: number; align?: (typeof AlignmentType)[keyof typeof AlignmentType] }[], rows: string[][], aligns: (typeof AlignmentType)[keyof typeof AlignmentType][] = []): Table {
  const widths = headers.map((h) => h.width);
  return new Table({
    width: { size: widths.reduce((a, b) => a + b, 0), type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: widths,
    rows: [
      new TableRow({
        tableHeader: true,
        children: headers.map((h) => cell(h.label, h.width, { head: true, align: h.align })),
      }),
      ...rows.map(
        (r) =>
          new TableRow({
            cantSplit: true,
            children: r.map((text, i) => cell(text, widths[i], { align: aligns[i] })),
          }),
      ),
    ],
  });
}

function signatureBlock(): Table {
  const half = Math.floor(USABLE / 2);
  const sign = (): TableCell =>
    new TableCell({
      width: { size: half, type: WidthType.DXA },
      borders: { top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" }, bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" }, left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" }, right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" } },
      margins: { top: 0, bottom: 0, left: 0, right: 360 },
      children: [
        new Paragraph({ spacing: { before: 560, after: 60 }, border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: INK, space: 2 } }, children: [] }),
        para([run("Name:", { size: 18 })], { after: 80 }),
        para([run("Position:", { size: 18 })], { after: 80 }),
        para([run("Date:", { size: 18 })], { after: 80 }),
      ],
    });
  const none = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
  return new Table({
    width: { size: USABLE, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    columnWidths: [half, USABLE - half],
    borders: { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none },
    rows: [new TableRow({ cantSplit: true, children: [sign(), sign()] })],
  });
}

/** One table per group of roles, as the HTML letter and the bank's form do. */
function roleSections(users: CorporateUserDraft[], data: RequestLetterData): (Paragraph | Table)[] {
  const { accounts } = data;
  const groupRolesOf = (u: CorporateUserDraft) => CORPORATE_ROLES.filter((r) => u.roles.includes(r));
  const keys = [...new Set(users.map((u) => roleLabel(groupRolesOf(u))))];
  const out: (Paragraph | Table)[] = [];

  for (const key of keys) {
    const people = users.filter((u) => roleLabel(groupRolesOf(u)) === key);
    const groupRoles = groupRolesOf(people[0]);
    if (people.length === 0 || groupRoles.length === 0) continue;
    const acts = roleActs(groupRoles);
    const title = groupRoles.length === 1 ? `${groupRoles[0]}s` : groupRoles.join(" and ");
    const line =
      groupRoles.length === 1 ? CORPORATE_ROLE_LINE[groupRoles[0]] : "Prepares payments and gives the final approval that sends them.";

    out.push(
      new Paragraph({
        spacing: { before: 240, after: 100 },
        keepNext: true,
        children: [run(title, { bold: true, size: 20 }), run(`  ${line}`, { size: 17, color: MUTED })],
      }),
    );

    if (acts) {
      // Fixed widths in twips, totalling the usable width.
      const codeW = 430;
      const cols = [
        { label: "#", width: 360 },
        { label: "Name", width: 1600 },
        ...CORPORATE_SERVICES.map((s) => ({ label: s.code, width: codeW, align: AlignmentType.CENTER })),
        { label: "Limit per payment", width: 1200, align: AlignmentType.RIGHT },
        { label: "Accounts", width: 1100 },
        { label: "Email", width: 1800 },
        { label: "Mobile", width: 1150 },
        { label: "Date of birth", width: 1000 },
        { label: "ID type", width: 1000 },
        { label: "ID number", width: 1500 },
      ];
      // The email column takes the width the signature column used to have.
      const used = cols.reduce((a, c) => a + c.width, 0);
      const headers = cols.map((c) => (c.label === "Email" ? { ...c, width: c.width + (USABLE - used) } : c));
      const rows = people.map((u, i) => {
        const theirs = accounts.filter((a) => u.accountIds.includes(a.id));
        return [
          String(i + 1),
          u.name,
          ...CORPORATE_SERVICES.map((s) => (u.services.includes(s.id) ? "✓" : "")),
          formatMoney(u.limit, "GHS", true),
          theirs.length === accounts.length ? "All" : theirs.map((a) => lastFour(a.number)).join(", "),
          u.email,
          u.mobile ?? "",
          displayDateOfBirth(u.dateOfBirth ?? ""),
          u.identityType === "ghana-card" ? "Ghana Card" : "Passport",
          u.identityDocument ?? "",
        ];
      });
      const aligns = headers.map((h) => h.align ?? AlignmentType.LEFT);
      out.push(grid(headers, rows, aligns));
    } else {
      const headers = [
        { label: "#", width: 480 },
        { label: "Name", width: 2600 },
        { label: "Email", width: USABLE - 480 - 2600 - 1500 - 1200 - 900 - 1600 },
        { label: "Mobile", width: 1500 },
        { label: "Date of birth", width: 1200 },
        { label: "ID type", width: 900 },
        { label: "ID number", width: 1600 },
      ];
      const rows = people.map((u, i) => [
        String(i + 1),
        u.name,
        u.email,
        u.mobile ?? "",
        displayDateOfBirth(u.dateOfBirth ?? ""),
        u.identityType === "ghana-card" ? "Ghana Card" : "Passport",
        u.identityDocument ?? "",
      ]);
      out.push(grid(headers, rows));
    }
  }
  return out;
}

export async function buildRequestLetterDocx(data: RequestLetterData): Promise<Blob> {
  const { reference, business, applicant, accounts, users } = data;
  const today = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date());
  const sole = business.kind === "sole";
  const where = businessAddressLine(business);

  const children: (Paragraph | Table)[] = [
    // Space left at the top for the letterhead.
    new Paragraph({ spacing: { before: 0, after: 480 }, children: [] }),
    new Table({
      width: { size: USABLE, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: [Math.floor(USABLE / 2), USABLE - Math.floor(USABLE / 2)],
      borders: {
        top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
        bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
        left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
        right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
        insideHorizontal: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
        insideVertical: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
      },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: Math.floor(USABLE / 2), type: WidthType.DXA },
              borders: { top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" }, bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" }, left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" }, right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" } },
              children: [para([run("The Corporate Banking Team", { size: 18 })], { after: 0 }), para([run("GCB Bank PLC", { size: 18, bold: true })], { after: 0 })],
            }),
            new TableCell({
              width: { size: USABLE - Math.floor(USABLE / 2), type: WidthType.DXA },
              borders: { top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" }, bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" }, left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" }, right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" } },
              children: [
                para([run(today, { size: 18 })], { align: AlignmentType.RIGHT, after: 0 }),
                para([run(`Reference: ${reference}`, { size: 18 })], { align: AlignmentType.RIGHT, after: 0 }),
              ],
            }),
          ],
        }),
      ],
    }),
    para("Dear Sir or Madam,", { before: 360, after: 200 }),
    new Paragraph({
      spacing: { before: 0, after: 200 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 18, color: AMBER, space: 6 } },
      children: [run(`Request for GCB Internet Banking (Corporate): ${business.name}`, { bold: true, size: 30 })],
    }),
    para(
      [
        run(`${business.name}${sole ? ", a sole proprietorship" : ""}, of ${where}, hereby requests GCB Bank PLC to provide internet banking for the accounts and the authorised users listed below. Our official email address is ${business.email} and our official phone number is ${business.phone}.`),
      ],
      { after: 120, line: 320 },
    ),

    heading("Accounts"),
    grid(
      [
        { label: "#", width: 600 },
        { label: "Account name", width: 3200 },
        { label: "Account number", width: USABLE - 3800 },
      ],
      accounts.map((a, i) => [String(i + 1), a.name || "—", a.number]),
    ),

    heading("Transaction codes"),
    grid(
      [
        { label: "Code", width: 1600 },
        { label: "Transactions", width: USABLE - 1600 },
      ],
      [
        ["Default", `${DEFAULT_SERVICES_LABEL}, included for every user`],
        ...CORPORATE_SERVICES.map((s) => [s.code, s.label]),
      ],
    ),
    muted("A tick under a code means the user may perform those transactions."),

    heading("Authorised users"),
    ...roleSections(users, data),
    muted("Initiators and Authorisers may also view."),

    para(
      `We confirm that the authorised users above may act on internet banking in the roles, for the transactions ticked, up to the limits and on the accounts shown, within our mandate. We have read and accept the GCB Internet Banking (Corporate) Terms & Conditions (form ${BANK_FORM_NUMBER}). This letter is signed as our mandate requires.`,
      { before: 280, after: 200, line: 320 },
    ),
    para("Yours faithfully,", { after: 120 }),
    signatureBlock(),
    new Paragraph({
      spacing: { before: 360, after: 120 },
      children: [run("Company stamp", { size: 16, color: MUTED, italics: true })],
    }),
    muted(
      `Prepared online by ${applicant.name}${applicant.designation ? `, ${applicant.designation}` : ""}. Please upload the signed letter, quoting reference ${reference}, using the link sent to ${applicant.email}.`,
      0,
    ),
  ];

  const doc = new Document({
    creator: "GCB Bank PLC",
    title: `Letter of request · ${reference}`,
    description: "GCB Internet Banking (Corporate) letter of request",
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
                  run(`${reference}  ·  Page `, { size: 15, color: MUTED }),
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
