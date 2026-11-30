/**
 * Demo data and helpers for business onboarding journeys:
 * - Invited business user activation (/business/register/invitation)
 * - The business door (/business/register). Companies and sole proprietors apply at /business/register/company
 *   (lib/corporate-enrolment.ts)
 */

export type BusinessUserRole = "Initiator" | "Reviewer" | "Authoriser";

export const BUSINESS_ROLE_LINE: Record<BusinessUserRole, string> = {
  Initiator: "You prepare payments. Someone else reviews and authorises them.",
  Reviewer: "You check payments, then pass them on or send them back.",
  Authoriser: "You give the final approval that sends a payment.",
};

export const BUSINESS_INVITE_DEMO = {
  companyName: "Adinkra Textiles Ltd",
  inviteeName: "Ransford Gyasi",
  role: "Initiator" as BusinessUserRole,
  /** From the signed request letter, or the mandate for a signatory. */
  dateOfBirthOnRecord: "1988-03-21",
  mobile: "+233244300411",
  actorId: "u-dual",
  accountIds: ["acc-001", "acc-002"],
};

export const INVITE_MAX_ATTEMPTS = 3;
