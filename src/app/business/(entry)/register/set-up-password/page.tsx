"use client";

/**
 * Set up password: the welcome email's button leads here (`?ref=<enrolment reference>`).
 * A verification code goes to the registered mobile, then the person creates a password and a PIN, and goes straight to
 * the business dashboard. The username is the email address, so nothing else is asked. The code is called a verification
 * code, not a one-time password (designer, 2026-12-10).
 */

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import AuthLayout from "@/components/auth/AuthLayout";
import NewPasswordFields, { newPasswordReady } from "@/components/auth/NewPasswordFields";
import OtpInput, { OTP_LENGTH } from "@/components/auth/OtpInput";
import PinRequirements from "@/components/auth/PinRequirements";
import { Button } from "@/components/ui/button";
import { Clock } from "@/components/ui/icons";
import { hasConsecutiveDigits, hasRepeatingDigits, maskMobile } from "@/lib/auth-shared";
import { CORPORATE_ACTORS } from "@/lib/corporate/ledger";
import { getEnrolment } from "@/lib/enrolment-store";
import type { EnrolmentApplication } from "@/lib/corporate-enrolment";
import { useSession } from "@/lib/session-store";

type Step = "code" | "password" | "pin" | "confirm_pin";
const STEP_NUMBER: Record<Step, number> = { code: 1, password: 2, pin: 3, confirm_pin: 4 };
const PIN_LENGTH = 4;
const EMPTY_PIN = ["", "", "", ""];

function SetUpPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const ref = searchParams.get("ref") ?? "";

  const [app, setApp] = useState<EnrolmentApplication | null | undefined>(undefined);
  const [step, setStep] = useState<Step>("code");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [digits, setDigits] = useState<string[]>(() => Array<string>(OTP_LENGTH).fill(""));
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pinDigits, setPinDigits] = useState<string[]>(EMPTY_PIN);
  const [confirmPinDigits, setConfirmPinDigits] = useState<string[]>(EMPTY_PIN);
  // Same rule as the retail flow: a second mismatch starts the PIN again, with a short note.
  const [pinMisses, setPinMisses] = useState(0);
  const [pinNote, setPinNote] = useState("");

  // The request is read from the browser's store, so it is looked up after mount.
  useEffect(() => {
    setApp(ref ? getEnrolment(ref) ?? null : null);
  }, [ref]);

  if (app === undefined) return null;

  if (app === null) {
    return (
      <AuthLayout
        title="This Link Is Not Valid"
        description="Check the link in your email, or call us on 0800 422 422."
        icon={Clock}
        align="center"
        width="compact"
      >
        <Button size="md" className="w-full" nativeButton={false} render={<Link href="/login?type=business" />}>
          Go to Login
        </Button>
      </AuthLayout>
    );
  }

  const request: EnrolmentApplication = app;
  const mobile = request.applicant.mobile;
  const lastFour = mobile.replace(/\D/g, "").slice(-4);

  function verifyCode(incoming?: string) {
    const code = incoming ?? digits.join("");
    if (code.length < OTP_LENGTH || busy) return;
    if (code === "000000") {
      setError("Wrong or expired code. Try again.");
      setDigits(Array(OTP_LENGTH).fill(""));
      return;
    }
    setError("");
    setBusy(true);
    window.setTimeout(() => {
      setBusy(false);
      setStep("password");
    }, 600);
  }

  function submitPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!newPasswordReady(password, confirmPassword)) {
      setError(password !== confirmPassword ? "Passwords do not match." : "Choose a password that meets every rule.");
      return;
    }
    setError("");
    setPinDigits(EMPTY_PIN);
    setPinMisses(0);
    setPinNote("");
    setStep("pin");
  }

  function restartPin(note = "") {
    setPinMisses(0);
    setPinDigits(EMPTY_PIN);
    setConfirmPinDigits(EMPTY_PIN);
    setError("");
    setPinNote(note);
    setStep("pin");
  }

  function submitPin(incoming?: string) {
    const pin = incoming ?? pinDigits.join("");
    if (pin.length < PIN_LENGTH) {
      setError("Enter a 4-digit PIN.");
      return;
    }
    if (hasConsecutiveDigits(pin)) {
      setError("PIN cannot contain consecutive numbers.");
      return;
    }
    if (hasRepeatingDigits(pin)) {
      setError("PIN cannot contain repeating numbers.");
      return;
    }
    setError("");
    setPinNote("");
    setConfirmPinDigits(EMPTY_PIN);
    setStep("confirm_pin");
  }

  function confirmPin(incoming?: string) {
    const confirm = incoming ?? confirmPinDigits.join("");
    if (confirm.length < PIN_LENGTH || busy) return;
    if (confirm !== pinDigits.join("")) {
      if (pinMisses + 1 >= 2) {
        restartPin("Those did not match twice, so let us start again. Choose a PIN you will remember.");
        return;
      }
      setPinMisses(pinMisses + 1);
      setError("PINs do not match. Try again.");
      setConfirmPinDigits(EMPTY_PIN);
      return;
    }
    setError("");
    setBusy(true);
    window.setTimeout(() => {
      // Straight to the dashboard. The applicant's own login (their email) is matched when there is one; the prototype
      // otherwise signs in the first business user in the sample data.
      const actor =
        CORPORATE_ACTORS.find((a) => a.email.toLowerCase() === request.applicant.email.toLowerCase()) ?? CORPORATE_ACTORS[0];
      useSession.getState().signIn(actor);
      router.replace("/business/overview");
    }, 600);
  }

  function back() {
    setError("");
    if (step === "confirm_pin") {
      setConfirmPinDigits(EMPTY_PIN);
      setStep("pin");
    } else if (step === "pin") {
      setStep("password");
    } else if (step === "password") {
      setStep("code");
    } else {
      router.push("/login?type=business");
    }
  }

  const titles: Record<Step, string> = {
    code: "Enter Your Verification Code",
    password: "Create Your Password",
    pin: "Create Your PIN",
    confirm_pin: "Confirm Your PIN",
  };
  const descriptions: Record<Step, string | undefined> = {
    code: `Sent to ${maskMobile(mobile)} ending in ${lastFour}.`,
    password: undefined,
    pin: "You will use it with your password to log in.",
    confirm_pin: undefined,
  };

  return (
    <AuthLayout
      title={titles[step]}
      description={descriptions[step]}
      onBack={back}
      backLabel="Back to previous step"
      stepProgress={{ current: STEP_NUMBER[step], total: 4 }}
      width="compact"
      animateHeight
    >
      {step === "code" && (
        <form
          className="flex flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            verifyCode();
          }}
        >
          <OtpInput
            value={digits}
            onChange={(next) => {
              setDigits(next);
              if (error) setError("");
            }}
            invalid={Boolean(error)}
            autoFocus
          />
          {error && <p className="text-caption text-destructive-text">{error}</p>}
          <Button type="submit" size="md" className="w-full" loading={busy} disabled={digits.join("").length < OTP_LENGTH}>
            Continue
          </Button>
        </form>
      )}

      {step === "password" && (
        <form className="flex flex-col gap-5" onSubmit={submitPassword}>
          <NewPasswordFields
            password={password}
            confirm={confirmPassword}
            onPasswordChange={(v) => {
              setPassword(v);
              if (error) setError("");
            }}
            onConfirmChange={(v) => {
              setConfirmPassword(v);
              if (error) setError("");
            }}
            autoFocus
          />
          {error && <p className="text-caption text-destructive-text">{error}</p>}
          <Button type="submit" size="md" className="w-full" disabled={!newPasswordReady(password, confirmPassword)}>
            Continue
          </Button>
        </form>
      )}

      {step === "pin" && (
        <div className="flex flex-col gap-5">
          <OtpInput
            value={pinDigits}
            length={PIN_LENGTH}
            mask
            invalid={Boolean(error)}
            autoFocus
            onChange={(next) => {
              setPinDigits(next);
              if (error) setError("");
              if (pinNote) setPinNote("");
            }}
            onComplete={(pin) => submitPin(pin)}
          />
          <PinRequirements pin={pinDigits.join("")} />
          {error && <p className="text-caption text-destructive-text">{error}</p>}
          {!error && pinNote && <p className="-mt-2 text-center text-body text-muted-foreground">{pinNote}</p>}
          <Button size="md" className="w-full" onClick={() => submitPin()} disabled={pinDigits.join("").length < PIN_LENGTH}>
            Continue
          </Button>
        </div>
      )}

      {step === "confirm_pin" && (
        <div className="flex flex-col gap-5">
          <OtpInput
            value={confirmPinDigits}
            length={PIN_LENGTH}
            mask
            invalid={Boolean(error)}
            autoFocus
            onChange={(next) => {
              setConfirmPinDigits(next);
              if (error) setError("");
            }}
            onComplete={(pin) => confirmPin(pin)}
          />
          {error && <p className="text-caption text-destructive-text">{error}</p>}
          <Button
            size="md"
            className="w-full"
            loading={busy}
            onClick={() => confirmPin()}
            disabled={confirmPinDigits.join("").length < PIN_LENGTH}
          >
            Finish Set Up
          </Button>
        </div>
      )}
    </AuthLayout>
  );
}

export default function SetUpPasswordPage() {
  return (
    <Suspense fallback={null}>
      <SetUpPasswordContent />
    </Suspense>
  );
}
