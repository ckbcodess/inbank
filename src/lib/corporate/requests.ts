/**
 * Business requests: the company asking the bank to change how its internet banking is set up (limits, people, roles,
 * accounts, contact details). The company doesn't manage its own users (`roles.ts`), so this is the one way to ask.
 *
 * A request goes through the same maker-checker as a payment, then to the bank:
 *   0  Submitted                 waiting for an Authoriser at the company (it shows in their Tasks)
 *   1  Approved by your company  on its way to the bank
 *   2  With the bank
 *   3  Completed                 the bank has made the change
 * Either the company's Authoriser or the bank can send it back with a reason, and the person who raised it can edit
 * and send it again. Someone who holds both sides (a Super Admin, a sole proprietor) is approved at once, as a new
 * beneficiary is. The bank's side is not built (the prototype has no staff queue for these), so nothing moves past 1
 * by itself; the seeded ones show the later stages.
 *
 * Every request carries a signed letter, except "Other", where it is optional. Mock data, in memory.
 */

import type { Actor } from "../roles";
import { queueChanged } from "./controls";
import { can } from "./roles";

export type RequestCategory = "limit" | "user" | "role" | "account" | "contact" | "other";

export interface RequestCategoryInfo {
  id: RequestCategory;
  name: string;
  description: string;
  /** The choice inside a category that changes its fields (add or deactivate), where there is one. */
  kinds?: readonly string[];
}

export const REQUEST_CATEGORIES: readonly RequestCategoryInfo[] = [
  { id: "limit", name: "Limit Enhancement", description: "Raise what someone can send" },
  {
    id: "user",
    name: "Add or Deactivate a User",
    description: "Bring someone on, or switch them off",
    kinds: ["Add", "Deactivate"],
  },
  { id: "role", name: "Role Change", description: "Move someone between Initiator, Authoriser and Viewer" },
  {
    id: "account",
    name: "Add or Remove an Account",
    description: "Change which accounts the business can use",
    kinds: ["Add", "Remove"],
  },
  {
    id: "contact",
    name: "Email or Phone Change",
    description: "Update how someone is reached",
    kinds: ["Email", "Phone"],
  },
  { id: "other", name: "Other", description: "Anything else, with a note" },
] as const;

export const REQUEST_STAGES = ["Submitted", "Approved by your company", "With the bank", "Completed"] as const;

export interface RequestFile {
  name: string;
  size: string;
}

export interface BusinessRequest {
  id: string;
  reference: string;
  category: RequestCategory;
  kind: string;
  /** "Limit Enhancement", "Add a User": the row's name. */
  title: string;
  /** What it asks for, in one line: "Yaw Darko · Daily limit to GHS 50,000.00". */
  summary: string;
  /** The same, as label and value rows, for the review and the detail. */
  details: { label: string; value: string }[];
  letter?: RequestFile;
  extras: RequestFile[];
  raisedBy: string;
  /** "2026-12-18 09:14" */
  raisedAt: string;
  stage: 0 | 1 | 2 | 3;
  returned?: { by: string; reason: string; at: string };
  approvedBy?: string;
}

export interface NewRequestInput {
  category: RequestCategory;
  kind: string;
  details: { label: string; value: string }[];
  summary: string;
  letter?: RequestFile;
  extras: RequestFile[];
}

const nowStamp = () => new Date().toISOString().slice(0, 16).replace("T", " ");

export function requestTitle(category: RequestCategory, kind: string): string {
  switch (category) {
    case "limit":
      return "Limit Enhancement";
    case "user":
      return kind === "Add" ? "Add a User" : kind === "Deactivate" ? "Deactivate a User" : "Add or Deactivate a User";
    case "role":
      return "Role Change";
    case "account":
      return kind === "Add" ? "Add an Account" : kind === "Remove" ? "Remove an Account" : "Add or Remove an Account";
    case "contact":
      return kind === "Email" ? "Email Change" : kind === "Phone" ? "Phone Change" : "Email or Phone Change";
    default:
      return "Other Request";
  }
}

const requests: BusinessRequest[] = [
  {
    id: "req-0912",
    reference: "REQ-2026-0912",
    category: "limit",
    kind: "",
    title: "Limit Enhancement",
    summary: "Yaw Darko · Daily limit to GHS 50,000.00",
    details: [
      { label: "User", value: "Yaw Darko" },
      { label: "Limit Type", value: "Daily" },
      { label: "New Limit", value: "GHS 50,000.00" },
    ],
    letter: { name: "Letter-of-request-limit.pdf", size: "212 KB" },
    extras: [],
    raisedBy: "Adwoa Mensah",
    raisedAt: "2026-12-18 09:14",
    stage: 0,
  },
  {
    id: "req-0897",
    reference: "REQ-2026-0897",
    category: "user",
    kind: "Add",
    title: "Add a User",
    summary: "Efua Quaye as Initiator",
    details: [
      { label: "Full Name", value: "Efua Quaye" },
      { label: "Email Address", value: "efua.quaye@adinkratextiles.com" },
      { label: "Role", value: "Initiator" },
    ],
    letter: { name: "Letter-of-request-user.pdf", size: "198 KB" },
    extras: [],
    raisedBy: "Adwoa Mensah",
    raisedAt: "2026-12-14 15:02",
    stage: 2,
    approvedBy: "Kofi Boateng",
  },
  {
    id: "req-0861",
    reference: "REQ-2026-0861",
    category: "role",
    kind: "",
    title: "Role Change",
    summary: "Esi Owusu to Initiator",
    details: [
      { label: "User", value: "Esi Owusu" },
      { label: "New Role", value: "Initiator" },
    ],
    letter: { name: "Letter-of-request-role.pdf", size: "187 KB" },
    extras: [],
    raisedBy: "Kofi Boateng",
    raisedAt: "2026-12-04 11:40",
    stage: 3,
    approvedBy: "Adwoa Mensah",
  },
  {
    id: "req-0850",
    reference: "REQ-2026-0850",
    category: "account",
    kind: "Remove",
    title: "Remove an Account",
    summary: "Adinkra Textiles USD",
    details: [{ label: "Account", value: "Adinkra Textiles USD" }],
    letter: { name: "Letter-of-request-account.pdf", size: "205 KB" },
    extras: [],
    raisedBy: "Adwoa Mensah",
    raisedAt: "2026-12-02 10:05",
    stage: 1,
    approvedBy: "Kofi Boateng",
    returned: {
      by: "the bank",
      reason: "The signature on the letter does not match the mandate. Please sign it again.",
      at: "2026-12-03 09:30",
    },
  },
];

let seq = 913;

export function listRequests(): BusinessRequest[] {
  return [...requests].sort((a, b) => (a.reference < b.reference ? 1 : -1));
}

export function findRequest(id: string): BusinessRequest | undefined {
  return requests.find((r) => r.id === id);
}

/** Requests waiting for this person to approve: not their own, and not already returned. */
export function requestsAwaiting(actor: Actor | null | undefined): BusinessRequest[] {
  if (!actor || !can(actor, "authorise")) return [];
  return requests.filter((r) => r.stage === 0 && !r.returned && r.raisedBy !== actor.name);
}

/** Requests this person raised, newest first. */
export function requestsRaisedBy(actor: Actor | null | undefined): BusinessRequest[] {
  if (!actor) return [];
  return listRequests().filter((r) => r.raisedBy === actor.name);
}

export function raiseRequest(input: NewRequestInput, actor: Actor): BusinessRequest {
  const number = seq++;
  const straight = can(actor, "straight-through");
  const request: BusinessRequest = {
    id: `req-${number}`,
    reference: `REQ-2026-${String(number).padStart(4, "0")}`,
    category: input.category,
    kind: input.kind,
    title: requestTitle(input.category, input.kind),
    summary: input.summary,
    details: input.details,
    letter: input.letter,
    extras: input.extras,
    raisedBy: actor.name,
    raisedAt: nowStamp(),
    stage: straight ? 1 : 0,
    approvedBy: straight ? actor.name : undefined,
  };
  requests.push(request);
  queueChanged();
  return request;
}

export function approveRequest(id: string, by: string): void {
  const r = findRequest(id);
  if (!r || r.stage !== 0 || r.returned) return;
  r.stage = 1;
  r.approvedBy = by;
  queueChanged();
}

/** Sent back by the company's Authoriser, with a reason. The person who raised it can edit and send it again. */
export function returnRequest(id: string, by: string, reason: string): void {
  const r = findRequest(id);
  if (!r || r.stage !== 0 || r.returned) return;
  r.returned = { by, reason, at: nowStamp() };
  queueChanged();
}

/** Sent again after a return: back to the start, for the company's Authoriser. */
export function resubmitRequest(id: string): void {
  const r = findRequest(id);
  if (!r || !r.returned) return;
  r.returned = undefined;
  r.stage = 0;
  r.approvedBy = undefined;
  r.raisedAt = nowStamp();
  queueChanged();
}

/** Taken back before anyone has approved it. */
export function withdrawRequest(id: string): void {
  const i = requests.findIndex((r) => r.id === id && r.stage === 0);
  if (i < 0) return;
  requests.splice(i, 1);
  queueChanged();
}

/** The badge on a request: what to say, and how loudly. Amber when it needs someone, never red. */
export function requestStatus(
  r: BusinessRequest,
  actor: Actor | null | undefined,
): { text: string; tone: "warning" | "success" | "secondary" } {
  if (r.returned) return { text: "Returned", tone: "warning" };
  if (r.stage === 0) {
    const decides = !!actor && can(actor, "authorise") && r.raisedBy !== actor.name;
    return decides ? { text: "Needs Your Approval", tone: "warning" } : { text: "Pending", tone: "warning" };
  }
  if (r.stage === 1) return { text: "Going to the Bank", tone: "secondary" };
  if (r.stage === 2) return { text: "With the Bank", tone: "secondary" };
  return { text: "Completed", tone: "success" };
}
