/**
 * Adding many authorised users to a business's request from one spreadsheet (designer, 2026-11-26, restored from the
 * earlier people step). The bank's paper form has room for four initiators, four authorisers and six viewers, and
 * companies with more attach a list; some have over a hundred people. Good rows are added, and the rest come back
 * with the reason, so one mistake doesn't send the whole file back. Nothing is added until the review is confirmed.
 *
 * The template is an Excel file so Role can be a dropdown (designer, 2026-11-27). It asks nothing about services:
 * initiators and authorisers get every service (FT, TI, BU), viewers none, so there is no choice to make and no way to
 * give a viewer a service. The review shows each person's codes, and anyone can be narrowed in the dialog after the
 * upload. Older files still read: a CSV's single services column, and the brief FT / TI / BU Yes columns. A viewer
 * given services there is refused, not quietly cleaned up. The Mobile Number column is required (2026-11-30): a file
 * without it is refused, and each row needs a Ghana mobile number.
 *
 * Every role on the request can come from the file. An Authoriser must be a signatory (BRL-03): the template's notes say
 * so by the role, and staff check it against the mandate. The dialog no longer says it (designer, 2026-12-12).
 */

import {
  CORPORATE_SERVICES,
  DEFAULT_USER_LIMIT,
  MAX_USER_LIMIT,
  approvesPayments,
  roleActs,
  type CorporateAppRole,
  type CorporateService,
  type CorporateUserDraft,
  type EnrolledAccountSummary,
} from "../corporate-enrolment";
import { csvRows, splitCsvRow } from "../csv";
import { parseDateOfBirth } from "../date-of-birth";
import { displayInternationalPhone, isCompletePhone } from "../phone";
import { downloadXlsx, excelSerialToText, readXlsxRows, type SheetRow } from "../xlsx";

/** The role choices in the template's dropdown. A person who both prepares and approves gets the combined choice. */
const ROLES = ["Viewer", "Initiator", "Authorizer", "Initiator & Authorizer"];

/** The words the role column reads. The earlier names (Initiator, Authoriser) still work in old files. */
const ROLE_WORDS: Partial<Record<string, CorporateAppRole>> = {
  viewer: "Viewer",
  initiator: "Initiator",
  authorizer: "Authorizer",
  authoriser: "Authorizer",
};

/** One or more roles from the role column, joined by "&", "and" or a comma; null if any word is unknown. */
function parseRoles(text: string): CorporateAppRole[] | null {
  const words = text.split(/\s*(?:&|,|\band\b)\s*/i).map((w) => w.trim().toLowerCase()).filter(Boolean);
  if (words.length === 0) return null;
  const roles: CorporateAppRole[] = [];
  for (const w of words) {
    const role = ROLE_WORDS[w];
    if (!role) return null;
    if (!roles.includes(role)) roles.push(role);
  }
  // Viewers only see; they can't also prepare or approve.
  if (roles.includes("Viewer") && roles.length > 1) return null;
  return roles;
}

type Column = "name" | "email" | "mobile" | "dateOfBirth" | "role" | "limit" | "services" | "accounts";

/** Each column's header in the template, and the other spellings a file may use (the earlier CSV template's too). */
const COLUMNS: Record<Column, { header: string; also: string[] }> = {
  name: { header: "Full Name", also: ["name"] },
  email: { header: "Email Address", also: ["email"] },
  mobile: { header: "Mobile Number", also: ["mobile", "phone", "phone number"] },
  dateOfBirth: { header: "Date of Birth", also: ["date_of_birth", "dob"] },
  role: { header: "Role", also: [] },
  limit: { header: "Limit for One Payment (GHS)", also: ["limit", "limit (GHS)"] },
  services: { header: "Services", also: [] },
  accounts: { header: "Accounts", also: ["account_last_4_digits"] },
};
/** Columns a file may leave out: an empty limit takes the bank's default; with no services given, an initiator or
 *  authoriser gets every service. */
const OPTIONAL: readonly Column[] = ["limit", "services"];

/** "Limit for One Payment (GHS)" → "limitforonepaymentghs", so spacing and punctuation don't matter. */
const norm = (header: string) => header.toLowerCase().replace(/[^a-z0-9]/g, "");

/** A service's own column in the brief Yes/No version of the template: "FT · Funds Transfer", or just "FT". */
const serviceHeader = (s: (typeof CORPORATE_SERVICES)[number]) => `${s.code} · ${s.label}`;

/** The words the earlier template's services column takes, per service. */
const SERVICE_WORDS: Record<CorporateService, string[]> = {
  transfers: ["transfer", "transfers", "funds transfer", "ft"],
  bulk: ["bulk", "bulk uploads", "salary", "bu"],
  trade: ["trade", "trade payments", "trade inquiries", "trade enquiries", "ti"],
  statutory: ["statutory", "statutory payments", "ssnit", "gra", "tax", "sp"],
};

const YES = /^(yes|y|true|1|x|✓|✔)$/i;

/**
 * The Excel template: one sheet for the users, with dropdowns for Role and Accounts, and a second sheet saying how to
 * fill it in. The users sheet starts empty, so no example person is uploaded by mistake.
 * The date column is text, so "14 May 1990" stays as typed; a month name can't be misread the way 05/14 can.
 */
export function downloadPeopleTemplate(accounts: readonly EnrolledAccountSummary[]): void {
  const lastFours = accounts.map((a) => a.number.slice(-4));
  downloadXlsx("GCB-authorised-users-template.xlsx", [
    {
      name: "Authorised Users",
      columns: [
        { header: COLUMNS.name.header, width: 26 },
        { header: COLUMNS.email.header, width: 32 },
        // Text, so a number that starts with 0 keeps it.
        { header: COLUMNS.mobile.header, width: 18, text: true },
        { header: COLUMNS.dateOfBirth.header, width: 16, text: true },
        {
          header: COLUMNS.role.header,
          width: 14,
          options: ROLES,
          optionsError: "Please choose Viewer, Initiator, Authorizer or Initiator & Authorizer.",
        },
        { header: COLUMNS.limit.header, width: 26 },
        // A suggestion list: "All" or one account, and several can still be typed ("7890; 7100").
        { header: COLUMNS.accounts.header, width: 18, text: true, options: ["All", ...lastFours], optionsStrict: false },
      ],
      rows: [],
    },
    {
      name: "How to Fill",
      columns: [
        { header: "Column", width: 34 },
        { header: "What to enter", width: 90 },
      ],
      rows: [
        [COLUMNS.name.header, "As it appears on their ID."],
        [COLUMNS.email.header, "Their own work email. They log in with it, so each user needs a different one."],
        [COLUMNS.mobile.header, "A Ghana mobile number, for example 024 123 4567."],
        [COLUMNS.dateOfBirth.header, "With the month's name, for example 14 May 1990."],
        [COLUMNS.role.header, "Viewer: views balances, statements and history on every account listed. Viewer can't be combined."],
        ["", "Initiator: prepares payments for an authorizer to approve."],
        ["", "Authorizer: approves payments prepared by others. Must be a signatory."],
        ["", "Initiator & Authorizer: prepares and approves payments. Someone else must approve the ones they prepare."],
        [
          "Services",
          `Not needed. Initiators and authorizers get every service (${CORPORATE_SERVICES.map((s) => s.code).join(", ")}) and viewers none. To change one person's, select them after uploading.`,
        ],
        [COLUMNS.limit.header, `The most they may prepare or approve in one payment, up to GHS ${MAX_USER_LIMIT.toLocaleString("en-GB")}. Empty means GHS ${DEFAULT_USER_LIMIT.toLocaleString("en-GB")}.`],
        [
          COLUMNS.accounts.header,
          `All, or the last four digits of each account, separated by semicolons. This request's accounts: ${lastFours.join(", ") || "none yet"}.`,
        ],
      ],
    },
  ]);
}

export interface PeopleListResult {
  people: CorporateUserDraft[];
  /** One per row that wasn't added. `row` is the row number a spreadsheet shows. */
  problems: { row: number; reason: string }[];
}

type ListOutcome = PeopleListResult | { problem: string };

/** Reads a chosen file: the Excel template, or a CSV. */
export async function readPeopleFile(
  file: File,
  accounts: readonly EnrolledAccountSummary[],
  existing: readonly Pick<CorporateUserDraft, "email">[],
): Promise<ListOutcome> {
  if (/\.xlsx$/i.test(file.name)) {
    try {
      return parsePeopleRows(await readXlsxRows(await file.arrayBuffer()), accounts, existing);
    } catch {
      return { problem: "This file cannot be read. Please save it as an Excel workbook (.xlsx) and try again." };
    }
  }
  if (/\.csv$/i.test(file.name)) return parsePeopleCsv(await file.text(), accounts, existing);
  return { problem: "Please upload the Excel template (.xlsx) or a CSV file." };
}

export function parsePeopleCsv(
  text: string,
  accounts: readonly EnrolledAccountSummary[],
  existing: readonly Pick<CorporateUserDraft, "email">[],
): ListOutcome {
  return parsePeopleRows(
    csvRows(text).map((line, i) => ({ row: i + 1, cells: splitCsvRow(line) })),
    accounts,
    existing,
  );
}

export function parsePeopleRows(
  rows: readonly SheetRow[],
  accounts: readonly EnrolledAccountSummary[],
  existing: readonly Pick<CorporateUserDraft, "email">[],
): ListOutcome {
  if (rows.length === 0) return { problem: "The file is empty." };
  const header = rows[0].cells.map(norm);
  const column = (c: Column) => header.findIndex((h) => [COLUMNS[c].header, ...COLUMNS[c].also].map(norm).includes(h));
  const serviceColumns = CORPORATE_SERVICES.map((s) => ({
    id: s.id,
    at: header.findIndex((h) => h === norm(s.code) || h === norm(serviceHeader(s)) || h === norm(s.label)),
  })).filter((s) => s.at >= 0);

  const missing = (Object.keys(COLUMNS) as Column[]).filter((c) => !OPTIONAL.includes(c) && column(c) < 0);
  if (missing.length > 0) {
    const names = missing.map((c) => COLUMNS[c].header);
    return {
      problem: `The file is missing the ${names.join(", ")} column${names.length > 1 ? "s" : ""}. Please use the template.`,
    };
  }
  if (rows.length === 1) return { problem: "The file has no users under the header row." };

  const seen = new Set(existing.map((u) => u.email.toLowerCase()));
  const people: CorporateUserDraft[] = [];
  const problems: PeopleListResult["problems"] = [];

  rows.slice(1).forEach(({ row, cells }) => {
    const cell = (c: Column) => (column(c) >= 0 ? (cells[column(c)] ?? "").trim() : "");
    const fail = (reason: string) => problems.push({ row, reason });

    const name = cell("name");
    const email = cell("email");
    const mobile = cell("mobile");
    // Excel may store a typed date as a date number when the column isn't text.
    const dateOfBirth = parseDateOfBirth(excelSerialToText(cell("dateOfBirth")));
    const roles = parseRoles(cell("role"));
    const wanted = cell("accounts").split(/[;,\s]+/).filter(Boolean);
    const unknown = wanted.filter((w) => w.toLowerCase() !== "all" && !accounts.some((a) => a.number.endsWith(w)));
    const accountIds = wanted.some((w) => w.toLowerCase() === "all")
      ? accounts.map((a) => a.id)
      : accounts.filter((a) => wanted.some((w) => a.number.endsWith(w))).map((a) => a.id);
    // Services only come from older files: the Yes columns, or one column of words. Given none, an initiator or
    // authoriser gets every service.
    const serviceWords = cell("services").toLowerCase().split(";").map((w) => w.trim()).filter(Boolean);
    const answered = serviceColumns.some((s) => (cells[s.at] ?? "").trim() !== "");
    const ticked = serviceColumns.filter((s) => YES.test((cells[s.at] ?? "").trim())).map((s) => s.id);
    const given = serviceWords.length > 0 || ticked.length > 0;
    const services: CorporateService[] =
      answered
        ? ticked
        : !given || serviceWords.includes("all")
          ? CORPORATE_SERVICES.map((s) => s.id)
          : CORPORATE_SERVICES.filter((s) => serviceWords.some((w) => SERVICE_WORDS[s.id].includes(w))).map((s) => s.id);
    // "10,000.00" and "10000" are the same limit; an empty one takes the bank's default.
    const limitText = cell("limit").split(".")[0].replace(/\D/g, "");
    const limit = limitText === "" ? DEFAULT_USER_LIMIT : Number(limitText);

    if (!name) return fail("The name is missing.");
    if (!email.includes("@")) return fail(`Please check ${name}'s email address.`);
    if (!isCompletePhone(mobile)) return fail(`Please check ${name}'s mobile number. Write it as 024 123 4567.`);
    if (seen.has(email.toLowerCase())) return fail(`${email} is already on the list.`);
    if (!dateOfBirth) return fail(`Please check ${name}'s date of birth. Write it as 14 May 1990.`);
    if (!roles) return fail(`${name}'s role must be Viewer, Initiator, Authorizer or Initiator & Authorizer.`);
    if (unknown.length > 0) return fail(`Account ${unknown[0]} is not one of the accounts on this request.`);
    if (roleActs(roles) && accountIds.length === 0) return fail(`Please give an account for ${name}.`);
    if (!roleActs(roles) && given) return fail(`${name} is a Viewer, so can only view. Remove their services, or change the role.`);
    if (roleActs(roles) && services.length === 0) {
      return fail(
        answered
          ? `Please choose Yes under at least one of ${CORPORATE_SERVICES.map((s) => s.code).join(", ")} for ${name}.`
          : `${name}'s services must be transfer, bulk, trade or all.`,
      );
    }
    if (roleActs(roles) && limit <= 0) return fail(`Please give a limit for ${name}.`);
    if (roleActs(roles) && limit > MAX_USER_LIMIT) {
      return fail(`${name}'s limit is too high. The global limit is GHS ${MAX_USER_LIMIT.toLocaleString("en-GB")}.00.`);
    }

    seen.add(email.toLowerCase());
    people.push({
      id: `u-list-${Date.now()}-${row}`,
      name,
      email,
      mobile: displayInternationalPhone(mobile),
      dateOfBirth,
      roles,
      isFromMandate: approvesPayments(roles),
      limit: roleActs(roles) ? limit : 0,
      // Viewers see every account on the request, as in the dialog.
      accountIds: roleActs(roles) ? accountIds : accounts.map((a) => a.id),
      services: roleActs(roles) ? services : [],
    });
  });

  return { people, problems };
}
