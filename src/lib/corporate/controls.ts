/**
 * The company's control model (BRD v2 BRL-03 to BRL-10, UAR-03 to UAR-05): who may do what, up to how much,
 * on which accounts, and which approval steps a payment passes before it leaves.
 *
 * Who changes it (designer, 2026-12-07; RTM FR-ADM-01): GCB staff, in the bank's own system. The company doesn't
 * administer its own users: people, roles, limits, accounts and the mandate are all set and changed at the bank.
 * Authorisers must be on the mandate (BRL-03).
 *
 * One table per company so every screen reads the same facts: the payment form checks the initiator's limit, the
 * queue shows each person only what they may act on, and the account lists show only the accounts a person may see.
 */

import { useSyncExternalStore } from "react";
import { DEFAULT_USER_LIMIT } from "../corporate-enrolment";
import { roundMoney, sumMoney } from "../money";
import type { Actor } from "../roles";
import type { ApprovalStepKind } from "./roles";

/** The bank's roles (FR-COR-04, no Reviewer). What each may do is in `roles.ts`. */
export type CompanyRole = "Viewer" | "Initiator" | "Authoriser" | "Super Admin";

/** Payment roles carry a limit; Viewers don't take part in payments. */
export function roleHasLimit(role: CompanyRole): boolean {
  return role === "Initiator" || role === "Authoriser" || role === "Super Admin";
}

export interface CompanyUser {
  id: string;
  /** The demo persona this person signs in as, where there is one. */
  actorId?: string;
  name: string;
  email: string;
  designation: string;
  role: CompanyRole;
  /** Named on the account mandate. Authorisers must be (BRL-03). */
  onMandate: boolean;
  /**
   * The most this person may act on in one payment, in GHS: initiate (Initiator) or release (Authoriser,
   * Super Admin). Left out when the bank set none: `limitOf` then gives the default, GHS 10,000
   * (RTM FR-COR-08, `DEFAULT_USER_LIMIT`, the same one the enrolment form uses). Viewers hold no
   * payment limit.
   */
  limit?: number;
  /** The accounts this person can see and act on (UAR-05). */
  accountIds: string[];
  status: "Active" | "Suspended";
}

/** Adinkra Textiles, the demo company. */
export const COMPANY_USERS: CompanyUser[] = [
  {
    id: "cu-ransford",
    actorId: "u-dual",
    name: "Ransford Gyasi",
    email: "ransford.gyasi@adinkratextiles.com",
    designation: "Executive Director",
    role: "Initiator",
    onMandate: true,
    limit: 1_000_000,
    accountIds: ["acc-001", "acc-002", "acc-adk-kum", "acc-adk-sun", "acc-adk-tak"],
    status: "Active",
  },
  {
    id: "cu-esther",
    actorId: "u-approver",
    name: "Esther Appiah",
    email: "esther.appiah@adinkratextiles.com",
    designation: "Finance Director",
    role: "Authoriser",
    onMandate: true,
    limit: 500_000,
    accountIds: ["acc-001", "acc-002", "acc-adk-kum", "acc-adk-sun", "acc-adk-tak"],
    status: "Active",
  },
  {
    id: "cu-yaw",
    actorId: "u-superadmin",
    name: "Yaw Oppong",
    email: "yaw.oppong@adinkratextiles.com",
    designation: "Managing Director",
    role: "Super Admin",
    onMandate: true,
    limit: 1_000_000,
    accountIds: ["acc-001", "acc-002", "acc-adk-kum", "acc-adk-sun", "acc-adk-tak"],
    status: "Active",
  },
  {
    id: "cu-efua",
    actorId: "u-viewer",
    name: "Efua Ansah",
    email: "efua.ansah@adinkratextiles.com",
    designation: "Internal Auditor",
    role: "Viewer",
    onMandate: false,
    // Sees two of the five accounts: per-user visibility (FR-COR-10, UAR-05).
    accountIds: ["acc-001", "acc-002"],
    status: "Active",
  },
  {
    id: "cu-adjoa",
    name: "Adjoa Frimpong",
    email: "adjoa.frimpong@adinkratextiles.com",
    designation: "Accounts Officer",
    role: "Initiator",
    onMandate: false,
    limit: 50_000,
    accountIds: ["acc-002"],
    status: "Suspended",
  },
];

/** The most the company can release in one day across all its accounts (BRL-08). A placeholder. */
export const COMPANY_DAILY_LIMIT = 2_000_000;

/**
 * The most that can leave one account in a day, where the bank set one (BRL-08, FR-COR-08). An account without one
 * is held only to the company's limit. Cedi accounts only, like the other limits. Placeholders.
 */
export const ACCOUNT_DAILY_LIMITS: Record<string, number> = {
  "acc-001": 1_500_000,
  "acc-002": 500_000,
};

export function findCompanyUser(id: string): CompanyUser | undefined {
  return COMPANY_USERS.find((u) => u.id === id);
}

export function companyUserFor(actor: Pick<Actor, "id"> | null | undefined): CompanyUser | undefined {
  if (!actor) return undefined;
  return COMPANY_USERS.find((u) => u.actorId === actor.id);
}

/** The role a person holds at the company, as they'd say it ("Initiator"). A sole proprietor is not a company user. */
export function companyRoleLabel(actor: Pick<Actor, "id" | "role"> | null | undefined): string | undefined {
  if (!actor) return undefined;
  return companyUserFor(actor)?.role ?? (actor.role === "SOLE_PROPRIETOR" ? "Sole Proprietor" : undefined);
}

/** The person's limit for one payment: what the bank set, or the default. Zero for a role without one. */
export function limitOf(user: CompanyUser): number {
  return roleHasLimit(user.role) ? (user.limit ?? DEFAULT_USER_LIMIT) : 0;
}

/** The logged-in person's limit for one payment. Undefined for someone the company limits don't cover (a sole proprietor). */
export function paymentLimitFor(actor: Pick<Actor, "id"> | null | undefined): number | undefined {
  const user = companyUserFor(actor);
  return user && roleHasLimit(user.role) ? limitOf(user) : undefined;
}

/** The named people who can take each approval step, ordered as the mandate requires. */
export interface ApprovalPathStep {
  kind: ApprovalStepKind;
  assignedTo?: string;
}

/**
 * The payment path uses up to two different active signatories. The initiator cannot approve their own payment;
 * each new step is assigned to a specific person so the trail and queue agree about who acts next.
 */
export function approvalPath(submittedBy?: string): ApprovalPathStep[] {
  const authorisers = COMPANY_USERS.filter(
    (user) =>
      user.status === "Active" &&
      user.onMandate &&
      (user.role === "Authoriser" || user.role === "Super Admin") &&
      user.name !== submittedBy,
  ).slice(0, 2);
  return (authorisers.length ? authorisers : [undefined]).map((user) => ({ kind: "authorise", assignedTo: user?.name }));
}

/** The customer-facing summary of the configured authorisation path. */
export function describePath(steps: Array<ApprovalStepKind | ApprovalPathStep>): string {
  const count = steps.length;
  return count > 1 ? `${count} Authorisers` : "an Authoriser";
}

/**
 * Whether this person may see an account. People without a company record (a sole proprietor, the bank's staff)
 * see every account of the business they are in.
 */
export function canSeeAccount(actor: Pick<Actor, "id"> | null | undefined, accountId: string): boolean {
  const user = companyUserFor(actor);
  return !user || user.accountIds.includes(accountId);
}

/* ── Released today (the company's and each account's daily limit) ─────────── */

const released: { amount: number; accountId?: string }[] = [];

/** What has been released today, from authorised payments in this session: the company's, or one account's. */
export function releasedToday(accountId?: string): number {
  return sumMoney(released.filter((r) => !accountId || r.accountId === accountId).map((r) => r.amount));
}

export function recordRelease(amount: number, accountId?: string): void {
  released.push({ amount: roundMoney(amount), accountId });
}

/** Which daily limit is the tighter one for a payment from this account. */
export type DailyLimitScope = "company" | "account";

/**
 * How much more can be released today, from this account if one is given: the smaller of the company's room and
 * the account's, and which of the two it is.
 */
export function dailyRoom(accountId?: string): { room: number; scope: DailyLimitScope } {
  const company = roundMoney(COMPANY_DAILY_LIMIT - releasedToday());
  const cap = accountId ? ACCOUNT_DAILY_LIMITS[accountId] : undefined;
  if (cap === undefined) return { room: company, scope: "company" };
  const account = roundMoney(cap - releasedToday(accountId));
  return account < company ? { room: account, scope: "account" } : { room: company, scope: "company" };
}

export function dailyRoomLeft(accountId?: string): number {
  return dailyRoom(accountId).room;
}

/* A small change feed, so the approval screens re-render when the queue changes. */
let version = 0;
const listeners = new Set<() => void>();

function changed() {
  version += 1;
  listeners.forEach((l) => l());
}

/**
 * Tell every reader that the approval queue moved (a payment submitted, passed on, authorised or sent back), so the
 * sidebar's Tasks count, the home strip and the Tasks page settle at once. The queue lives in `payments.ts`; it
 * shares this feed so one hook (`useControlsVersion`) covers both.
 */
export function queueChanged(): void {
  changed();
}

/** Re-renders the caller whenever the approval queue changes. */
export function useControlsVersion(): number {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    () => version,
    () => version,
  );
}
