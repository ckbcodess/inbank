/**
 * Activation — the one auth flow behind first-time enrolment (section 12.1).
 *
 * The mobile onboarding flow this is derived from runs 12–15 screens because it
 * is an *account-opening* flow: it proves identity from scratch (Ghana Card
 * capture, selfie match, liveness) before it can open an account.
 *
 * Internet banking has a different premise — the person is already a customer,
 * and their identity was proven at account opening. Re-running KYC in a browser
 * asks them to prove it twice, on the device worst suited to it. So activation
 * proves *possession*, not identity:
 *
 *   identify → verify (OTP to the registered channel) → set up login → done
 *
 * Everything the mobile flow collects that is not required to open a session —
 * default account, referral code, transaction PIN, card/wallet linking — moves
 * into the app, behind a dismissible strip on the overview.
 *
 * Business users activate separately at /business/register/invitation after being set up by the bank.




 */

import { ACTORS } from "./mock-data";
import type { Actor } from "./roles";
import { maskEmail, maskMobile } from "./auth-shared";

export {
  maskEmail,
  maskMobile,
  PASSWORD_RULES,
  passwordMeetsRules,
  APPROVAL_OPTIONS,
} from "./auth-shared";
export type { PasswordRule, ApprovalMethod, ApprovalOption } from "./auth-shared";

/* ── Flow model ────────────────────────────────────────────────────────────── */

export type ActivationMode = "retail";

export type ActivationStep = "identify" | "verify" | "setup" | "done";

/**
 * Variants are the branches *within* a step. Kept separate from the step so the
 * dev switcher can address every reachable combination without the flow needing
 * a state per screen.
 */
export type ActivationVariant =
  | "default"
  | "matched"
  | "notFound"
  | "alreadyActive"
  | "codeError"
  | "codeLocked";


export interface ActivationScenario {
  id: string;
  label: string;
  mode: ActivationMode;
  step: ActivationStep;
  variant: ActivationVariant;
}

/**
 * Every reachable instance of the flow, in walk-through order. This is what the
 * Dev Mode switcher lists — picking one jumps straight to that screen so the
 * whole flow can be reviewed without typing through it.
 */
export const ACTIVATION_SCENARIOS: readonly ActivationScenario[] = [
  { id: "retail-identify", label: "Retail · Find account", mode: "retail", step: "identify", variant: "default" },
  { id: "retail-not-found", label: "Retail · No match", mode: "retail", step: "identify", variant: "notFound" },
  { id: "retail-matched", label: "Retail · Match found", mode: "retail", step: "identify", variant: "matched" },
  { id: "retail-already-active", label: "Retail · Already active", mode: "retail", step: "identify", variant: "alreadyActive" },
  { id: "retail-verify", label: "Retail · Enter code", mode: "retail", step: "verify", variant: "default" },
  { id: "retail-code-error", label: "Retail · Code rejected", mode: "retail", step: "verify", variant: "codeError" },
  { id: "retail-code-locked", label: "Retail · Attempts used up", mode: "retail", step: "verify", variant: "codeLocked" },
  { id: "retail-setup", label: "Retail · Set up login", mode: "retail", step: "setup", variant: "default" },
  { id: "retail-done", label: "Retail · Activated", mode: "retail", step: "done", variant: "default" },





];

export const ACTIVATION_SCENARIO_LABELS: Record<string, string> = Object.fromEntries(
  ACTIVATION_SCENARIOS.map((s) => [s.id, s.label]),
);

export const ACTIVATION_SCENARIO_IDS = ACTIVATION_SCENARIOS.map((s) => s.id);

export function findScenario(id: string): ActivationScenario | undefined {
  return ACTIVATION_SCENARIOS.find((s) => s.id === id);
}

/**
 * Resolves the current position back to a scenario id so the switcher's tick
 * follows real navigation, not just the last thing picked from the dropdown.
 */
export function scenarioIdFor(
  mode: ActivationMode,
  step: ActivationStep,
  variant: ActivationVariant,
): string {
  const exact = ACTIVATION_SCENARIOS.find(
    (s) => s.mode === mode && s.step === step && s.variant === variant,
  );
  if (exact) return exact.id;

  // A variant that has no entry of its own (e.g. "matched" carried into a later
  // step) still belongs to that step's default screen.
  const fallback = ACTIVATION_SCENARIOS.find(
    (s) => s.mode === mode && s.step === step && s.variant === "default",
  );
  return fallback?.id ?? ACTIVATION_SCENARIOS[0].id;
}

/* ── Identity lookup & Personas ───────────────────────────────────────────── */

export interface DiscoveredAccount {
  id: string;
  name: string;
  number: string;
  type: "Current" | "Savings" | "Foreign Currency";
  currency: string;
  balance: number;
  isJoint?: boolean;
  jointHolders?: string[];
  mandate?: string;
  isPrimaryDefault?: boolean;
}

export interface ActivationPersonaConfig {
  id: "single" | "multi" | "joint" | "mobile_sync" | "diaspora";
  name: string;
  tag: string;
  description: string;
  ghanaCard: string;
  holderName: string;
  phone: string;
  email: string;
  actorId: string;
  accounts: DiscoveredAccount[];
  isJoint?: boolean;
  jointMandate?: string;
  jointHolders?: string[];
  coSignatoryPhone?: string;
  mobileAppLinked?: boolean;
}

export const ACTIVATION_PERSONAS: Record<
  "single" | "multi" | "joint" | "mobile_sync",
  ActivationPersonaConfig
> = {
  multi: {
    id: "multi",
    name: "Samuel Quartey",
    tag: "Multi-Account Holder",
    description: "Customer with Personal, Joint, and Savings accounts — selects primary account",
    ghanaCard: "GHA-998877665-1",
    holderName: "Samuel Quartey",
    phone: "+233 24 555 9812",
    email: "samuel.quartey@example.com",
    actorId: "u-joint",
    accounts: [
      {
        id: "acc-current-1",
        name: "Current Account",
        number: "1001482145610",
        type: "Current",
        currency: "GHS",
        balance: 42300.0,
        isPrimaryDefault: true,
      },
      {
        id: "acc-joint-1",
        name: "Joint Savings Account",
        number: "3300884499220",
        type: "Savings",
        currency: "GHS",
        balance: 245800.0,
        isJoint: true,
        jointHolders: ["Samuel Quartey", "Esther Appiah"],
        mandate: "Both to sign (2 of 2)",
      },
      {
        id: "acc-savings-2",
        name: "Savings Account",
        number: "3300112255660",
        type: "Savings",
        currency: "GHS",
        balance: 128450.0,
      },
      {
        id: "acc-fx-1",
        name: "Foreign Currency Account",
        number: "7700994410920",
        type: "Foreign Currency",
        currency: "USD",
        balance: 14250.0,
      },
    ],
  },
  single: {
    id: "single",
    name: "Ransford Gyasi",
    tag: "Single Account",
    description: "Existing retail customer with one savings account",
    ghanaCard: "GHA-012345678-9",
    holderName: "Ransford Gyasi",
    phone: "+233 24 123 4567",
    email: "ransford.gyasi@example.com",
    actorId: "u-retail",
    accounts: [
      {
        id: "acc-savings-1",
        name: "Savings Account",
        number: "3300112255660",
        type: "Savings",
        currency: "GHS",
        balance: 128450.0,
        isPrimaryDefault: true,
      },
    ],
  },
  joint: {
    id: "joint",
    name: "Samuel Quartey",
    tag: "Multi-Account (with Joint)",
    description: "Customer with Personal and Joint accounts",
    ghanaCard: "GHA-998877665-1",
    holderName: "Samuel Quartey",
    phone: "+233 24 555 9812",
    email: "samuel.quartey@example.com",
    actorId: "u-joint",
    accounts: [
      {
        id: "acc-current-1",
        name: "Current Account",
        number: "1001482145610",
        type: "Current",
        currency: "GHS",
        balance: 42300.0,
        isPrimaryDefault: true,
      },
      {
        id: "acc-joint-1",
        name: "Joint Savings Account",
        number: "3300884499220",
        type: "Savings",
        currency: "GHS",
        balance: 245800.0,
        isJoint: true,
        jointHolders: ["Samuel Quartey", "Esther Appiah"],
        mandate: "Both to sign (2 of 2)",
      },
    ],
  },
  mobile_sync: {
    id: "mobile_sync",
    name: "Abena Osei",
    tag: "Mobile App Sync",
    description: "Existing GCB Mobile app user activating Web Banking",
    ghanaCard: "GHA-554433221-0",
    holderName: "Abena Osei",
    phone: "+233 24 888 2234",
    email: "abena.osei@example.com",
    actorId: "u-abena",
    mobileAppLinked: true,
    accounts: [
      {
        id: "acc-mobile-1",
        name: "Current Account",
        number: "1001482148210",
        type: "Current",
        currency: "GHS",
        balance: 18200.0,
        isPrimaryDefault: true,
      },
      {
        id: "acc-mobile-2",
        name: "Savings Account",
        number: "3300445590120",
        type: "Savings",
        currency: "GHS",
        balance: 5400.0,
      },
    ],
  },
};

/**
 * A customer whose account was opened with a passport (Link2Home and similar, usually living abroad). They have
 * no Ghana Card, so they activate through the identity partner (`lib/identity-partner.ts`), which reads the passport
 * and sends its number back. `ghanaCard` is empty on purpose.
 */
export const PASSPORT_PERSONA: ActivationPersonaConfig & { passport: string } = {
  id: "diaspora",
  name: "Ishmael Gyan",
  tag: "Passport Account",
  description: "Account opened abroad with a passport; no Ghana Card",
  ghanaCard: "",
  passport: "G4821567",
  holderName: "Ishmael Gyan",
  phone: "+44 7700 900123",
  email: "ishmael.gyan@example.com",
  actorId: "u-single",
  accounts: [
    {
      id: "acc-diaspora-1",
      name: "Savings Account",
      number: "3300771288120",
      type: "Savings",
      currency: "GHS",
      balance: 36800.0,
      isPrimaryDefault: true,
    },
  ],
};

/** The account opened with this passport, if any. Only the demo persona's passport matches. */
export function getPersonaByPassport(passport: string): ActivationPersonaConfig | null {
  return passport.trim().toUpperCase() === PASSPORT_PERSONA.passport ? PASSPORT_PERSONA : null;
}

export function getPersonaByGhanaCard(card: string): ActivationPersonaConfig {
  const norm = card.trim().toUpperCase();
  if (norm.includes("554433221") || norm.includes("MOBILE")) return ACTIVATION_PERSONAS.mobile_sync;
  if (norm.includes("012345678") || norm.includes("SINGLE")) return ACTIVATION_PERSONAS.single;
  return ACTIVATION_PERSONAS.multi;
}

export interface ActivationMatch {
  actor: Actor;
  maskedMobile: string;
  maskedEmail: string;
  accountLabel: string;
  alreadyEnrolled: boolean;
  persona?: ActivationPersonaConfig;
}

export interface DemoIdentifier {
  value: string;
  outcome: string;
  alreadyEnrolled: boolean;
  personaKey?: "single" | "multi" | "joint" | "mobile_sync";
}

export const DEMO_IDENTIFIERS: readonly DemoIdentifier[] = [
  { value: "GHA-012345678-9", outcome: "Single Account · Ransford Gyasi", alreadyEnrolled: false, personaKey: "single" },
  { value: "GHA-998877665-1", outcome: "Multi-Account · Kwame Boateng (Pick Primary)", alreadyEnrolled: false, personaKey: "multi" },
  { value: "GHA-001234567-9", outcome: "Joint Account · Samuel Quartey & Esther Appiah", alreadyEnrolled: false, personaKey: "joint" },
  { value: "GHA-554433221-0", outcome: "Mobile Sync · Abena Osei", alreadyEnrolled: false, personaKey: "mobile_sync" },
  { value: "3300112255660", outcome: "Already activated", alreadyEnrolled: true },
];

export const DEMO_MOBILE = "+233241234567";

export function matchIdentity(identifier: string, mobile: string): ActivationMatch | null {
  const id = identifier.trim().replace(/\s+/g, "").toUpperCase();
  const known = DEMO_IDENTIFIERS.find((d) => d.value.replace(/\s+/g, "").toUpperCase() === id);
  const mobileDigits = mobile.replace(/\D/g, "");
  const mobileMatches = mobileDigits.length >= 9 && DEMO_MOBILE.endsWith(mobileDigits.slice(-9));

  if (!known || !mobileMatches) return null;

  const persona = known.personaKey ? ACTIVATION_PERSONAS[known.personaKey] : ACTIVATION_PERSONAS.single;
  const actor = ACTORS.find((a) => a.id === persona.actorId) || ACTORS[0];

  return {
    actor,
    maskedMobile: maskMobile(persona.phone),
    maskedEmail: maskEmail(persona.email),
    accountLabel: persona.accounts[0] ? `${persona.accounts[0].name} ···· ${persona.accounts[0].number.slice(-4)}` : "Savings Account ···· 5566",
    alreadyEnrolled: known.alreadyEnrolled,
    persona,
  };
}

export function demoIdentifierFor(alreadyEnrolled: boolean, personaKey?: "single" | "multi" | "joint" | "mobile_sync"): string {
  if (personaKey && ACTIVATION_PERSONAS[personaKey]) {
    return ACTIVATION_PERSONAS[personaKey].ghanaCard;
  }
  return (
    DEMO_IDENTIFIERS.find((d) => d.alreadyEnrolled === alreadyEnrolled)?.value ??
    DEMO_IDENTIFIERS[0].value
  );
}

/* ── Corporate invitation ──────────────────────────────────────────────────── */

export interface CorporateInvite {
  actor: Actor;
  company: string;
  invitedBy: string;
  roleLabel: string;
  maskedMobile: string;
  maskedEmail: string;
  expiresIn: string;
}

export function getCorporateInvite(): CorporateInvite | null {
  const actor = ACTORS.find((a) => a.id === "u-dual");
  if (!actor) return null;

  return {
    actor,
    company: "Adinkra Textiles Ltd",
    invitedBy: "Yaw Oppong",
    roleLabel: "Initiator",
    maskedMobile: maskMobile(DEMO_MOBILE),
    maskedEmail: maskEmail(actor.email),
    expiresIn: "6 days",
  };
}


