import type { Actor } from "./roles";

/**
 * Launch switches. Local development (`npm run dev`) keeps everything open.
 * In a production build the admin doors stay closed until their env var is "true"
 * on the host. Retail and business login are always open. Onboarding is never gated.
 */
const isDev = process.env.NODE_ENV !== "production";

/** Hide retail on production and main-branch previews; keep it available locally and on feature-branch previews. */
export const RETAIL_SIDE_OPEN =
  isDev || (process.env.VERCEL_ENV === "preview" && process.env.VERCEL_GIT_COMMIT_REF !== "main");

/** Whether retail options appear in the banking and login switchers. */
export const RETAIL_SWITCHER_OPEN = RETAIL_SIDE_OPEN;

/** Business login (the business door and any business credentials). Open everywhere, production too (designer, 2026-11-27). */
export const BUSINESS_SIGN_IN_OPEN = true;

/** Bank staff login (the admin portal). Closed in production. */
export const ADMIN_SIGN_IN_OPEN = isDev || process.env.NEXT_PUBLIC_ADMIN_SIGN_IN_OPEN === "true";

/** The bank's internal enrolment review portal (`/admin/enrolments`). Closed in production. */
export const ENROLMENT_PORTAL_OPEN = isDev || process.env.NEXT_PUBLIC_ENROLMENT_PORTAL_OPEN === "true";

/** Whether this person's kind of login is open. Retail is always open. */
export function signInOpenFor(actor: Actor): boolean {
  if (actor.shell === "admin") return ADMIN_SIGN_IN_OPEN;
  if (actor.role.startsWith("CORPORATE_") || actor.role === "SOLE_PROPRIETOR") return BUSINESS_SIGN_IN_OPEN;
  return true;
}

/** Business scheduled payments (the standing orders routes). Open again, as on personal banking (designer, 2026-12-09). */
export const STANDING_ORDERS_OPEN: boolean = true;

/** Business trade finance requests and their tasks. Shown again on the sidebar (designer, 2026-12-09). */
export const TRADE_FINANCE_OPEN: boolean = true;
