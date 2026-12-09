"use client";

/**
 * Forgot PIN (designer, 2026-12-08). Only business users log in with a PIN.
 *
 * Mobile number → one-time code to that number → "we have emailed you a link" → (from the link) new PIN → confirm → done.
 *
 *  - The mobile step never says whether a profile exists. It always moves on, so it can't be used to find users.
 *  - The email address is shown masked, and only after the code.
 *  - The new PIN is set from the link, so it takes both the phone and the work inbox.
 *
 * Demo: code 000000 is wrong. No email is really sent, so a demo button stands in for the link.
 */

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Mail } from "@/components/ui/icons";
import { Button } from "@/components/ui/button";
import { KeyboardDock } from "@/components/ui/keyboard-dock";
import { PhoneInput } from "@/components/ui/phone-input";
import { Field } from "@/components/ui/field";
import { InlineError } from "@/components/ui/inline-error";
import { AppLoader } from "@/components/ui/loader";
import AuthLayout from "@/components/auth/AuthLayout";
import StaySafeNote from "@/components/auth/StaySafeNote";
import OtpInput, { OTP_LENGTH } from "@/components/auth/OtpInput";
import PinRequirements from "@/components/auth/PinRequirements";
import { OtpHelp } from "@/components/payments/OtpHelp";
import { OTP_SHORTCODE, useAuthorisation } from "@/components/payments/useAuthorisation";
import { isCompleteGhanaMobile } from "@/lib/phone";
import { hasConsecutiveDigits, hasRepeatingDigits, maskEmail } from "@/lib/auth-shared";
import { ACTORS, findActorByPhone } from "@/lib/mock-data";
import { SHOW_DEMO_TOOLS } from "@/lib/demo-tools";
import { useSession } from "@/lib/session-store";

type Stage = "mobile" | "code" | "email" | "pin" | "confirm_pin" | "done";

const STAGES: readonly Stage[] = ["mobile", "code", "email", "pin", "confirm_pin", "done"];
const STEP_NUMBER: Partial<Record<Stage, number>> = { mobile: 1, code: 2, pin: 3, confirm_pin: 4 };
const LOGIN_HREF = "/login?type=business";

/** The business user's email for this mobile; a demo user's when the number isn't one of ours. */
function emailFor(mobile: string): string {
  const actor = findActorByPhone(mobile);
  const business = actor?.role.startsWith("CORPORATE_") ? actor : ACTORS.find((a) => a.role.startsWith("CORPORATE_"));
  return business?.email ?? "name@company.com";
}

function ForgotPinContent() {
  const router = useRouter();
  const { actor } = useSession();
  // `?stage=` opens the flow on that stage: the emailed link (`pin`) and the Demo hub use it.
  const stageParam = useSearchParams().get("stage");
  const startStage = STAGES.find((s) => s === stageParam);
  const [stage, setStage] = useState<Stage>(startStage ?? "mobile");
  const [busy, setBusy] = useState(false);
  const auth = useAuthorisation("otp");
  const [shortcodeOpen, setShortcodeOpen] = useState(false);

  const [country, setCountry] = useState("GH");
  const [mobile, setMobile] = useState(actor?.phone ?? (startStage ? "0244200311" : ""));

  const [pinDigits, setPinDigits] = useState<string[]>(["", "", "", ""]);
  const [confirmPinDigits, setConfirmPinDigits] = useState<string[]>(["", "", "", ""]);
  const [pinMisses, setPinMisses] = useState(0);
  const [pinNote, setPinNote] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const mobileValid = country === "GH" ? isCompleteGhanaMobile(mobile) : mobile.trim().length >= 7;

  function advance(next: Stage, delay = 600) {
    setBusy(true);
    window.setTimeout(() => {
      setBusy(false);
      setStage(next);
    }, delay);
  }

  function handlePinSubmit(incomingPin?: string) {
    const pin = incomingPin ?? pinDigits.join("");
    if (pin.length < 4 || busy) {
      if (pin.length < 4) setErrorMsg("Please enter a 4-digit PIN");
      return;
    }
    if (hasConsecutiveDigits(pin)) {
      setErrorMsg("PIN cannot contain consecutive numbers.");
      return;
    }
    if (hasRepeatingDigits(pin)) {
      setErrorMsg("PIN cannot contain repeating numbers.");
      return;
    }
    setErrorMsg("");
    setConfirmPinDigits(["", "", "", ""]);
    advance("confirm_pin", 500);
  }

  function restartPin(note = "") {
    setPinMisses(0);
    setPinDigits(["", "", "", ""]);
    setConfirmPinDigits(["", "", "", ""]);
    setErrorMsg("");
    setPinNote(note);
    setStage("pin");
  }

  function handleConfirmPinSubmit(incomingConfirmPin?: string) {
    const confirmPin = incomingConfirmPin ?? confirmPinDigits.join("");
    if (confirmPin.length < 4 || busy) {
      if (confirmPin.length < 4) setErrorMsg("Please confirm your 4-digit PIN");
      return;
    }
    const originalPin = pinDigits.join("");
    if (originalPin.length === 4 && confirmPin !== originalPin) {
      if (pinMisses + 1 >= 2) {
        restartPin("Those did not match twice, so let us start again. Choose a PIN you will remember.");
        return;
      }
      setPinMisses(pinMisses + 1);
      setErrorMsg("PINs do not match. Try again.");
      setConfirmPinDigits(["", "", "", ""]);
      return;
    }
    setErrorMsg("");
    advance("done", 600);
  }

  function handleCode(code: string) {
    if (busy || !auth.verify(code)) return;
    advance("email");
  }

  function handleBack() {
    setErrorMsg("");
    if (stage === "confirm_pin") {
      setConfirmPinDigits(["", "", "", ""]);
      setStage("pin");
    } else if (stage === "code") {
      auth.reset();
      setStage("mobile");
    }
  }

  const copy: Record<Stage, { title: string; description: string }> = {
    mobile: { title: "Reset Your PIN", description: "Enter the mobile number on your business banking profile." },
    code: { title: "Enter Your Code", description: `We sent a 6-digit code to ${mobile}.` },
    email: {
      title: "Check Your Email",
      description: `We have sent a link to ${maskEmail(emailFor(mobile))}. Open it to create your new PIN.`,
    },
    pin: { title: "Create a New PIN", description: "Choose a 4-digit PIN to log in with." },
    confirm_pin: { title: "Confirm New PIN", description: "Re-enter your 4-digit PIN to confirm." },
    done: { title: "PIN Reset Successful", description: "Log in with your password, then your new PIN." },
  };

  const back = stage === "code" || stage === "confirm_pin";

  return (
    <AuthLayout
      businessBanner
      title={copy[stage].title}
      description={copy[stage].description}
      icon={stage === "done" ? CheckCircle2 : stage === "email" ? Mail : undefined}
      swap={stage === "code" ? { show: shortcodeOpen, title: <a href={`tel:${OTP_SHORTCODE.replace("#", "%23")}`}>{OTP_SHORTCODE}</a>, description: "Dial it on your phone to see your code" } : undefined}
      onBack={back ? handleBack : undefined}
      backHref={stage === "mobile" ? LOGIN_HREF : undefined}
      backLabel={stage === "mobile" ? "Back to login" : "Back"}
      align={stage === "done" || stage === "email" ? "center" : "left"}
      stepProgress={STEP_NUMBER[stage] ? { current: STEP_NUMBER[stage], total: 4 } : undefined}
      width="compact"
    >
      {stage === "mobile" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (mobileValid && !busy) advance("code");
          }}
          className="flex flex-col gap-4"
        >
          <Field label="Mobile Number" htmlFor="mobile">
            <PhoneInput
              id="mobile"
              value={mobile}
              country={country}
              onCountryChange={(code) => {
                setCountry(code);
                setMobile("");
              }}
              onValueChange={setMobile}
              autoFocus
              required
            />
          </Field>
          <KeyboardDock>
            <Button type="submit" size="xl" disabled={!mobileValid} loading={busy} className="mt-2 w-full">
              Proceed
            </Button>
          </KeyboardDock>
        </form>
      )}

      {stage === "code" && (
        <div className="flex flex-col items-center gap-5">
          <OtpInput
            value={auth.otp}
            onChange={auth.setOtp}
            length={OTP_LENGTH}
            autoFocus
            disabled={busy}
            invalid={auth.state === "error"}
            onComplete={handleCode}
          />
          <InlineError
            message={auth.state === "error" ? "That code is not right or has expired. Resend it below." : undefined}
            className="-mt-2"
          />
          {busy ? (
            <AppLoader size={16} />
          ) : (
            <OtpHelp resend={auth.resend} onResend={auth.requestResend} shortcodeOpen={shortcodeOpen} onShortcodeOpenChange={setShortcodeOpen} />
          )}
          <StaySafeNote />
        </div>
      )}

      {stage === "email" && (
        <div className="flex flex-col gap-2">
          <Button size="xl" onClick={() => router.push(LOGIN_HREF)} className="w-full">
            Back to login
          </Button>
          <p className="text-center text-body text-muted-foreground">Not there? Check your spam or junk folder.</p>
          {SHOW_DEMO_TOOLS && (
            <Button variant="ghost" size="md" onClick={() => setStage("pin")} className="w-full">
              Demo: open the emailed link
            </Button>
          )}
        </div>
      )}

      {stage === "pin" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handlePinSubmit();
          }}
          className="flex flex-col items-center gap-5"
        >
          <div className="w-full" data-tour="reset-pin">
            <OtpInput
              value={pinDigits}
              onChange={(next) => {
                setPinDigits(next);
                if (errorMsg) setErrorMsg("");
                if (pinNote) setPinNote("");
              }}
              length={4}
              mask
              onComplete={(pin) => handlePinSubmit(pin)}
              disabled={busy}
              invalid={!!errorMsg}
              autoFocus
            />
          </div>

          <PinRequirements pin={pinDigits.join("")} />

          {errorMsg && (
            <p role="alert" className="-mt-2 text-center text-body text-destructive">
              {errorMsg}
            </p>
          )}
          {!errorMsg && pinNote && (
            <p className="-mt-2 text-center text-body text-muted-foreground">{pinNote}</p>
          )}

          {busy && (
            <div className="flex items-center justify-center gap-2 py-1 text-body text-muted-foreground">
              <AppLoader size={16} />
              <span>Saving your PIN…</span>
            </div>
          )}
        </form>
      )}

      {stage === "confirm_pin" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleConfirmPinSubmit();
          }}
          className="flex flex-col items-center gap-5"
        >
          <div className="w-full" data-tour="reset-confirm-pin">
            <OtpInput
              value={confirmPinDigits}
              onChange={(next) => {
                setConfirmPinDigits(next);
                if (errorMsg) setErrorMsg("");
              }}
              length={4}
              mask
              onComplete={(pin) => handleConfirmPinSubmit(pin)}
              disabled={busy}
              invalid={!!errorMsg}
              autoFocus
            />
          </div>


          {errorMsg && (
            <p role="alert" className="-mt-2 text-center text-body text-destructive">
              {errorMsg}
            </p>
          )}

          {busy && (
            <div className="flex items-center justify-center gap-2 py-1 text-body text-muted-foreground">
              <AppLoader size={16} />
              <span>Updating PIN...</span>
            </div>
          )}
        </form>
      )}

      {stage === "done" && (
        <Button size="xl" onClick={() => router.push(LOGIN_HREF)} className="w-full">
          Back to login
        </Button>
      )}
    </AuthLayout>
  );
}

/** Keyed on `?stage=` so a change to it while the page stays open (the Demo hub) rebuilds the flow on that stage. */
function ForgotPinDoor() {
  const stage = useSearchParams().get("stage") ?? "";
  return <ForgotPinContent key={stage} />;
}

export default function ForgotPinPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-background animate-pulse" />}>
      <ForgotPinDoor />
    </Suspense>
  );
}
