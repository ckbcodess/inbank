"use client";

import { AlertToast } from "@/components/ui/alert-toast";
import { Suspense, useEffect, useState } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { parseOnboardingStep, type OnboardingStep } from "@/lib/onboarding-steps";
import { User, IdCard, Passport } from "@/components/ui/icons";
import { AppLoader } from "@/components/ui/loader";
import { Button } from "@/components/ui/button";
import { KeyboardDock } from "@/components/ui/keyboard-dock";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { VerifiedMark } from "@/components/ui/verified-mark";
import { PhoneInput } from "@/components/ui/phone-input";
import { displayGhanaMobile, isCompleteGhanaMobile } from "@/lib/phone";
import { hasConsecutiveDigits, hasRepeatingDigits, maskMobile } from "@/lib/auth-shared";
import AuthLayout from "@/components/auth/AuthLayout";
import StaySafeNote from "@/components/auth/StaySafeNote";
import OtpInput, { OTP_LENGTH } from "@/components/auth/OtpInput";
import PinRequirements from "@/components/auth/PinRequirements";
import SelfieCapture from "@/components/auth/SelfieCapture";
import { useSession } from "@/lib/session-store";
import { ACTORS } from "@/lib/mock-data";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import {
  setFirstRun,
  setPendingFundPrompt,
  setPendingReferral,
  setVerifiedMobile,
} from "@/lib/device-trust";

import NewPasswordFields, { newPasswordReady } from "@/components/auth/NewPasswordFields";

import { Field } from "@/components/ui/field";
import { GhanaCardInput } from "@/components/ui/ghana-card-input";
import ChoiceRow from "@/components/auth/ChoiceRow";
import PassportVerifyModal from "@/components/auth/PassportVerifyModal";
import IdentityPartnerWindow from "@/components/auth/IdentityPartnerWindow";
import {
  fetchPartnerStatus,
  newPartnerSessionId,
  recordPartnerOutcome,
  type PartnerProgress,
  type PartnerResult,
} from "@/lib/identity-partner";
import { PASSPORT_PERSONA } from "@/lib/activation";
import { TermsAgreement, TermsHint } from "@/components/ui/terms-agreement";
import { PERSONAL_TERMS } from "@/lib/legal";
import {
  NIA_SELFIE_OUTCOME_LABELS,
  NIA_SELFIE_OUTCOMES,
  isCompleteGhanaCard,
  type NiaSelfieOutcome,
} from "@/lib/ghana-card";
import { StateSwitcher } from "@/components/states/StateSwitcher";
type Step = OnboardingStep;

const RESEND_SECONDS = 30;

function SignupContent() {
  const router = useRouter();
  const { signIn, selectProfile, verifyMfa } = useSession();

  const searchParams = useSearchParams();
  // `?step=` opens the flow on that step (the Demo hub jumps with it).
  const stepParam = parseOnboardingStep(searchParams.get("step"));
  const [step, setStep] = useState<Step>(stepParam ?? "ghana_card");
  useEffect(() => {
    if (!stepParam) return;
    setStep(stepParam);
    setErrorMsg("");
    setBusy(false);
  }, [stepParam]);
  const [ghanaCard, setGhanaCard] = useState("GHA-998877665-1");
  const [idMethod, setIdMethod] = useState<"ghana_card" | "passport">("ghana_card");
  const [passportModalOpen, setPassportModalOpen] = useState(false);
  const [partnerOpen, setPartnerOpen] = useState(false);
  const [partnerSession, setPartnerSession] = useState(0);
  const [partnerFlash, setPartnerFlash] = useState(0);
  const [, setPartnerProgress] = useState<PartnerProgress>("opening");
  const [passportError, setPassportError] = useState("");
  const [idChoiceMade, setIdChoiceMade] = useState(Boolean(stepParam));
  const [idNumber, setIdNumber] = useState("");
  const [ghanaCardState, setGhanaCardState] = useState<"entry" | "selfie">("entry");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [title, setTitle] = useState("");
  const [country, setCountry] = useState("GH");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const detailsValid =
    title !== "" &&
    (country === "GH" ? isCompleteGhanaMobile(mobile) : mobile.trim().length >= 7) &&
    /^\S+@\S+\.\S+$/.test(email.trim());
  const [selfieImage, setSelfieImage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The selfie goes to NIA and the result comes back on the selfie screen. A photo that doesn't match asks to try again.
  const [niaOutcome, setNiaOutcome] = useState<NiaSelfieOutcome>("matched");
  const [selfieMismatch, setSelfieMismatch] = useState(false);

  // OTP State
  const [digits, setDigits] = useState<string[]>(() => Array<string>(OTP_LENGTH).fill(""));
  const [countdown, setCountdown] = useState(RESEND_SECONDS);

  // Password & PIN State
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  // Asked alongside the password, where login is being set up. Opt-in.
  const [pinDigits, setPinDigits] = useState<string[]>(["", "", "", ""]);
  const [confirmPinDigits, setConfirmPinDigits] = useState<string[]>(["", "", "", ""]);
  const [errorMsg, setErrorMsg] = useState("");
  // PIN confirmation: one retry on a mismatch, then back to the start.
  const [pinMisses, setPinMisses] = useState(0);
  const [pinNote, setPinNote] = useState("");

  // OTP Countdown
  useEffect(() => {
    if (step !== "otp" || countdown <= 0) return;
    const t = window.setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => window.clearTimeout(t);
  }, [step, countdown]);

  function handleVerifyDetails() {
    setBusy(true);
    window.setTimeout(() => {
      setDigits(Array(OTP_LENGTH).fill(""));
      setBusy(false);
      setStep("otp");
      setCountdown(RESEND_SECONDS);
    }, 600);
  }

  function handleOtpSubmit(incomingCode?: string) {
    const code = incomingCode ?? digits.join("");
    if (code.length < OTP_LENGTH || busy) return;

    // Demo: 000000 triggers the invalid error state
    if (code === "000000") {
      setErrorMsg("The code entered is incorrect or has expired. Please try again or request a new code.");
      setDigits(Array(OTP_LENGTH).fill(""));
      return;
    }

    setErrorMsg("");
    setBusy(true);
    window.setTimeout(() => {
      setBusy(false);
      setStep("password");
    }, 700);
  }


  const stepNumberMap: Record<Step, number> = {
    ghana_card: 1,
    selfie: 2,
    review_details: 3,
    otp: 4,
    password: 5,
    pin: 6,
    confirm_pin: 7,
  };

  function handleGhanaCardSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!acceptedTerms) return;
    if (!isCompleteGhanaCard(ghanaCard)) {
      setErrorMsg("Enter all ten digits of your Ghana Card number: nine, then the check digit.");
      return;
    }
    setErrorMsg("");
    setBusy(true);
    setTimeout(() => {
      setBusy(false);
      setIdNumber(ghanaCard);
      setGhanaCardState("selfie");
      setStep("selfie");
    }, 600);
  }

  function openPassportPartner() {
    setPassportModalOpen(false);
    setPartnerSession(newPartnerSessionId());
    setPartnerFlash(0);
    setPassportError("");
    setPartnerOpen(true);
  }

  async function handlePassportResult(result: PartnerResult) {
    setPartnerOpen(false);
    recordPartnerOutcome(partnerSession, result);
    if (result.status === "verified") {
      const status = await fetchPartnerStatus(partnerSession);
      if (status.state !== "passed") {
        setPassportError("We could not verify this passport. Please try again.");
        return;
      }
      setIdNumber(status.passportNumber);
      setIdMethod("passport");
      setStep("review_details");
    } else {
      setPassportError(result.reason === "expired" ? "This passport has expired. Use a valid passport to continue." : "We could not verify this passport. Please try again.");
    }
  }

  function handleCaptureSelfie(imageDataUrl: string) {
    setSelfieImage(imageDataUrl);
    setSelfieMismatch(false);
    setBusy(true);
    setTimeout(() => {
      setBusy(false);
      if (niaOutcome === "no_match") {
        // The photo stays on screen with a red cross; Try Again retakes it.
        setSelfieMismatch(true);
        return;
      }
      setIdNumber(ghanaCard);
      setStep("review_details");
    }, 800);
  }

  function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!password) {
      setErrorMsg("Please enter a password.");
      return;
    }
    // Demo: 00000 or 000000 triggers error state
    if (password === "00000" || password === "000000") {
      setErrorMsg("That password cannot be used. Choose another.");
      return;
    }
    if (!confirmPassword) {
      setErrorMsg("Please confirm your password.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg("Passwords do not match.");
      return;
    }
    setErrorMsg("");
    // A short pause (with a spinner) so steps don't snap past each other.
    setBusy(true);
    window.setTimeout(() => {
      setBusy(false);
      setPinDigits(["", "", "", ""]);
      setStep("pin");
    }, 600);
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
    setBusy(true);
    window.setTimeout(() => {
      setBusy(false);
      setStep("confirm_pin");
    }, 500);
  }

  function restartPin(note = "") {
    setPinMisses(0);
    setPinDigits(["", "", "", ""]);
    setConfirmPinDigits(["", "", "", ""]);
    setErrorMsg("");
    setPinNote(note);
    setStep("pin");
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
    setBusy(true);

    // PIN confirmed! Complete onboarding into the dashboard (referral & source modals show over blurred dashboard)
    window.setTimeout(() => {
      // Funding is offered on the dashboard, right after the referral code.
      setPendingFundPrompt(true);
      setVerifiedMobile(mobile);
      setPendingReferral(true);
      setFirstRun("new");
      const actor = ACTORS[0]; // Log in as registered user
      signIn(actor);
      if (actor.profiles.length > 0) {
        selectProfile(actor.profiles[0]);
      }
      verifyMfa();
      router.push("/overview");
    }, 600);
  }

  function handleBackStep() {
    setErrorMsg("");
    setBusy(false);
    if (step === "confirm_pin") {
      setConfirmPinDigits(["", "", "", ""]);
      setStep("pin");
    } else if (step === "pin") {
      setPinDigits(["", "", "", ""]);
      setStep("password");
    } else if (step === "password") {
      setPassword("");
      setConfirmPassword("");
      setDigits(Array(OTP_LENGTH).fill(""));
      setCountdown(RESEND_SECONDS);
      setStep("otp");
    } else if (step === "otp") {
      setDigits(Array(OTP_LENGTH).fill(""));
      setStep("review_details");
    } else if (step === "review_details" && idMethod === "passport") {
      setStep("ghana_card");
      setGhanaCardState("entry");
      setIdNumber("");
      setIdMethod("ghana_card");
    } else if (step === "review_details") {
      setSelfieImage(null);
      setStep("selfie");
    } else if (step === "selfie") {
      setStep("ghana_card");
    } else {
      router.push("/register");
    }
  }

  return (
    <AuthLayout
      title={
        step === "ghana_card"
          ? "Verify Your Identity"
          : step === "selfie"
          ? "Selfie Match"
          : step === "review_details"
          ? "Complete Your Details"
          : step === "otp"
          ? "Confirm Your Code"
          : step === "password"
          ? "Create Your Password"
          : step === "pin"
          ? "Set Your PIN"
          : "Confirm Your PIN"
      }
      description={
        step === "ghana_card"
          ? "Choose a Ghana Card or passport to verify your identity."
          : step === "selfie"
          ? "Center your face in the circle."
          : step === "review_details"
          ? "Enter your title, email and mobile number."
          : step === "otp"
          ? <>A 6-digit code has been sent to {maskMobile(displayGhanaMobile(mobile))}.<br />Please enter the code below.</>
          : step === "password"
          ? "Choose a password you will remember."
          : step === "pin"
          ? "Set a 4-digit PIN for secure access."
          : "Re-enter your 4-digit PIN to confirm."
      }
      onBack={handleBackStep}
      backLabel="Back to previous step"
      stepProgress={{
        current: stepNumberMap[step],
        total: 7,
      }}
      width={step === "review_details" ? "default" : "compact"}
      animateHeight={true}
    >
      {/* STEP 1: Choose an ID to verify */}
      {step === "ghana_card" && !idChoiceMade && (
        <div className="flex flex-col gap-3">
          <ChoiceRow
            icon={<IdCard size={18} />}
            title="With Ghana Card"
            description="Verify with your Ghana Card and a selfie."
            onClick={() => {
              setIdMethod("ghana_card");
              setErrorMsg("");
              setIdNumber("");
            }}
          />
          <ChoiceRow
            icon={<Passport size={18} />}
            title="With Passport"
            description="For customers onboarding from outside Ghana."
            onClick={() => {
              setPassportError("");
              setPassportModalOpen(true);
            }}
          />
          <TermsAgreement checked={acceptedTerms} onCheckedChange={setAcceptedTerms} terms={PERSONAL_TERMS} />
          {!acceptedTerms && <TermsHint className="text-center" />}
        </div>
      )}

      {step === "ghana_card" && idChoiceMade && idMethod === "ghana_card" && ghanaCardState === "entry" && (
        <form onSubmit={handleGhanaCardSubmit} className="flex flex-col gap-4">
          <Field label="Ghana Card Number" htmlFor="ghanaCard">
            <GhanaCardInput id="ghanaCard" value={ghanaCard} onValueChange={setGhanaCard} required />
          </Field>
          <AlertToast when={errorMsg} message={errorMsg} />
          <KeyboardDock>
            <Button type="submit" size="xl" disabled={!acceptedTerms} loading={busy} className="w-full">Verify Ghana Card</Button>
          </KeyboardDock>
        </form>
      )}

      {/* STEP 2: Selfie / Photo Capture */}
      {step === "selfie" && idMethod === "ghana_card" && ghanaCardState === "selfie" && (
        <StateSwitcher
          states={NIA_SELFIE_OUTCOMES}
          labels={NIA_SELFIE_OUTCOME_LABELS}
          value={niaOutcome}
          onChange={setNiaOutcome}
          section="NIA"
          label="Selfie match result"
        />
      )}

      {step === "selfie" && idMethod === "ghana_card" && ghanaCardState === "selfie" && (
        <SelfieCapture
          onCapture={handleCaptureSelfie}
          busy={busy}
          capturedImage={selfieImage}
          onRetake={() => {
            setSelfieImage(null);
            setSelfieMismatch(false);
          }}
          dataTour="signup-selfie"
          failed={selfieMismatch}
          notice={selfieMismatch ? "The Ghana Card and the selfie do not match." : null}
          captureLabel={selfieMismatch ? "Try Again" : "Take photo"}
        />
      )}

      <PassportVerifyModal
        open={passportModalOpen}
        onOpenChange={setPassportModalOpen}
        onContinue={openPassportPartner}
        onUseGhanaCard={() => {
          setPassportModalOpen(false);
          setIdMethod("ghana_card");
        }}
      />
      <IdentityPartnerWindow
        key={partnerSession}
        open={partnerOpen}
        knownPassport={PASSPORT_PERSONA.passport}
        flashKey={partnerFlash}
        onProgress={setPartnerProgress}
        onResult={handlePassportResult}
        onClose={() => setPartnerOpen(false)}
      />
      <AlertToast when={passportError} message={passportError} />

      {step === "ghana_card" && idChoiceMade && idMethod === "ghana_card" && ghanaCardState === "entry" && (
        <Button type="button" variant="ghost" size="sm" onClick={() => setIdChoiceMade(false)}>Choose a different ID</Button>
      )}

      {/* STEP 3: Review Details */}
      {step === "review_details" && (
        <div className="flex flex-col gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-2xl border border-border/70 bg-muted/15 px-3 py-3">
              <div className="flex min-w-0 items-center gap-2">
                <div className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/15 text-primary">
                  {selfieImage ? (
                    <Image src={selfieImage} alt="Ransford Gyasi" width={36} height={36} unoptimized className="size-full object-cover" />
                  ) : (
                    <User size={16} />
                  )}
                </div>
                <div className="min-w-0">
                  <span className="flex min-w-0 items-center gap-1">
                    <span className="block truncate text-body font-medium text-foreground">Ransford Gyasi</span>
                    <VerifiedMark label="Verified" />
                  </span>
                  <span className="tabular text-caption text-muted-foreground">{idNumber}</span>
                </div>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="reviewTitle">Title</Label>
              <Select value={title} onValueChange={(val) => val && setTitle(val)}>
                <SelectTrigger id="reviewTitle" className="text-left flex items-center justify-between">
                  <span className={title ? undefined : "text-muted-foreground/60"}>{title || "Select title"}</span>
                </SelectTrigger>
                <SelectContent>
                  {["Mr.", "Mrs.", "Miss", "Ms.", "Dr.", "Prof."].map((t) => (
                    <SelectItem key={t} value={t} label={t}>{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="reviewEmail">Email Address</Label>
              <Input
                id="reviewEmail"
                type="email"
                autoComplete="email"
                placeholder="Enter email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={email.trim() !== "" && !detailsValid && !/^\S+@\S+\.\S+$/.test(email.trim())}
                
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="reviewId">Passport or Ghana Card Number</Label>
              <Input
                id="reviewId"
                value={idNumber}
                readOnly
                required
                aria-invalid={!idNumber.trim()}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="reviewMobile">Mobile Number</Label>
              <PhoneInput
                id="reviewMobile"
                value={mobile}
                country={country}
                onCountryChange={(code) => {
                  setCountry(code);
                  setMobile("");
                }}
                onValueChange={setMobile}
                placeholder="Enter mobile number"
              />
              <p className="px-0.5 text-caption text-muted-foreground">We will send a verification code to this number.</p>
            </div>
          </div>

      <Button
            type="button"
            variant="default"
            size="md"
            data-tour="signup-review"
            onClick={handleVerifyDetails}
            disabled={!detailsValid || !idNumber.trim()}
            loading={busy}
            className="mt-3 w-full"
          >
            Verify Mobile Number
          </Button>
        </div>
      )}

      {/* STEP 4: OTP Verification */}
      {step === "otp" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleOtpSubmit();
          }}
          className="flex flex-col gap-5"
        >
          <div data-tour="signup-otp">
            <OtpInput
              value={digits}
              onChange={(next) => {
                setDigits(next);
                if (errorMsg) setErrorMsg("");
              }}
              onComplete={(code) => handleOtpSubmit(code)}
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

          {/* Recovery path */}
          <div className="flex flex-col items-center gap-4">
            <button
              type="button"
              disabled={countdown > 0}
              onClick={() => {
                setCountdown(RESEND_SECONDS);
                setErrorMsg("");
              }}
              className="text-body text-foreground underline underline-offset-4 transition-colors hover:text-foreground/80 disabled:text-muted-foreground disabled:no-underline disabled:cursor-default cursor-pointer"
            >
              {countdown > 0 ? (
                <>
                  Resend code in <span className="tabular">{countdown}s</span>
                </>
              ) : (
                "Resend code"
              )}
            </button>

            <p className="text-center text-body text-muted-foreground">
              Dial <a href="tel:*422*11%23" className="tabular font-medium text-foreground underline underline-offset-4 hover:text-foreground/80">*422*11#</a> to retrieve your code
            </p>
          </div>

          {busy && (
            <div className="flex items-center justify-center gap-2 py-1 text-body text-muted-foreground">
              <AppLoader size={16} />
              <span>Verifying code...</span>
            </div>
          )}


          <StaySafeNote />
        </form>
      )}

      {/* STEP 5: Set up Password — same fields, rules and remember-device offer as activation */}
      {step === "password" && (
        <form onSubmit={handlePasswordSubmit} className="flex flex-col gap-4">
          <NewPasswordFields
            password={password}
            confirm={confirmPassword}
            onPasswordChange={(v) => {
              setPassword(v);
              if (errorMsg) setErrorMsg("");
            }}
            onConfirmChange={(v) => {
              setConfirmPassword(v);
              if (errorMsg) setErrorMsg("");
            }}
            autoFocus
          />

          <AlertToast when={errorMsg} message={errorMsg} />

          <KeyboardDock>
            <Button
              type="submit"
              variant="default"
              size="md"
              data-tour="signup-password"
              disabled={!newPasswordReady(password, confirmPassword)} loading={busy}
              className="mt-2 w-full"
            >
              Proceed
            </Button>
          </KeyboardDock>
        </form>
      )}

      {/* STEP 6: Set PIN */}
      {step === "pin" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handlePinSubmit();
          }}
          className="flex flex-col items-center gap-5"
        >
          <div className="w-full" data-tour="signup-pin">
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

      {/* STEP 7: Confirm PIN */}
      {step === "confirm_pin" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleConfirmPinSubmit();
          }}
          className="flex flex-col items-center gap-5"
        >
          <div className="w-full" data-tour="signup-confirm-pin">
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
              <span>Setting up account...</span>
            </div>
          )}

        </form>
      )}

    </AuthLayout>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-background" />}>
      <SignupContent />
    </Suspense>
  );
}
