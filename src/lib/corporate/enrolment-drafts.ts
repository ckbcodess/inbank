/**
 * Business requests in progress, so a requester can stop and carry on later (designer, 2026-12-01; variation 3 of
 * `prototype/resume-request-prototypes.html`). A draft starts once "Your Details" is done, because only then do we know
 * whose it is, and is saved at every step after. At the letter step the request itself is saved (`submitEnrolment`) and
 * the draft goes: from then on the request carries on from the upload link.
 *
 * Two ways back, both to the step they left: the link in the email sent when the draft is first saved
 * (`?draft=<id>`), and Resume Your Application on the business login page (/business/register/continue), which proves the email with a code.
 * Prototype only: kept in this browser's local storage. [ASSUMPTION] Drafts last 30 days; the bank has not said.
 */

import type { BusinessDetails, BusinessKind, CorporateEnrolmentStep, CorporateService, CorporateUserDraft } from "@/lib/corporate-enrolment";
import { getAllEnrolments } from "@/lib/enrolment-store";

const STORAGE_KEY = "nibs_enrolment_drafts_v1";
export const DRAFT_DAYS = 30;

export interface EnrolmentDraft {
  id: string;
  kind: BusinessKind;
  /** The step to open on return. */
  step: Exclude<CorporateEnrolmentStep, "details" | "letter" | "upload" | "submitted">;
  savedAt: string;
  requester: { name: string; mobile: string; country: string; email: string };
  business: Omit<BusinessDetails, "kind">;
  businessPhoneCountry: string;
  services?: CorporateService[];
  accountInputs: string[];
  accountNames?: string[];
  users: CorporateUserDraft[];
}

/** One request a person can pick up: a draft, or a saved request still waiting for its signed letter. */
export interface ResumableRequest {
  /** Where it opens. */
  href: string;
  companyName: string;
  /** "Accounts, step 3 of 5" or "Letter of request, step 6 of 6". */
  where: string;
  savedAt: string;
}

const STEP_LABEL: Record<EnrolmentDraft["step"], string> = {
  business: "Business details, step 2",
  services: "Services, step 3",
  address: "Billing address, step 4",
  accounts: "Accounts",
  people: "Authorised users",
};

const fresh = (d: EnrolmentDraft) => Date.now() - new Date(d.savedAt).getTime() < DRAFT_DAYS * 24 * 60 * 60 * 1000;

function load(): EnrolmentDraft[] {
  if (typeof window === "undefined") return [];
  try {
    const all = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]") as EnrolmentDraft[];
    return all.filter(fresh);
  } catch {
    return [];
  }
}

function persist(all: EnrolmentDraft[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Storage blocked: the draft lives only as long as the page.
  }
}

export function newDraftId(): string {
  return `D${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 1296).toString(36).toUpperCase()}`;
}

export function saveDraft(draft: Omit<EnrolmentDraft, "savedAt">): void {
  const all = load().filter((d) => d.id !== draft.id);
  persist([{ ...draft, savedAt: new Date().toISOString() }, ...all]);
}

export function getDraft(id: string): EnrolmentDraft | undefined {
  return load().find((d) => d.id === id);
}

export function deleteDraft(id: string): void {
  persist(load().filter((d) => d.id !== id));
}

export function draftHref(d: Pick<EnrolmentDraft, "id" | "kind">): string {
  return `/business/register/${d.kind === "sole" ? "sole-proprietor" : "company"}?draft=${d.id}`;
}

/** Everything this email can carry on with, newest first: drafts, then requests waiting for the signed letter. */
export function resumableFor(email: string): ResumableRequest[] {
  const e = email.trim().toLowerCase();
  const drafts: ResumableRequest[] = load()
    .filter((d) => d.requester.email.trim().toLowerCase() === e)
    .map((d) => ({ href: draftHref(d), companyName: d.business.name || "Your business", where: STEP_LABEL[d.step], savedAt: d.savedAt }));
  const waiting: ResumableRequest[] = getAllEnrolments()
    .filter((a) => a.status === "awaiting_letter" && a.applicant.email.trim().toLowerCase() === e)
    .map((a) => ({
      href: `/business/register/${a.businessKind === "sole" ? "sole-proprietor" : "company"}?upload=${a.reference}`,
      companyName: a.companyName,
      where: "Letter of request, step 6 of 6",
      savedAt: a.updatedAt,
    }));
  return [...drafts, ...waiting].sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}
