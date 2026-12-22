"use client";

/**
 * Resume Your Application (/business/register/continue): picks up a business request on any device (designer, 2026-12-01;
 * variation 3 of `prototype/resume-request-prototypes.html`). The requester gives the email on the request, proves it
 * with a code sent there, then picks the request: a draft opens on the step it was left at, a request waiting for its
 * signed letter opens the upload screen. The code comes before the list, so the page never says whether an email has
 * requests. Demo: any six digits work; 000000 is a wrong code.
 */

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FileText } from "@/components/ui/icons";
import AuthLayout from "@/components/auth/AuthLayout";
import ChoiceTile from "@/components/auth/ChoiceTile";
import StaySafeNote from "@/components/auth/StaySafeNote";
import OtpInput, { OTP_LENGTH } from "@/components/auth/OtpInput";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { InlineError } from "@/components/ui/inline-error";
import { Input } from "@/components/ui/input";
import { KeyboardDock } from "@/components/ui/keyboard-dock";
import { DRAFT_DAYS, resumableFor, type ResumableRequest } from "@/lib/corporate/enrolment-drafts";

const RESEND_SECONDS = 30;

export default function ContinueRequestPage() {
  const router = useRouter();
  const [step, setStep] = useState<"email" | "code" | "pick">("email");
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState("");
  const [digits, setDigits] = useState<string[]>(Array(OTP_LENGTH).fill(""));
  const [codeError, setCodeError] = useState("");
  const [busy, setBusy] = useState(false);
  const [countdown, setCountdown] = useState(RESEND_SECONDS);
  const [found, setFound] = useState<ResumableRequest[]>([]);

  useEffect(() => {
    if (step !== "code" || countdown <= 0) return;
    const t = window.setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => window.clearTimeout(t);
  }, [step, countdown]);

  function sendCode(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setEmailError("Please enter the email address you gave on the request.");
      return;
    }
    setBusy(true);
    window.setTimeout(() => {
      setBusy(false);
      setDigits(Array(OTP_LENGTH).fill(""));
      setCodeError("");
      setCountdown(RESEND_SECONDS);
      setStep("code");
    }, 600);
  }

  function checkCode(code: string) {
    if (code.length < OTP_LENGTH || busy) return;
    if (code === "000000") {
      setCodeError("Wrong or expired code. Try again, or resend it.");
      setDigits(Array(OTP_LENGTH).fill(""));
      return;
    }
    setBusy(true);
    window.setTimeout(() => {
      setBusy(false);
      setFound(resumableFor(email));
      setStep("pick");
    }, 600);
  }

  if (step === "pick") {
    return (
      <AuthLayout
        title={found.length > 0 ? "Your Requests" : "No Saved Requests"}
        description={
          found.length > 0
            ? "Choose the request to continue."
            : `We found no saved requests for ${email.trim()}. Requests are kept for ${DRAFT_DAYS} days.`
        }
        onBack={() => setStep("email")}
        backLabel="Back"
        width="compact"
      >
        {found.length > 0 ? (
          <div className="flex flex-col gap-2">
            {found.map((r) => (
              <ChoiceTile key={r.href} icon={FileText} label={r.companyName} line={r.where} onClick={() => router.push(r.href)} />
            ))}
          </div>
        ) : (
          <Button size="md" className="w-full" onClick={() => router.push("/business/register/business-type")}>
            Start a New Request
          </Button>
        )}
      </AuthLayout>
    );
  }

  if (step === "code") {
    return (
      <AuthLayout
        title="Enter the Code"
        description={`We sent a 6-digit code to ${email.trim()}.`}
        onBack={() => setStep("email")}
        backLabel="Back"
        width="compact"
      >
        <div className="flex flex-col gap-5">
          <OtpInput
            value={digits}
            onChange={(next) => {
              setDigits(next);
              if (codeError) setCodeError("");
            }}
            onComplete={checkCode}
            disabled={busy}
            invalid={Boolean(codeError)}
            autoFocus
          />
          <InlineError message={codeError} className="-mt-2 text-center" />
          <button
            type="button"
            disabled={countdown > 0}
            onClick={() => {
              setCountdown(RESEND_SECONDS);
              setCodeError("");
            }}
            className="cursor-pointer self-center text-body text-foreground underline underline-offset-4 transition-colors duration-hover hover:text-foreground/80 disabled:cursor-default disabled:text-muted-foreground disabled:no-underline"
          >
            {countdown > 0 ? (
              <>
                Resend code in <span className="tabular">{countdown}s</span>
              </>
            ) : (
              "Resend code"
            )}
          </button>
          <StaySafeNote />
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Resume Your Application"
      description="Enter the email address you gave on the request. We will send a code to it."
      backHref="/login?type=business"
      backLabel="Back to Register Your Business"
      width="compact"
    >
      <form onSubmit={sendCode} className="flex flex-col gap-6">
        <Field label="Email Address" htmlFor="continue-email" error={emailError}>
          <Input
            id="continue-email"
            type="email"
            autoComplete="email"
            placeholder="Enter your email address"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (emailError) setEmailError("");
            }}
            aria-invalid={Boolean(emailError)}
            autoFocus
          />
        </Field>
        <KeyboardDock>
          <Button type="submit" size="xl" className="w-full" loading={busy} disabled={!email.trim()}>
            Send Code
          </Button>
        </KeyboardDock>
      </form>
    </AuthLayout>
  );
}
