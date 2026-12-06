/**
 * Actor model — Screen Consolidation v2, section 12.
 *
 * Section 12.1: two firewalled shells sharing only Login (S01) and MFA (S02).
 * A single identity can never hold both a customer profile and an internal
 * operations role (BRD ADM-2, ADM-16, NFR-03), so `shell` is a property of the
 * actor, not a runtime toggle.
 */

export type Shell = "customer" | "admin";

export type Role =
  // Customer / Corporate shell
  | "RETAIL_CUSTOMER"
  | "SOLE_PROPRIETOR"
  | "CORPORATE_INITIATOR"
  | "CORPORATE_REVIEWER"
  | "CORPORATE_AUTHORISER"
  | "CORPORATE_ADMIN"
  | "CORPORATE_VIEWER"
  | "CORPORATE_SUPER_ADMIN"
  // Admin Portal shell — internal staff only
  | "TRADE_OFFICER"
  | "OPERATIONS_USER"
  | "RELATIONSHIP_MANAGER"
  | "BANK_ADMIN";

/** Banking relationship a customer identity holds (section 12.2). */
export type ProfileKind = "RETAIL" | "CORPORATE";

export interface Profile {
  id: string;
  kind: ProfileKind;
  name: string;
  /** Masked primary identifier shown in the switcher. */
  reference: string;
}

export interface Actor {
  id: string;
  name: string;
  email: string;
  /** Registered mobile, local form ("0241234567"). It is the login ID. */
  phone: string;
  role: Role;
  shell: Shell;
  /**
   * Banking relationships this identity holds. Section 12.4: Profile Selection
   * (S03) is only shown when the identity holds 2+ relationships. Internal
   * staff hold none — they never see the switcher (section 12.2).
   */
  profiles: Profile[];
  /** Trade eligibility gates the Trade nav item for retail (section 12.4). */
  tradeEligible: boolean;
}

export const ROLE_LABEL: Record<Role, string> = {
  RETAIL_CUSTOMER: "Retail Customer",
  SOLE_PROPRIETOR: "Sole Proprietor",
  CORPORATE_INITIATOR: "Initiator",
  CORPORATE_REVIEWER: "Reviewer",
  CORPORATE_AUTHORISER: "Authoriser",
  CORPORATE_ADMIN: "Corporate Admin",
  CORPORATE_VIEWER: "Viewer",
  CORPORATE_SUPER_ADMIN: "Super Admin",
  TRADE_OFFICER: "Trade Officer",
  OPERATIONS_USER: "Operations User",
  RELATIONSHIP_MANAGER: "Relationship Manager",
  BANK_ADMIN: "Bank Admin",
};

export const SHELL_OF_ROLE: Record<Role, Shell> = {
  RETAIL_CUSTOMER: "customer",
  SOLE_PROPRIETOR: "customer",
  CORPORATE_INITIATOR: "customer",
  CORPORATE_REVIEWER: "customer",
  CORPORATE_AUTHORISER: "customer",
  CORPORATE_ADMIN: "customer",
  CORPORATE_VIEWER: "customer",
  CORPORATE_SUPER_ADMIN: "customer",
  TRADE_OFFICER: "admin",
  OPERATIONS_USER: "admin",
  RELATIONSHIP_MANAGER: "admin",
  BANK_ADMIN: "admin",
};

export function isInternalStaff(role: Role): boolean {
  return SHELL_OF_ROLE[role] === "admin";
}

export function isCorporateAdmin(role: Role): boolean {
  return role === "CORPORATE_ADMIN";
}
