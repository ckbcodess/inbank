/**
 * The letter of request as a Word document (.docx), for the customer to print, sign and upload alongside the bank's
 * application form. It says the same as the HTML preview in request-letter.ts, laid out as a proper document: A4, the
 * GCB mark and the request's heading with the company name, tables for accounts, codes and users, a signatory page and a
 * footer with page numbers. Word and Google Docs both open it, and it prints the same in either theme because it has its
 * own colours.
 *
 * The letter lists every user and what they may do, which the form can't hold (bank call, 2026-12-18); it is also the
 * "written letter specifying users" the form asks to be attached. Whoever holds both roles is listed once here, in the
 * group that says whether they can initiate and authorize the same transaction.
 */

import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Packer,
  PageNumber,
  Paragraph,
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
  DEFAULT_SERVICES_LABEL,
  OFFERED_SERVICES,
  SAME_TRANSACTION_LABEL,
  accountCode,
  accountCodesFor,
  authorizesOwn,
  businessAddressLine,
  holdsBothSides,
  roleActs,
  roleLabel,
  type CorporateUserDraft,
} from "@/lib/corporate-enrolment";
import { displayDateOfBirth } from "@/lib/date-of-birth";
import { formatMoney } from "@/lib/mock-data";
import {
  AMBER,
  FONT,
  INK,
  MUTED,
  PAGE,
  USABLE,
  grid,
  heading,
  loadLogoPng,
  logoRun,
  muted,
  noBorders,
  noTableBorders,
  para,
  run,
  scaleWidths,
  signatoryPage,
} from "./docx-kit";
import type { RequestLetterData } from "./request-letter";

/** Who a group's heading line is about: the people who hold both sides say whether they can authorize their own. */
export function accessGroupLine(roles: readonly CorporateUserDraft["roles"][number][], selfAuthorises: boolean): string {
  if (roles.length === 1) return CORPORATE_ROLE_LINE[roles[0]];
  return selfAuthorises
    ? `Prepares payments and approves them, including their own: ${SAME_TRANSACTION_LABEL.toLowerCase()}.`
    : "Prepares payments and approves other people’s, never their own: someone else must authorize what they initiate.";
}

/** The groups the users fall into, in the order they first appear: one table each. */
export function accessGroups(users: CorporateUserDraft[]): {
  key: string;
  roles: CorporateUserDraft["roles"];
  selfAuthorises: boolean;
  people: CorporateUserDraft[];
}[] {
  const rolesOf = (u: CorporateUserDraft) => CORPORATE_ROLES.filter((r) => u.roles.includes(r));
  const keyOf = (u: CorporateUserDraft) => `${roleLabel(rolesOf(u))}|${authorizesOwn(u)}`;
  return [...new Set(users.map(keyOf))].map((key) => {
    const people = users.filter((u) => keyOf(u) === key);
    return { key, roles: rolesOf(people[0]), selfAuthorises: authorizesOwn(people[0]), people };
  });
}

/** One table per group of roles, as the HTML letter and the bank's form do. */
function roleSections(users: CorporateUserDraft[], data: RequestLetterData): (Paragraph | Table)[] {
  const { accounts } = data;
  const out: (Paragraph | Table)[] = [];

  for (const group of accessGroups(users)) {
    if (group.people.length === 0 || group.roles.length === 0) continue;
    const acts = roleActs(group.roles);
    const title = group.roles.length === 1 ? `${group.roles[0]}s` : group.roles.join(" and ");
    const line = accessGroupLine(group.roles, group.selfAuthorises);

    out.push(
      new Paragraph({
        spacing: { before: 240, after: 100 },
        keepNext: true,
        children: [run(title, { bold: true, size: 20 }), run(`  ${line}`, { size: 17, color: MUTED })],
      }),
    );

    // One layout for every table, as in the HTML letter; viewers have no limit column. Widths are relative and scaled
    // to the page, so adding a code column can never push the table past the margin. Only services on offer are
    // columns: Trade and Term Deposits are coming soon and can't be ticked.
    const cols = scaleWidths(
      [
        { label: "#", width: 360 },
        { label: "Name", width: 1600 },
        ...OFFERED_SERVICES.map((s) => ({ label: s.code, width: 430, align: AlignmentType.CENTER })),
        ...(acts ? [{ label: "Limit per payment", width: 1200, align: AlignmentType.RIGHT }] : []),
        { label: "Accounts", width: 900 },
        { label: "Email", width: 1900 },
        { label: "Mobile", width: 1150 },
        { label: "Date of birth", width: 1000 },
        { label: "ID type", width: 900 },
        { label: "ID number", width: 1400 },
      ],
      USABLE,
    );
    const rows = group.people.map((u, i) => [
      String(i + 1),
      u.name,
      ...OFFERED_SERVICES.map((s) => (u.services.includes(s.id) ? "✓" : "")),
      ...(acts ? [formatMoney(u.limit, "GHS", true)] : []),
      accountCodesFor(u, accounts),
      u.email,
      u.mobile ?? "",
      displayDateOfBirth(u.dateOfBirth ?? ""),
      u.identityType === "ghana-card" ? "Ghana Card" : "Passport",
      u.identityDocument ?? "",
    ]);
    out.push(grid(cols, rows, cols.map((h) => (h as { align?: (typeof AlignmentType)[keyof typeof AlignmentType] }).align ?? AlignmentType.LEFT)));
  }
  return out;
}

export async function buildRequestLetterDocx(data: RequestLetterData): Promise<Blob> {
  const { reference, business, applicant, accounts, users } = data;
  const today = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date());
  const sole = business.kind === "sole";
  const where = businessAddressLine(business);
  const logo = logoRun(await loadLogoPng(), 52);
  const self = users.filter((u) => holdsBothSides(u.roles) && authorizesOwn(u));
  const half = Math.floor(USABLE / 2);

  const topChildren: ParagraphChild[] = logo ? [logo] : [];
  const children: (Paragraph | Table)[] = [
    // The bank's request header: the mark, the product and the company, as on the bank's own form.
    new Table({
      width: { size: USABLE, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: [USABLE - 1400, 1400],
      borders: noTableBorders,
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: USABLE - 1400, type: WidthType.DXA },
              borders: noBorders,
              children: [
                para([run("GCB Internet Banking (Corporate)", { bold: true, size: 24 })], { after: 20 }),
                para([run("Request letter", { size: 20, color: MUTED })], { after: 0 }),
              ],
            }),
            new TableCell({
              width: { size: 1400, type: WidthType.DXA },
              borders: noBorders,
              children: [new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { before: 0, after: 0 }, children: topChildren })],
            }),
          ],
        }),
      ],
    }),
    new Paragraph({
      spacing: { before: 120, after: 240 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 18, color: AMBER, space: 6 } },
      children: [run(business.name, { bold: true, size: 30 })],
    }),
    new Table({
      width: { size: USABLE, type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      columnWidths: [half, USABLE - half],
      borders: noTableBorders,
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: half, type: WidthType.DXA },
              borders: noBorders,
              children: [para([run("The Corporate Banking Team", { size: 18 })], { after: 0 }), para([run("GCB Bank PLC", { size: 18, bold: true })], { after: 0 })],
            }),
            new TableCell({
              width: { size: USABLE - half, type: WidthType.DXA },
              borders: noBorders,
              children: [
                para([run(today, { size: 18 })], { align: AlignmentType.RIGHT, after: 0 }),
                para([run(`Reference: ${reference}`, { size: 18 })], { align: AlignmentType.RIGHT, after: 0 }),
              ],
            }),
          ],
        }),
      ],
    }),
    para("Dear Sir or Madam,", { before: 280, after: 160 }),
    new Paragraph({
      spacing: { before: 0, after: 160 },
      children: [run(`Request for GCB Internet Banking (Corporate): ${business.name}`, { bold: true, size: 24 })],
    }),
    para(
      [
        run(`${business.name}${sole ? ", a sole proprietorship" : ""}, of ${where}, hereby requests GCB Bank PLC to provide internet banking for the accounts and the authorised users listed below, as set out in our signed application form (${BANK_FORM_NUMBER}). Our official email address is ${business.email} and our official phone number is ${business.phone}.`),
      ],
      { after: 120, line: 320 },
    ),

    heading("Accounts"),
    grid(
      [
        { label: "Code", width: 700 },
        { label: "Account name", width: 3200 },
        { label: "Account number", width: USABLE - 3900 },
      ],
      accounts.map((a, i) => [accountCode(i), a.name || "—", a.number]),
    ),
    muted("Under each user, the account codes say which accounts they may use."),

    heading("Transaction codes"),
    grid(
      [
        { label: "Code", width: 1600 },
        { label: "Transactions", width: USABLE - 1600 },
      ],
      [
        ["Default", `${DEFAULT_SERVICES_LABEL}, included for every user`],
        ...OFFERED_SERVICES.map((s) => [s.code, s.label]),
      ],
    ),
    muted("A tick under a code means the user may perform those transactions."),

    heading("Authorised users"),
    ...roleSections(users, data),

    para(
      `We confirm that the authorised users above may act on internet banking in the roles, for the transactions ticked, up to the limits and on the accounts shown, within our mandate.${self.length > 0 ? ` ${self.map((u) => u.name).join(", ")} ${self.length === 1 ? "may" : "may each"} initiate and authorize the same transaction; everyone else listed as both Initiator and Authorizer may not.` : ""} We have read and accept the GCB Internet Banking (Corporate) Terms & Conditions (form ${BANK_FORM_NUMBER}). This letter is signed as our mandate requires, on the signatory page that follows.`,
      { before: 280, after: 200, line: 320 },
    ),
    para("Yours faithfully,", { after: 480 }),
    new Paragraph({
      spacing: { before: 0, after: 120 },
      children: [run("Company stamp", { size: 16, color: MUTED, italics: true })],
    }),
    muted(
      `Prepared online by ${applicant.name}${applicant.designation ? `, ${applicant.designation}` : ""}. Please upload the signed letter and the signed form, quoting reference ${reference}, using the link sent to ${applicant.email}.`,
      0,
    ),

    // The signatory page: blank slots for as many people as the mandate needs.
    new Paragraph({ pageBreakBefore: true, spacing: { before: 0, after: 0 }, children: [] }),
    ...signatoryPage({
      title: "Signatories",
      business: business.name,
      reference,
      intro: `Signed for ${business.name} by the people our account mandate requires. Write your name and position, sign and date on as many lines as the mandate needs.`,
    }),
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
