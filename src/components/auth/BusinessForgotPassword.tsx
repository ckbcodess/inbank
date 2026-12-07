"use client";

/**
 * Business password reset (designer, 2026-12-07): mobile number → login PIN → 6-digit code by email → new password.
 *
 * Business users have no selfie on file, so the PIN they set at activation and their work inbox stand in for it: one
 * thing they know and one thing they hold, on a channel apart from the mobile they typed.
 *
 *  - The mobile step never says whether a profile exists. It always moves on, so it can't be used to find users.
 *  - A wrong PIN is an inline error with a shake. After MAX_PIN_TRIES, resets stop for the profile and the person is
 *    sent to the bank: the PIN is the step that stops someone holding only a phone number.
 *  - The email is shown masked, and only after the PIN, so the reset never leaks a user's address.
 *  - Password rules come from `NewPasswordFields`, the same as activation.
 *
 * Demo: PIN 0000 is wrong (a real PIN can't repeat a digit); code 000000 is wrong.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Landmark } from "@/components/ui/icons";
import { Button } from "@/components/ui/button";
import { KeyboardDock } from "@/components/ui/keyboard-dock";
import { PhoneInput } from "@/components/ui/phone-input";
import { Field } from "@/components/ui/field";
import { InlineError } from "@/components/ui/inline-error";
import { AppLoader } from "@/components/ui/loader";
import AuthLayout from "@/components/auth/AuthLayout";
import OtpInput, { OTP_LENGTH } from "@/components/auth/OtpInput";
import NewPasswordFields, { newPasswordReady } from "@/components/auth/NewPasswordFields";
import { isCompleteGhanaMobile } from "@/lib/phone";
import { maskEmail } from "@/lib/auth-shared";
import { ACTORS, findActorByPhone } from "@/lib/mock-data";

export type BusinessResetStage = "mobile" | "pin" | "locked" | "code" | "password" | "done";
export const BUSINESS_RESET_STAGES: readonly BusinessResetStage[] = ["mobile", "pin", "locked", "code", "password", "done"];

const STEP_NUMBER: Partial<Record<BusinessResetStage, number>> = { mobile: 1, pin: 2, code: 3, password: 4 };
const PIN_LENGTH = 4;
const MAX_PIN_TRIES = 3;
const RESEND_SECONDS = 30;
const LOGIN_HREF = "/login?type=business";

const blank = (n: number) => Array<string>(n).fill("");

/** The business user's email for this mobile; a demo user's when the number isn't one of ours. */
function emailFor(mobile: string): string {
  const actor = findActorByPhone(mobile);
  const business = actor?.role.startsWith("CORPORATE_") ? actor : ACTORS.find((a) => a.role.startsWith("CORPORATE_"));
  return business?.email ?? "name@company.com";
}

export default function BusinessForgotPassword({ startStage }: { startStage?: BusinessResetStage }) {
  const router = useRouter();
  const [stage, setStage] = useState<BusinessResetStage>(startStage ?? "mobile");
  const [busy, setBusy] = useState(false);

  const [country, setCountry] = useState("GH");
  const [mobile, setMobile] = useState(startStage ? "0244200311" : "");
  const [pin, setPin] = useState(blank(PIN_LENGTH));
  const [pinMisses, setPinMisses] = useState(0);
  const [code, setCode] = useState(blank(OTP_LENGTH));
  const [countdown, setCountdown] = useState(RESEND_SECONDS);
  const [errorMsg, setErrorMsg] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  const mobileValid = country === "GH" ? isCompleteGhanaMobile(mobile) : mobile.trim().length >= 7;
  const canReset = newPasswordReady(password, confirm);
  const pinComplete = pin.every(Boolean);

  function advance(next: BusinessResetStage, delay = 600) {
    setBusy(true);
    window.setTimeout(() => {
      setBusy(false);
      setErrorMsg("");
      setStage(next);
    }, delay);
  }

  function submitPin(entered = pin.join("")) {
    if (entered.length < PIN_LENGTH || busy) return;
    setBusy(true);
    window.setTimeout(() => {
      setBusy(false);
      if (entered === "0000") {
        const misses = pinMisses + 1;
        setPinMisses(misses);
        setPin(blank(PIN_LENGTH));
        if (misses >= MAX_PIN_TRIES) {
          setStage("locked");
          return;
        }
        const left = MAX_PIN_TRIES - misses;
        setErrorMsg(`That PIN is not right. ${left === 1 ? "1 try left." : `${left} tries left.`}`);
        return;
      }
      setErrorMsg("");
      setCode(blank(OTP_LENGTH));
      setCountdown(RESEND_SECONDS);
      setStage("code");
    }, 600);
  }

  function submitCode(entered = code.join("")) {
    if (entered.length < OTP_LENGTH || busy) return;
    if (entered === "000000") {
      setErrorMsg("The code entered is incorrect or has expired. Please try again or request a new code.");
      return;
    }
    advance("password");
  }

  function handleBack() {
    setErrorMsg("");
    if (stage === "password") {
      setPassword("");
      setConfirm("");
      setStage("code");
    } else if (stage === "code") {
      setCode(blank(OTP_LENGTH));
      setPin(blank(PIN_LENGTH));
      setStage("pin");
    } else if (stage === "pin") {
      setPin(blank(PIN_LENGTH));
      setStage("mobile");
    }
  }

  useEffect(() => {
    if (stage !== "code" || countdown <= 0) return;
    const timer = setInterval(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(timer);
  }, [stage, countdown]);

  const copy: Record<BusinessResetStage, { title: string; description: string }> = {
    mobile: {
      title: "Reset Your Password",
      description: "Enter the mobile number on your business banking profile.",
    },
    pin: {
      title: "Enter Your PIN",
      description: "Enter the 4-digit PIN you use to log in.",
    },
    locked: {
      title: "Contact GCB to Reset Your Password",
      description:
        "The PIN was entered incorrectly 3 times, so we have paused password resets for this profile. Visit any GCB branch or call your relationship manager and we will reset it for you.",
    },
    code: {
      title: "Check Your Email",
      description: `We have sent a 6-digit code to ${maskEmail(emailFor(mobile))}. Enter it below.`,
    },
    password: {
      title: "Create a New Password",
      description: "Enter it twice to make sure it is right.",
    },
    done: {
      title: "Password Reset Successful",
      description: "Your password has been reset. Log in with your email address and new password.",
    },
  };

  return (
    <AuthLayout
      businessBanner
      title={copy[stage].title}
      description={copy[stage].description}
      icon={stage === "done" ? CheckCircle2 : stage === "locked" ? Landmark : undefined}
      onBack={stage === "pin" || stage === "code" || stage === "password" ? handleBack : undefined}
      backHref={stage === "mobile" ? LOGIN_HREF : undefined}
      backLabel={stage === "mobile" ? "Back to login" : "Back"}
      align={stage === "done" || stage === "locked" ? "center" : "left"}
      stepProgress={STEP_NUMBER[stage] ? { current: STEP_NUMBER[stage], total: 4 } : undefined}
      width="compact"
    >
      {stage === "mobile" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (mobileValid && !busy) advance("pin");
          }}
          className="flex flex-col gap-4"
        >
          <Field label="Mobile Number" htmlFor="mobile">
            <PhoneInput
              id="mobile"
              value={mobile}
              country={country}
              onCountryChange={(c) => {
                setCountry(c);
                setMobile("");
              }}
              onValueChange={setMobile}
              autoFocus
              required
            />
          </Field>
          <KeyboardDock>
            <Button type="submit" size="md" disabled={!mobileValid} loading={busy} className="mt-2 w-full">
              Proceed
            </Button>
          </KeyboardDock>
        </form>
      )}

      {stage === "pin" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitPin();
          }}
          className="flex flex-col gap-5"
        >
          <div className={errorMsg ? "animate-pin-shake" : undefined}>
            <OtpInput
              length={PIN_LENGTH}
              mask
              value={pin}
              onChange={(next) => {
                setPin(next);
                if (errorMsg) setErrorMsg("");
              }}
              disabled={busy}
              invalid={!!errorMsg}
              autoFocus
            />
          </div>
          <InlineError message={errorMsg} className="-mt-2" />
          <KeyboardDock>
            <Button type="submit" size="md" disabled={!pinComplete} loading={busy} className="w-full">
              Continue
            </Button>
          </KeyboardDock>
        </form>
      )}

      {stage === "code" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitCode();
          }}
          className="flex flex-col gap-5"
        >
          <OtpInput
            value={code}
            onChange={(next) => {
              setCode(next);
              if (errorMsg) setErrorMsg("");
            }}
            onComplete={(c) => submitCode(c)}
            disabled={busy}
            invalid={!!errorMsg}
            autoFocus
          />
          <InlineError message={errorMsg} className="-mt-2" />
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              disabled={countdown > 0}
              onClick={() => {
                setCountdown(RESEND_SECONDS);
                setErrorMsg("");
              }}
              className="cursor-pointer text-body text-foreground underline underline-offset-4 transition-colors hover:text-foreground/80 disabled:cursor-default disabled:text-muted-foreground disabled:no-underline"
            >
              {countdown > 0 ? (
                <>
                  Resend code in <span className="tabular">{countdown}s</span>
                </>
              ) : (
                "Resend code"
              )}
            </button>
            <p className="text-center text-body text-muted-foreground">Not there? Check your spam or junk folder.</p>
          </div>
          {busy && (
            <div className="flex items-center justify-center gap-2 py-1 text-body text-muted-foreground">
              <AppLoader size={16} />
              <span>Verifying code...</span>
            </div>
          )}
        </form>
      )}

      {stage === "password" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (canReset && !busy) advance("done");
          }}
          className="flex flex-col gap-4"
        >
          <NewPasswordFields
            password={password}
            confirm={confirm}
            onPasswordChange={setPassword}
            onConfirmChange={setConfirm}
            autoFocus
            passwordLabel="New Password"
            confirmLabel="Confirm New Password"
          />
          <KeyboardDock>
            <Button type="submit" size="md" disabled={!canReset} loading={busy} className="mt-2 w-full">
              Reset password
            </Button>
          </KeyboardDock>
        </form>
      )}

      {stage === "locked" && (
        <div className="flex flex-col gap-2">
          <Button size="md" nativeButton={false} render={<Link href="/branches" />} className="w-full">
            Find a branch
          </Button>
          <Button variant="ghost" size="md" onClick={() => router.push(LOGIN_HREF)} className="w-full">
            Back to login
          </Button>
        </div>
      )}

      {stage === "done" && (
        <Button size="md" onClick={() => router.push(LOGIN_HREF)} className="w-full">
          Back to login
        </Button>
      )}
    </AuthLayout>
  );
}
