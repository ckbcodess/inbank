/**
 * Business internet banking enrolment: a company or a sole proprietor that already banks with GCB asks for internet
 * banking. Retail covers personal and joint accounts only; every other account, sole proprietors included, comes here
 * (bank meeting, 2026-11-26).
 *
 *   Customer (/business/register/company|sole), the bank's form rethought (designer, 2026-11-26):
 *     Your details -> Business details -> Business address -> Accounts -> Authorised users -> Letter (download it filled in, upload it
 *     signed, accept the terms) -> Submitted
 *   The request is saved when the letter screen opens, because signatures take days; the emailed link
 *   (`?upload=<reference>`) brings them back to upload it.
 *
 *   The form's answers become a letter the signatories sign, so the signature covers exactly what was asked for, and
 *   staff get the answers as data to check rather than retype. Nothing is looked up online: account numbers are typed
 *   and staff match them in Flexcube. No tracking page: updates go to the requester and the business's official email.
 *
 *   Staff (/admin/enrolments): letter against the answers, Flexcube, signature check -> callback -> approve or return
 */

import { COUNTRIES } from "@/lib/countries";

/* ── Flow steps and Demo hub scenarios ─────────────────────────────────────── */

/** `upload` is where the emailed link lands, to upload the signed letter later. */
export type CorporateEnrolmentStep =
  | "details"
  | "business"
  | "services"
  | "address"
  | "accounts"
  | "people"
  | "letter"
  | "submitted"
  | "upload";

/** The steps that count towards the progress bar (Submitted is the end state, not a step). */
export const ENROLMENT_PROGRESS_STEPS: CorporateEnrolmentStep[] = [
  "details",
  "business",
  "services",
  "address",
  "accounts",
  "people",
  "letter",
];

/** A sole proprietor fills in the same form as a company; only the wording changes. */
export type BusinessKind = "company" | "sole";

export interface CorporateEnrolmentScenario {
  id: string;
  label: string;
  step: CorporateEnrolmentStep;
  kind?: BusinessKind;
}

export const CORPORATE_ENROLMENT_SCENARIOS: readonly CorporateEnrolmentScenario[] = [
  { id: "details", label: "Your details", step: "details" },
  { id: "business", label: "Business details", step: "business" },
  { id: "services", label: "Services", step: "services" },
  { id: "address", label: "Billing address", step: "address" },
  { id: "accounts", label: "Accounts", step: "accounts" },
  { id: "people", label: "Authorised users", step: "people" },
  { id: "letter", label: "Required documents", step: "letter" },
  { id: "submitted", label: "Submitted", step: "submitted" },
  { id: "upload", label: "Upload the documents later", step: "upload" },
  { id: "sole", label: "Sole proprietor applying", step: "details", kind: "sole" },
];

export function findCorporateEnrolmentScenario(id: string): CorporateEnrolmentScenario | undefined {
  return CORPORATE_ENROLMENT_SCENARIOS.find((s) => s.id === id);
}

/* ── Roles ─────────────────────────────────────────────────────────────────── */

/**
 * The roles a person can hold. The request form offers Initiator and Authorizer as the bank's own words (designer,
 * 2026-12-01), ticked as checkboxes so one person can hold both. "Authoriser" is the earlier spelling (see WORKING_LOG)
 * and acts the same; saved requests may still carry it. There is no Reviewer: the form has none (designer,
 * 2026-12-07), and saved requests drop it on load.
 */
export type CorporateAppRole = "Initiator" | "Authoriser" | "Authorizer" | "Viewer";

export const CORPORATE_ROLES: readonly CorporateAppRole[] = ["Initiator", "Authoriser", "Authorizer", "Viewer"];

export const CORPORATE_ROLE_LINE: Record<CorporateAppRole, string> = {
  Initiator: "Prepares payments for others to approve.",
  Authoriser: "Gives the final approval that sends a payment.",
  Authorizer: "Gives the final approval that sends a payment.",
  Viewer: "Sees balances, statements and history.",
};

/** Initiators prepare payments for someone else to approve. */
export function preparesPayments(roles: readonly CorporateAppRole[]): boolean {
  return roles.includes("Initiator");
}

/** Authorisers and authorizers give the final approval that sends a payment. */
export function approvesPayments(roles: readonly CorporateAppRole[]): boolean {
  return roles.some((r) => r === "Authoriser" || r === "Authorizer");
}

/** "Initiator & Authorizer", as the people list and the letter name a person's roles. */
export function roleLabel(roles: readonly CorporateAppRole[]): string {
  return roles.join(" & ");
}

/** Someone who holds both sides: the one case where "can authorize the same transaction" is a question. */
export function holdsBothSides(roles: readonly CorporateAppRole[]): boolean {
  return preparesPayments(roles) && approvesPayments(roles);
}

/**
 * Whether a person's own transactions go straight through (bank call, 2026-12-18). Only someone who holds both sides can,
 * and only if the applicant ticked "can initiate and authorize the same transaction". Otherwise everything they
 * initiate waits for someone else, though they still authorize other people's.
 */
export function authorizesOwn(user: Pick<CorporateUserDraft, "roles" | "selfAuthorises">): boolean {
  return holdsBothSides(user.roles) && Boolean(user.selfAuthorises);
}

/** The bank's words for the setting, used on the form, the letter and the admin review so the fact reads the same everywhere. */
export const SAME_TRANSACTION_LABEL = "Can approve their own transactions";

/** What a person may do, beyond seeing accounts. Term deposits and trade are on the bank's form but not yet offered. */
export type CorporateService = "viewing" | "transfers" | "bulk" | "trade" | "statutory" | "deposits";

export interface CorporateServiceInfo {
  id: CorporateService;
  code: string;
  label: string;
  /** Shown but not offered yet: greyed out as "Coming soon" in the app and on the form (bank call, 2026-12-18). */
  soon?: boolean;
}

/**
 * The services a user can be given, named and coded as the bank's form does (FT, TD, TI, BU), so the letter and the form
 * tick the same codes the bank's records use (designer, 2026-11-26 and 2026-11-27). Trade (TI) and Term Deposits (TD)
 * are on the form but the bank's platform doesn't run them yet, so both stay listed as "Coming soon" (designer,
 * 2026-12-18). Account Viewing (AV) and Statutory Payments (SP) are ours: the form is extended with them.
 */
export const CORPORATE_SERVICES: readonly CorporateServiceInfo[] = [
  // Alphabetical, with the two coming-soon services last.
  // Account Viewing (designer, 2026-12-13): balances, statements and history. The only service that moves no money, so
  // every user holds it when the business has it, viewers included, and a business may enrol with it alone. AV is our
  // code until the bank gives its own.
  { id: "viewing", code: "AV", label: "Account Viewing" },
  { id: "bulk", code: "BU", label: "Bulk Uploads" },
  { id: "transfers", code: "FT", label: "Funds Transfer" },
  { id: "statutory", code: "SP", label: "Statutory Payments" },
  { id: "deposits", code: "TD", label: "Term Deposits", soon: true },
  { id: "trade", code: "TI", label: "Trade Transactions & Payments", soon: true },
];

/** The services that can be ticked today: everything not marked coming soon. */
export const OFFERED_SERVICES: readonly CorporateServiceInfo[] = CORPORATE_SERVICES.filter((s) => !s.soon);

/** A service that moves money: everything but Account Viewing. Only these need an initiator or authorizer. */
export function isPaymentService(id: CorporateService): boolean {
  return id !== "viewing";
}

/**
 * Account Viewing goes with every user when the business has it: on its own for a viewer, alongside the payment
 * services for anyone who acts. `allowed` is the business's own services; undefined means every service.
 */
export function withViewing(services: readonly CorporateService[], allowed?: readonly CorporateService[]): CorporateService[] {
  const rest = services.filter((id) => id !== "viewing");
  return !allowed || allowed.includes("viewing") ? ["viewing", ...rest] : rest;
}

/** A user's services as the letter's codes, in the form's order: "FT, TI, BU". */
export function serviceCodes(services: readonly CorporateService[]): string {
  return CORPORATE_SERVICES.filter((s) => services.includes(s.id))
    .map((s) => s.code)
    .join(", ");
}

/** What every user gets without asking, as the form's "Default" code lists it. */
export const DEFAULT_SERVICES_LABEL = "Account Operations, Cheque Operations and Customer Services";

export function serviceLabels(services: readonly CorporateService[]): string {
  return CORPORATE_SERVICES.filter((s) => services.includes(s.id))
    .map((s) => s.label)
    .join(", ");
}

/** What the bank sets when the form's limit is left empty: GHS 10,000 for one payment (bank walkthrough, 2026-11-18). */
export const DEFAULT_USER_LIMIT = 10_000;

/** The global limit: the most a user's limit for one payment may be (designer, 2026-12-12). The dialog and the
 *  spreadsheet both refuse more, with the same words. */
export const MAX_USER_LIMIT = 999_999_999;

/** The bank's form this application replaces; its terms are the ones signatories accept. */
export const BANK_FORM_NUMBER = "GCB/IBCAF/2014/038";

/** Where the corporate terms are read. A placeholder until the bank hosts the document (see WORKING_LOG). */
export const TERMS_URL = "https://www.gcbbank.com.gh";

/** Viewers only see balances and history, so they carry no limit and no services. No role ticked acts on nothing. */
export function roleActs(roles: readonly CorporateAppRole[]): boolean {
  return roles.some((r) => r !== "Viewer");
}

/** What's missing from one person's access, or "". */
export function accessProblem(user: Pick<CorporateUserDraft, "roles" | "limit" | "accountIds" | "services">): string {
  if (user.roles.length === 0) return "Choose a role.";
  if (user.accountIds.length === 0) return "Choose at least one account.";
  if (!roleActs(user.roles)) return "";
  if (user.services.length === 0) return "Choose at least one service.";
  if (user.limit <= 0) return "Enter a limit for one payment.";
  return "";
}

/**
 * What the people list still needs, as the Continue button says it, or "". As on the bank's form, a business that
 * only wants to view can list viewers alone. Anyone who prepares payments needs someone else to approve them
 * (BRL-04), and an authoriser in a company needs someone to prepare them. A sole proprietor can be alone as an
 * Authoriser: they approve their own payments.
 */
export function usersReady(users: CorporateUserDraft[], kind: BusinessKind = "company"): string {
  if (users.length === 0) return "Add a User";
  const preparers = users.filter((u) => preparesPayments(u.roles));
  const approvers = users.filter((u) => approvesPayments(u.roles));
  if (preparers.length > 0 && approvers.length === 0) return "Add an Authoriser";
  if (approvers.length > 0 && preparers.length === 0 && kind !== "sole") return "Add an Initiator";
  // Everyone who prepares payments needs an approver for them: someone else, or themselves when they were ticked to
  // authorize the same transaction (bank call, 2026-12-18). A sole proprietor approves their own.
  const stranded = preparers.some((p) => !authorizesOwn(p) && !approvers.some((a) => a.id !== p.id));
  if (kind !== "sole" && stranded) return "Add Another Approver";
  const emails = users.map((u) => u.email.trim().toLowerCase()).filter(Boolean);
  if (new Set(emails).size !== emails.length) return "Remove the Duplicate Email";
  // The table on wide screens lets a row be half filled in, so every detail is checked, not only the access.
  const incomplete = users.find((u) => userMissing(u).length > 0);
  if (incomplete) return incomplete.name.trim() ? `Complete ${incomplete.name.trim()}` : "Complete the New User";
  return "";
}

/** What one user still needs, in words for a "Still needed: ..." line. Empty when they're complete. */
export function userMissing(user: CorporateUserDraft): string[] {
  const missing: string[] = [];
  if (!user.name.trim()) missing.push("full name");
  if (!user.email.includes("@")) missing.push("email address");
  if (!user.mobile) missing.push("mobile number");
  if (!user.dateOfBirth) missing.push("date of birth");
  if (!user.identityDocument?.trim()) missing.push("passport or Ghana Card number");
  if (user.roles.length === 0) missing.push("role");
  else if (roleActs(user.roles)) {
    if (!user.services.some(isPaymentService)) missing.push("services");
    if (user.accountIds.length === 0) missing.push("accounts");
  }
  return missing;
}

/**
 * Set when someone can prepare a larger payment than any authoriser can release. The bank would set it up as asked
 * and those payments would stall, so the review says it before anyone signs.
 */
export function limitsStall(users: CorporateUserDraft[]): { prepare: number; release: number } | null {
  const top = (matches: (roles: readonly CorporateAppRole[]) => boolean) =>
    Math.max(0, ...users.filter((u) => matches(u.roles)).map((u) => u.limit));
  const prepare = top(preparesPayments);
  const release = top(approvesPayments);
  return prepare > release ? { prepare, release } : null;
}

/* ── Domain model ──────────────────────────────────────────────────────────── */

export interface CorporateUserDraft {
  id: string;
  name: string;
  email: string;
  /** What the user logs in with (designer, 2026-12-07). Optional because requests captured between
   *  2026-11-27 and 2026-11-30 carry none. */
  mobile?: string;
  /** Empty until the company ticks one. Nothing is ticked for them; only the limit starts at the bank's default
   *  (designer, 2026-11-26). Every submitted application has at least one. One person may hold several, such as
   *  Initiator and Authorizer (designer, 2026-12-01). */
  roles: CorporateAppRole[];
  /** Their position, where it's known. */
  designation?: string;
  /** ISO date. A signatory's is on the bank's records; anyone else gives theirs. Activation checks it. */
  dateOfBirth?: string;
  /** Passport or Ghana Card number supplied for this user in the business request. */
  identityDocument?: string;
  identityType?: "ghana-card" | "passport";
  dateAppointed?: string;
  /** Whether they sign for the business, as the applicant says. Staff confirm it against the mandate. Only
   *  signatories can authorise (BRL-03). */
  isFromMandate?: boolean;
  /**
   * For someone who is both Initiator and Authorizer: whether they can initiate and authorize the same transaction
   * (bank call, 2026-12-18). Unticked, which is the default, everything they initiate goes to someone else; they
   * still authorize other people's. Never set for one role, or for a sole proprietor, who approves their own.
   */
  selfAuthorises?: boolean;
  /** The most they may prepare, pass on or release in one payment, in GHS. 0 for viewers. */
  limit: number;
  /** The accounts they can see and act on. */
  accountIds: string[];
  /** What they may do. Empty for viewers. */
  services: CorporateService[];
  inviteStatus?: "pending" | "sent" | "used" | "expired";
  inviteToken?: string;
}

export interface EnrolledAccountSummary {
  id: string;
  name: string;
  number: string;
  currency: string;
  type: string;
  /** Staff-side only. The customer journey never shows balances. */
  balance?: number;
}

/** Whoever fills in the request: often a secretary or an accountant, not a signatory. */
export interface CompanyApplicant {
  name: string;
  mobile: string;
  email: string;
  /** Their position at the business, as they give it. */
  designation?: string;
  /** Kept for staff records made before 2026-11-26; the online request doesn't ask. */
  isSignatory: boolean;
}

/** What the applicant types about the business. Nothing is looked up from it. */
export interface BusinessDetails {
  kind: BusinessKind;
  name: string;
  email: string;
  phone: string;
  /** Optional: a second number for the business. */
  secondaryPhone: string;
  /** The registered address, in the parts the bank's customer form asks for (its required fields, designer 2026-12-07). */
  buildingNumber: string;
  street: string;
  postBox: string;
  postalCode: string;
  /** Asked as "City" on the business-details step (designer, 2026-12-09). */
  town: string;
  /** A place people know it by, for staff who visit or post to the business. */
  landmark: string;
  /** Optional: where the business receives post, when that is not the street address. */
  postalAddress: string;
  /** The country's first subdivision: a region in Ghana. */
  region: string;
  /** An ISO code from `COMPANY_COUNTRIES`. Ghana until they choose otherwise. */
  country: string;
}

/** The company's countries: Ghana first, then every other country (Ghana is left out of `COUNTRIES`). */
export const COMPANY_COUNTRIES: readonly { code: string; name: string }[] = [
  { code: "GH", name: "Ghana" },
  ...COUNTRIES.map(({ code, name }) => ({ code, name })),
].sort((a, b) => (a.code === "GH" ? -1 : b.code === "GH" ? 1 : a.name.localeCompare(b.name)));

export function countryName(code: string): string {
  return COMPANY_COUNTRIES.find((c) => c.code === code)?.name ?? code;
}

/** Ghana's sixteen regions, offered as a list when the business is in Ghana. */
export const GHANA_REGIONS: readonly string[] = [
  "Ahafo",
  "Ashanti",
  "Bono",
  "Bono East",
  "Central",
  "Eastern",
  "Greater Accra",
  "North East",
  "Northern",
  "Oti",
  "Savannah",
  "Upper East",
  "Upper West",
  "Volta",
  "Western",
  "Western North",
];

/**
 * A Ghana postal code is the first five characters of the GhanaPost digital address (designer, 2026-12-07): its two
 * letters and the next three digits, so GA-245-1870 gives GA245. Typing or pasting the whole address keeps just those.
 */
export function ghanaPostalCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
}

export const isGhanaPostalCode = (code: string) => /^[A-Z]{2}\d{3}$/.test(code);

type AddressParts = Pick<
  BusinessDetails,
  "buildingNumber" | "street" | "postBox" | "postalCode" | "town" | "landmark" | "postalAddress" | "region" | "country"
>;

/** The address as one line, as the letter and staff records carry it. Empty parts are left out. */
export function businessAddressLine(d: AddressParts): string {
  const box = d.postBox.trim();
  return [
    // A digital address stands on its own; a building number reads with its street.
    [d.buildingNumber, d.street]
      .map((p) => p.trim())
      .filter(Boolean)
      .join(/^[A-Z]{2}-?\d{3,4}-?\d{4}$/i.test(d.buildingNumber.trim()) ? ", " : " "),
    box ? `P.O. Box ${box}` : "",
    d.postalAddress,
    d.town,
    d.landmark.trim() ? `Near ${d.landmark.trim()}` : "",
    d.region,
    d.postalCode,
    d.country ? countryName(d.country) : "",
  ]
    .map((p) => p.trim())
    .filter(Boolean)
    .join(", ");
}

/** Every required part of the address is filled in. */
export function businessAddressReady(d: AddressParts): boolean {
  const filled = [d.buildingNumber, d.street, d.postBox, d.postalCode, d.town, d.region].every((p) => p.trim() !== "");
  return filled && (d.country !== "GH" || isGhanaPostalCode(d.postalCode));
}

/** Every account on the request is a GCB account, and GCB account numbers are 13 digits (designer, 2026-11-27). */
export const GCB_ACCOUNT_DIGITS = 13;

/** Account numbers are typed, never looked up. The field takes digits only and stops at 13, so only a short one is wrong. */
export function accountNumberProblem(raw: string): string {
  const digits = cleanAccountNumber(raw);
  if (!digits) return "";
  if (!/^\d+$/.test(digits)) return "Please use digits only.";
  if (digits.length !== GCB_ACCOUNT_DIGITS) return `GCB account numbers are ${GCB_ACCOUNT_DIGITS} digits.`;
  return "";
}

/** A typed account as the request carries it. Staff fill in the name, type and currency from Flexcube. */
export function typedAccount(number: string, name = ""): EnrolledAccountSummary {
  const clean = cleanAccountNumber(number);
  return { id: clean, name: name.trim(), number: clean, currency: "", type: "" };
}

/** The business as the submission needs it, from what was typed. Staff add the rest from the letter and Flexcube. */
export function businessRecord(details: BusinessDetails): CorporateCompanyRecord {
  return {
    companyName: details.name,
    tin: "",
    address: businessAddressLine(details),
    phone: details.phone,
    structure: details.kind === "sole" ? "Sole proprietor" : "Company or organisation",
    email: details.email,
    mandate: "",
    signingRule: "",
    approvalRule: "",
    relationshipManager: null,
    accounts: [],
    signatories: [],
  };
}

/** What the Demo hub fills in when it jumps past the first screen. */
export const ENROLMENT_DEMO = {
  requester: { name: "Adwoa Mensah", mobile: "0244300420", email: "adwoa.mensah@adinkratextiles.com" },
  business: {
    name: "Adinkra Textiles Ltd",
    email: "info@adinkratextiles.com",
    phone: "0302224410",
    secondaryPhone: "",
    buildingNumber: "14",
    street: "Industrial Area Road, North Kaneshie",
    postBox: "KN 1520",
    postalCode: "GA245",
    town: "Accra",
    landmark: "Kaneshie Market",
    postalAddress: "",
    region: "Greater Accra",
    country: "GH",
  },
  accounts: ["1001234567890", "1001234577100"],
  users: [
    {
      id: "u-demo-1",
      name: "Adwoa Mensah",
      email: "adwoa.mensah@adinkratextiles.com",
      mobile: "+233 24 430 0420",
      dateOfBirth: "1988-03-14",
      identityType: "ghana-card",
      identityDocument: "GHA-728415906-3",
      roles: ["Initiator"],
      limit: 50_000,
      accountIds: ["1001234567890", "1001234577100"],
      services: ["viewing", "transfers", "bulk"],
    },
    {
      id: "u-demo-2",
      name: "Yaw Oppong",
      email: "yaw.oppong@adinkratextiles.com",
      mobile: "+233 24 555 0187",
      dateOfBirth: "1971-09-02",
      identityType: "ghana-card",
      identityDocument: "GHA-613209450-7",
      roles: ["Authoriser"],
      isFromMandate: true,
      limit: 500_000,
      accountIds: ["1001234567890", "1001234577100"],
      services: ["viewing", "transfers", "bulk"],
    },
    {
      id: "u-demo-3",
      name: "Esi Boateng",
      email: "esi.boateng@adinkratextiles.com",
      mobile: "+233 20 311 4475",
      dateOfBirth: "1993-11-21",
      identityType: "passport",
      identityDocument: "G4820917",
      roles: ["Viewer"],
      limit: 0,
      accountIds: ["1001234567890", "1001234577100"],
      services: ["viewing"],
    },
  ] satisfies CorporateUserDraft[],
};

export interface SignatureCheckItem {
  signatoryName: string;
  role: string;
  specimenUrl?: string;
  status: "unreviewed" | "match" | "no_match";
  notes?: string;
}

export interface VerificationCallLog {
  logged: boolean;
  calledNumber: string;
  answeredBy: string;
  outcome: "verified" | "unreachable" | "failed" | null;
  callNotes?: string;
  calledAt?: string;
  loggedBy?: string;
}

export interface EnrolmentReturnRecord {
  id: string;
  at: string;
  by: string;
  reason: string;
  details: string;
  flaggedItems: string[];
  resolved: boolean;
  resubmittedAt?: string;
}

export type EnrolmentStatus =
  | "awaiting_letter"
  | "received"
  | "rm_review"
  | "checking_signatures"
  | "call_verification"
  | "approved"
  | "returned"
  | "rejected";

/** How the application reached the bank. Email, post and branch are captured by staff. */
export type EnrolmentChannel = "online" | "email" | "post" | "branch";

/** How the signed letter reached the bank. */
export type LetterChannel = "upload" | "email" | "post" | "branch";

export const CHANNEL_LABEL: Record<EnrolmentChannel | LetterChannel, string> = {
  online: "Online",
  upload: "Uploaded online",
  email: "Email",
  post: "Post",
  branch: "Branch",
};

export interface EnrolmentStaffAssignment {
  type: "rm" | "operations";
  name: string;
  email?: string;
  phone?: string;
}

export interface EnrolmentApplication {
  reference: string;
  createdAt: string;
  updatedAt: string;
  channel: EnrolmentChannel;
  companyName: string;
  companyTin: string;
  companyAddress?: string;
  /** The company's own address on file, copied on every update so the signatories hear about it too. */
  companyEmail?: string;
  accounts: EnrolledAccountSummary[];
  applicant: CompanyApplicant;
  users: CorporateUserDraft[];
  mandate: string;
  approvalRule: string;
  pack: {
    downloadUrl?: string;
    uploadedFileName?: string;
    uploadedFileSize?: string;
    uploadedAt?: string;
    receivedVia?: LetterChannel;
  };
  /** The signed application form, the second document (bank call, 2026-12-18). The letter is `pack`. */
  form?: { uploadedFileName?: string; uploadedFileSize?: string; uploadedAt?: string };
  /** Anything else the requester added beside the signed form and letter (designer, 2026-12-18). */
  otherDocuments?: { fileName: string; fileSize: string; uploadedAt: string }[];
  status: EnrolmentStatus;
  assignedTo: EnrolmentStaffAssignment;
  signatureChecks: SignatureCheckItem[];
  verificationCall: VerificationCallLog;
  returns: EnrolmentReturnRecord[];
  rejectionReason?: string;
  /** Sole proprietor or company, as the applicant chose. */
  businessKind?: BusinessKind;
  /** The business's phone, as typed. */
  companyPhone?: string;
  /** What the business does, as typed. */
  natureOfBusiness?: string;
  /** Whether staff have found the business in Flexcube. Online requests start without it: the account numbers are
   *  on the letter. */
  foundInFlexcube?: boolean;
  /**
   * Who was told a request was made: the business's email on file and every signatory's mobile in Flexcube, so a
   * stranger asking in the business's name is seen at once.
   */
  startAlert?: { at: string; companyEmail: string; signatoryMobiles: string[] };
}

/* ── Company lookup (mock Flexcube) ────────────────────────────────────────── */

export interface MandateSignatory {
  name: string;
  /** The designation held on the mandate, e.g. "Managing Director". */
  designation: string;
  /** The signing class, where the mandate uses one. */
  signingClass?: "A" | "B";
  email: string;
  mobile: string;
  specimenUrl?: string;
}

export interface CorporateCompanyRecord {
  companyName: string;
  tin: string;
  address: string;
  phone: string;
  /** What the form calls the nature of business: sole proprietor, partnership or company. */
  structure: string;
  /** The company's email address on file in Flexcube. */
  email: string;
  alreadyEnrolled?: boolean;
  mandate: string;
  /** The signing rule in plain words, used on the letter. */
  signingRule: string;
  approvalRule: string;
  relationshipManager: { name: string; email: string; phone: string } | null;
  accounts: EnrolledAccountSummary[];
  signatories: MandateSignatory[];
}

/** Who reviews an application when the company has no RM. */
export const CORPORATE_BANKING_TEAM = {
  name: "Corporate Banking Team",
  email: "corporate.onboarding@gcb.com.gh",
  phone: "+233 30 268 1521",
};

/** Strips spaces and hyphens from a typed account number. */
export function cleanAccountNumber(input: string): string {
  return input.replace(/[\s-]/g, "");
}

export const MOCK_CORPORATE_COMPANIES: Record<string, CorporateCompanyRecord> = {
  // Several accounts and a dedicated RM
  "1001234567890": {
    companyName: "Adinkra Textiles Ltd",
    tin: "C0012345678",
    address: "Plot 14 Industrial Area, North Kaneshie, Accra",
    phone: "+233 30 222 4410",
    structure: "Limited company",
    email: "info@adinkratextiles.com",
    mandate: "Both to sign",
    signingRule: "one Signatory A and one Signatory B",
    approvalRule: "Dual authorisation: 1 Signatory A (Director) + 1 Signatory B (Finance)",
    relationshipManager: {
      name: "Kwame Asante",
      email: "kwame.asante@gcb.com.gh",
      phone: "+233 24 499 1821",
    },
    accounts: [
      { id: "acc-001", name: "Adinkra Textiles Ltd - Head Office", number: "1001234561241", currency: "GHS", type: "Current", balance: 4862310.45 },
      { id: "acc-002", name: "Adinkra Textiles Ltd - Ho", number: "1001234561242", currency: "GHS", type: "Current", balance: 1342118.9 },
      { id: "acc-adk-kum", name: "Adinkra Textiles Ltd - Kumasi", number: "1001234561243", currency: "GHS", type: "Current", balance: 2186455.2 },
      { id: "acc-adk-sun", name: "Adinkra Textiles Ltd - Sunyani", number: "1001234561244", currency: "GHS", type: "Current", balance: 874920.6 },
      { id: "acc-adk-tak", name: "Adinkra Textiles Ltd - Takoradi", number: "1001234561245", currency: "GHS", type: "Current", balance: 1658730.35 },
    ],
    signatories: [
      { name: "Yaw Oppong", designation: "Managing Director", signingClass: "A", email: "yaw.oppong@adinkratextiles.com", mobile: "0244123456", specimenUrl: "/signatures/specimen-yaw.svg" },
      { name: "Esther Appiah", designation: "Finance Director", signingClass: "B", email: "esther.appiah@adinkratextiles.com", mobile: "0244300412", specimenUrl: "/signatures/specimen-esther.svg" },
      { name: "Ransford Gyasi", designation: "Executive Director", signingClass: "A", email: "ransford.gyasi@adinkratextiles.com", mobile: "0244300411", specimenUrl: "/signatures/specimen-kwame.svg" },
    ],
  },
  // One account, no RM: the Corporate Banking Team reviews it
  "1001884422000": {
    companyName: "Volta River Logistics Ltd",
    tin: "C0098765432",
    address: "Harbour Road, Tema",
    phone: "+233 30 320 1184",
    structure: "Limited company",
    email: "operations@voltariver.com",
    mandate: "Either to sign",
    signingRule: "either signatory",
    approvalRule: "Single authorisation: any registered signatory can approve up to GHS 500,000",
    relationshipManager: null,
    accounts: [
      { id: "acc-volta-1", name: "Commercial Operating Account", number: "1001884422000", currency: "GHS", type: "Current", balance: 780400 },
    ],
    signatories: [
      { name: "Kofi Mensah", designation: "Chief Executive Officer", email: "kofi.mensah@voltariver.com", mobile: "0201200314", specimenUrl: "/signatures/specimen-kofi.svg" },
      { name: "Ama Serwaa", designation: "Chief Operating Officer", email: "ama.serwaa@voltariver.com", mobile: "0244889911", specimenUrl: "/signatures/specimen-ama.svg" },
    ],
  },
  // Already on internet banking
  "1001992244110": {
    companyName: "Gold Coast Agro Processing Ltd",
    tin: "C0044556677",
    address: "Spintex Road, Accra",
    phone: "+233 30 281 0077",
    structure: "Limited company",
    email: "admin@goldcoastagro.com",
    alreadyEnrolled: true,
    mandate: "Any two to sign",
    signingRule: "any two signatories",
    approvalRule: "Two approvers required for any disbursement above GHS 100,000",
    relationshipManager: {
      name: "Abena Owusu",
      email: "abena.owusu@gcb.com.gh",
      phone: "+233 24 440 0512",
    },
    accounts: [
      { id: "acc-agro-1", name: "Primary Treasury", number: "1001992244110", currency: "GHS", type: "Current", balance: 3500000 },
    ],
    signatories: [
      { name: "Nana Addo Dankwa", designation: "Chairman", email: "nana.addo@goldcoastagro.com", mobile: "0244400511", specimenUrl: "/signatures/specimen-nana.svg" },
    ],
  },
};

/** Staff side only: the business's Flexcube record, found from an account number on the letter. */
export function lookupCorporateAccount(rawAccountNumber: string): CorporateCompanyRecord | null {
  return MOCK_CORPORATE_COMPANIES[cleanAccountNumber(rawAccountNumber)] ?? null;
}

/** "Managing Director · Signatory A" */
export function signatoryLabel(s: Pick<MandateSignatory, "designation" | "signingClass">): string {
  return s.signingClass ? `${s.designation} · Signatory ${s.signingClass}` : s.designation;
}

/**
 * The form's account code: A for the first account on the request, B for the second, and so on (the form has A to H;
 * a longer list continues the alphabet and the letter carries the rest). The form and the letter use the same codes, so
 * "A, C" under a user means the same accounts on both.
 */
export function accountCode(index: number): string {
  return String.fromCharCode(65 + (index % 26));
}

/** The codes of the accounts a user may use, as the form's cells carry them: "All" or "A, C". */
export function accountCodesFor(user: Pick<CorporateUserDraft, "accountIds">, accounts: readonly EnrolledAccountSummary[]): string {
  const theirs = accounts.map((a, i) => ({ id: a.id, code: accountCode(i) })).filter((a) => user.accountIds.includes(a.id));
  return theirs.length === accounts.length ? "All" : theirs.map((a) => a.code).join(", ");
}

/** "•••• 7890" */
export function lastFour(accountNumber: string): string {
  return `•••• ${accountNumber.replace(/\s/g, "").slice(-4)}`;
}

/** Who will review the application, in a sentence-ready form. */
export function reviewerFor(record: Pick<CorporateCompanyRecord, "relationshipManager">): EnrolmentStaffAssignment {
  return record.relationshipManager
    ? { type: "rm", ...record.relationshipManager }
    : { type: "operations", ...CORPORATE_BANKING_TEAM };
}

export function newEnrolmentReference(): string {
  return `ENR-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
}
