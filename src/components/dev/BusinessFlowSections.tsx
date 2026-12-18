"use client";

/**
 * The Business view of the Demo hub: two journeys linking the flows:
 *   Business application (companies and sole proprietors, one form): door, steps, staff queue
 *   Business users: 6 activation steps + expired + lockout
 */

import type { ReactNode } from "react";
import { CORPORATE_ENROLMENT_SCENARIOS } from "@/lib/corporate-enrolment";
import { cn } from "@/lib/utils";

type StepRow = (href: string, label: string, n: number, active: boolean) => ReactNode;

const BUSINESS_USER_STEPS = [
  { id: "invite", label: "Accept Invitation" },
  { id: "identity", label: "Confirm Identity" },
  { id: "otp", label: "Confirm Code" },
  { id: "password", label: "Create Password" },
  { id: "pin", label: "Set PIN" },
  { id: "confirm_pin", label: "Confirm PIN" },
] as const;

/** The seeded request the Dev Mode welcome email and set-up links use. */
const SAMPLE_REFERENCE = "ENR-2026-0814";

const ENROLMENT_STEPS = CORPORATE_ENROLMENT_SCENARIOS.filter((s) => !s.kind);
const ENROLMENT_OTHER = CORPORATE_ENROLMENT_SCENARIOS.filter((s) => s.kind);

export function BusinessFlowSections({
  stepRow,
  go,
  signInAs,
  pathname,
  step,
  outcome,
  expired,
  scenario,
}: {
  stepRow: StepRow;
  go: (route: string) => void;
  signInAs: (actorId: string, to?: string) => void;
  pathname: string | null;
  step?: string | null;
  outcome?: string | null;
  expired?: string | null;
  type?: string | null;
  scenario?: string | null;
}) {
  const row = (title: string, subtitle: string, onClick: () => void, active = false) => (
    <li key={title + subtitle}>
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "flex w-full flex-col items-start gap-0.5 rounded-lg px-2 py-2 text-left transition-colors cursor-pointer",
          active ? "bg-muted" : "hover:bg-muted/60",
        )}
      >
        <span className="text-[13px] text-foreground">{title}</span>
        <span className="text-[12px] text-muted-foreground">{subtitle}</span>
      </button>
    </li>
  );

  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
      {/* 1. Business application: companies and sole proprietors fill in one form */}
      <section className="flex flex-col gap-2">
        <h3 className="px-2 text-[14px] font-medium text-foreground">Business application</h3>
        <div className="flex h-7 items-center px-2 text-[13px] text-muted-foreground">Companies and sole proprietors</div>
        <ol className="flex flex-col">
          {row(
            "Account holder or new to GCB",
            "The front door",
            () => go("/business/register"),
            pathname === "/business/register",
          )}
          {row(
            "Choose business type",
            "Sole proprietor or company",
            () => go("/business/register/business-type"),
            pathname === "/business/register/business-type",
          )}
          {ENROLMENT_STEPS.map((s, i) =>
            stepRow(
              `/business/register/company?scenario=${s.id}`,
              s.label,
              i + 1,
              pathname === "/business/register/company" && scenario === s.id,
            ),
          )}
          {ENROLMENT_OTHER.map((s) => {
            // Each scenario opens the route for its kind of business.
            const path = s.kind === "sole" ? "/business/register/sole-proprietor" : "/business/register/company";
            return row(
              s.label,
              "Same form, sole proprietor wording",
              () => go(`${path}?scenario=${s.id}`),
              pathname === path && scenario === s.id,
            );
          })}
          {row(
            "Bank review queue",
            "Signs in as a relationship manager",
            () => signInAs("u-rm", "/admin/enrolments"),
            pathname === "/admin/enrolments",
          )}
        </ol>
      </section>

      {/* 2. Business users */}
      <section className="flex flex-col gap-2">
        <h3 className="px-2 text-[14px] font-medium text-foreground">Business users</h3>
        <div className="flex h-7 items-center px-2 text-[13px] text-muted-foreground">Invited user activation</div>
        <ol className="flex flex-col">
          {BUSINESS_USER_STEPS.map((s, i) =>
            stepRow(
              `/business/register/invitation?step=${s.id}`,
              s.label,
              i + 1,
              pathname === "/business/register/invitation" && step === s.id && !expired && !outcome,
            ),
          )}
          {row(
            "Invitation expired",
            "The link has run out",
            () => go("/business/register/invitation?expired=1"),
            pathname === "/business/register/invitation" && expired === "1",
          )}
          {row(
            "Identity not confirmed",
            "Three mismatches / lockout",
            () => go("/business/register/invitation?outcome=locked"),
            pathname === "/business/register/invitation" && outcome === "locked",
          )}
        </ol>
      </section>

      {/* 3. Welcome email: sent when a business request is submitted, then set-up password */}
      <section className="flex flex-col gap-2">
        <h3 className="px-2 text-[14px] font-medium text-foreground">Welcome email</h3>
        <div className="flex h-7 items-center px-2 text-[13px] text-muted-foreground">After a request is submitted</div>
        <ol className="flex flex-col">
          {row(
            "Simulated inbox",
            "The welcome email, as the requester sees it",
            () => go("/business/register/inbox"),
            pathname === "/business/register/inbox",
          )}
          {row(
            "Set up password",
            "Verification code, then password and PIN",
            () => go(`/business/register/set-up-password?ref=${SAMPLE_REFERENCE}`),
            pathname === "/business/register/set-up-password",
          )}
        </ol>
      </section>
      {/* 4. A request the bank's Relationship Manager started: the requesting party confirms it before Channels sees it */}
      <section className="flex flex-col gap-2">
        <h3 className="px-2 text-[14px] font-medium text-foreground">RM-started request</h3>
        <div className="flex h-7 items-center px-2 text-[13px] text-muted-foreground">Confirmed by the business first</div>
        <ol className="flex flex-col">
          {[
            ["Review", "What the RM captured", "review"],
            ["Code", "One-time code to a signatory", "code"],
            ["Confirmed", "Now with the bank", "confirmed"],
            ["Not right", "Sent back to the RM", "declined"],
            ["Link expired", "Ask the RM for a new one", "expired"],
          ].map(([title, subtitle, state]) =>
            row(title, subtitle, () => go(`/business/register/confirm?state=${state}`), pathname === "/business/register/confirm"),
          )}
        </ol>
      </section>
    </div>
  );
}
