/**
 * The letter of request, written from the form's answers (designer, 2026-11-26): the business, its accounts and each
 * person's details, role, limit, services and accounts. As on the bank's form, users are listed in a table per role
 * and their services are ticked under the form's transaction codes, which the letter defines above them (designer,
 * 2026-11-27). Every table, the viewers' included, ticks codes and names accounts (designer, 2026-12-13); only the limit
 * column is the payers' alone. The signatories sign it as their mandate requires, on the signatory page at its end.
 *
 * Second of the two documents (bank call, 2026-12-18): the bank's application form (`request-form.ts`) and this letter,
 * which lists every user and what they may do. Signatories' names are left for them to write: nothing is looked up
 * online, so the form doesn't know them.
 *
 * The letter is a Word document (`request-letter-docx.ts`), printed outside the app. An earlier HTML twin of it was
 * never shown anywhere and has gone, so there is one letter to keep in step with the form, not two.
 */

import type {
  BusinessDetails,
  CompanyApplicant,
  CorporateUserDraft,
  EnrolledAccountSummary,
  EnrolmentApplication,
} from "@/lib/corporate-enrolment";

export interface RequestLetterData {
  reference: string;
  business: BusinessDetails;
  applicant: CompanyApplicant;
  accounts: EnrolledAccountSummary[];
  users: CorporateUserDraft[];
}

/** The letter's data from a saved request, for downloading it again from the emailed link. */
export function letterDataFrom(app: EnrolmentApplication): RequestLetterData {
  return {
    reference: app.reference,
    business: {
      kind: app.businessKind ?? "company",
      name: app.companyName,
      email: app.companyEmail ?? "",
      phone: app.companyPhone ?? "",
      secondaryPhone: "",
      // A saved request keeps the address as one line, so it goes in as the street alone.
      buildingNumber: "",
      street: app.companyAddress ?? "",
      postBox: "",
      postalCode: "",
      town: "",
      landmark: "",
      postalAddress: "",
      region: "",
      country: "",
    },
    applicant: app.applicant,
    accounts: app.accounts,
    users: app.users,
  };
}

/** Hands a generated file to the browser as a download. */
function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Downloads the letter as a Word document they can print, sign and upload. */
export async function downloadRequestLetter(data: RequestLetterData): Promise<void> {
  // Loaded on demand, so the Word library only reaches the browser when someone downloads the letter.
  const { buildRequestLetterDocx } = await import("./request-letter-docx");
  downloadBlob(await buildRequestLetterDocx(data), `GCB-internet-banking-request-${data.reference}.docx`);
}

/** The bank's own application form as a PDF, filled in from the same answers: for downloading, and for previewing. */
export async function requestFormBlob(data: RequestLetterData): Promise<Blob> {
  // Loaded on demand, so the PDF library only reaches the browser when someone opens or downloads the form.
  const { buildRequestFormPdf } = await import("./request-form-pdf");
  return buildRequestFormPdf(data);
}

/** Downloads the bank's own application form as a PDF, filled in from the same answers. */
export async function downloadRequestForm(data: RequestLetterData): Promise<void> {
  downloadBlob(await requestFormBlob(data), `GCB-internet-banking-form-${data.reference}.pdf`);
}
