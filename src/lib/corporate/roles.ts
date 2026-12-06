/**
 * What each business user may do (RTM FR-COR-04, FR-COR-07; BRD v2 §17, BRL-03, BRL-04). A person has one role on
 * the company's record (`controls.ts`), and the role grants a set of capabilities. Screens ask for a capability
 * ("can this person initiate?"), never for a role name, so a role that combines others (the Super Admin) needs no
 * special cases.
 *
 *   Viewer       sees balances, statements, history and where payments are in approval
 *   Initiator    prepares payments within their limit; never approves (need not be on the mandate)
 *   Reviewer     checks a payment and passes it on, or sends it back with a comment (on the mandate)
 *   Authoriser   gives the final approval that releases it, with a one-time code (on the mandate)
 *   Super Admin  all of the above; holding both sides, their own payment leaves in one step with the code
 *   Administrator  option C's user administration, retiring with it (decision 2026-12-06); no payment role
 *
 * A sole proprietor has no company record: they initiate, and the code is the authorisation.
 */

import type { Actor, Role } from "../roles";
import { companyUserFor, type CompanyRole } from "./controls";

/** The approval step a person can take. */
export type ApprovalStepKind = "review" | "authorise";

export type Capability = "initiate" | "review" | "authorise" | "straight-through" | "manage-users";

const ROLE_CAPABILITIES: Record<CompanyRole, readonly Capability[]> = {
  Viewer: [],
  Initiator: ["initiate"],
  Reviewer: ["review"],
  Authoriser: ["authorise"],
  "Super Admin": ["initiate", "review", "authorise", "straight-through"],
  Administrator: ["manage-users"],
};

/** The company role a session role stands for, for a business user with no company record. */
const SESSION_ROLE: Partial<Record<Role, CompanyRole>> = {
  CORPORATE_VIEWER: "Viewer",
  CORPORATE_INITIATOR: "Initiator",
  CORPORATE_REVIEWER: "Reviewer",
  CORPORATE_AUTHORISER: "Authoriser",
  CORPORATE_SUPER_ADMIN: "Super Admin",
  CORPORATE_ADMIN: "Administrator",
};

const SOLE_PROPRIETOR: readonly Capability[] = ["initiate", "straight-through"];
const NONE: readonly Capability[] = [];

/**
 * The person's capabilities. The company record wins over the session role, so a change to someone's access shows
 * at once. A suspended person can do nothing.
 */
export function capabilitiesOf(actor: Pick<Actor, "id" | "role"> | null | undefined): readonly Capability[] {
  if (!actor) return NONE;
  if (actor.role === "SOLE_PROPRIETOR") return SOLE_PROPRIETOR;
  const user = companyUserFor(actor);
  if (user) return user.status === "Active" ? ROLE_CAPABILITIES[user.role] : NONE;
  const role = SESSION_ROLE[actor.role];
  return role ? ROLE_CAPABILITIES[role] : NONE;
}

export function can(actor: Pick<Actor, "id" | "role"> | null | undefined, capability: Capability): boolean {
  return capabilitiesOf(actor).includes(capability);
}

/** Who can start a payment: an Initiator, a Super Admin, or a sole proprietor. */
export function canInitiate(actor: Pick<Actor, "id" | "role"> | null | undefined): boolean {
  return can(actor, "initiate");
}

/** The approval steps this person can take, in the order a payment meets them. */
export function approvalStepsFor(actor: Pick<Actor, "id" | "role"> | null | undefined): ApprovalStepKind[] {
  const steps: ApprovalStepKind[] = [];
  if (can(actor, "review")) steps.push("review");
  if (can(actor, "authorise")) steps.push("authorise");
  return steps;
}

/** Approvals nav and the home queue are for people who review or authorise. */
export function isApprover(actor: Pick<Actor, "id" | "role"> | null | undefined): boolean {
  return approvalStepsFor(actor).length > 0;
}

/** Option C's Administration, until the read-only Company page replaces it. */
export function canManageUsers(actor: Pick<Actor, "id" | "role"> | null | undefined): boolean {
  return can(actor, "manage-users");
}

/**
 * A sole proprietor is the business's only user, so there is no one else to approve their payments: the
 * one-time code is the authorisation, and no company limits apply (designer decision 2026-10-20).
 */
export function paysWithoutApproval(role: Role): boolean {
  return role === "SOLE_PROPRIETOR";
}
