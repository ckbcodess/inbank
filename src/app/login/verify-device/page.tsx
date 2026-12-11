"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Laptop, MapPin } from "@/components/ui/icons";
import { AlertToast } from "@/components/ui/alert-toast";
import { InlineError } from "@/components/ui/inline-error";
import { AppLoader } from "@/components/ui/loader";
import AuthLayout from "@/components/auth/AuthLayout";
import SelfieCapture from "@/components/auth/SelfieCapture";
import StaySafeNote from "@/components/auth/StaySafeNote";
import OtpInput, { OTP_LENGTH } from "@/components/auth/OtpInput";
import { OtpHelp } from "@/components/payments/OtpHelp";
import { OTP_SHORTCODE, PIN_LENGTH, REGISTERED_PHONE, useAuthorisation } from "@/components/payments/useAuthorisation";
import { homePathForProfile } from "@/lib/navigation";
import { isBusinessProfile } from "@/lib/profile";
import { useSession, useSessionHydrated } from "@/lib/session-store";
import { peekVerifyAtLogin, setNewDeviceSignIn, thisDeviceName } from "@/lib/device-trust";

type Stage = "selfie" | "code";

/**
 * The second step of a log-in. Every customer enters their 4-digit PIN after the mobile number (or email) and
 * password; no one-time code is sent at log-in. From a browser we don't know (`?device=new`, or the Dev Mode switch) a
 * selfie comes first, then the step, and the copy says why so the person can tell whether it was them. Business
 * users on a new device still get the one-time code in that case (not changed).
 *
 * Prototype: the selfie always matches, and the demo code is 000000 (see `useAuthorisation`). A real bank matches the
 * selfie against the Ghana Card photo on file, and has a retry and branch path for a mismatch (not built yet).
 */
function VerifyContent({ newDevice }: { newDevice: boolean }) {
  const router = useRouter();
  const { actor, verifyMfa } = useSession();
  const hydrated = useSessionHydrated();
  // Rendered only once the session is known (see below), so the method is right from the first frame.
  const usesPin = actor ? !isBusinessProfile(actor.profiles[0]) || !newDevice : false;
  const auth = useAuthorisation(usesPin ? "pin" : "otp");

  const [stage, setStage] = useState<Stage>(newDevice ? "selfie" : "code");
  const [selfieImage, setSelfieImage] = useState<string | null>(null);
  const [checkingSelfie, setCheckingSelfie] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [shortcodeOpen, setShortcodeOpen] = useState(false);

  function handleSelfie(image: string) {
    setSelfieImage(image);
    setCheckingSelfie(true);
    window.setTimeout(() => {
      setCheckingSelfie(false);
      setStage("code");
    }, 800);
  }

  function handleComplete(code: string) {
    if (!actor || verifying || !auth.verify(code)) return;
    setVerifying(true);
    window.setTimeout(() => {
      if (newDevice) setNewDeviceSignIn(thisDeviceName());
      verifyMfa();
      router.push(actor.shell === "admin" ? "/admin" : homePathForProfile(actor.profiles[0]));
    }, 500);
  }

  if (!hydrated || !actor) return null;

  const isCode = stage === "code";

  return (
    <AuthLayout
      businessBanner={isBusinessProfile(actor.profiles[0])}
      title={!isCode ? "Confirm It is You" : usesPin ? "Enter Your PIN" : "Enter Your Code"}
      description={
        !isCode ? (
          "We noticed you are trying to login from a different device. For your account security, complete the verification process to proceed."
        ) : usesPin ? (
          "Enter your 4-digit PIN to log in."
        ) : (
          <>
            We sent a 6-digit code to <span className="tabular whitespace-nowrap text-foreground">{REGISTERED_PHONE}</span>
          </>
        )
      }
      swap={isCode ? { show: shortcodeOpen, title: <a href={`tel:${OTP_SHORTCODE.replace("#", "%23")}`}>{OTP_SHORTCODE}</a>, description: "Dial it on your phone to see your code" } : undefined}
      onBack={
        isCode && newDevice
          ? () => {
              setSelfieImage(null);
              setStage("selfie");
            }
          : undefined
      }
      backHref={isCode && newDevice ? undefined : isBusinessProfile(actor.profiles[0]) ? "/login?type=business" : "/login"}
      backLabel={isCode && newDevice ? "Back" : "Back to login"}
    >
      {/* What we saw: so the person can tell if it was them. */}
      {!isCode && (
        <div data-tour="mfa-device-info" className="mb-5 rounded-2xl border border-primary/20 bg-primary/5 p-3 text-left space-y-2">
          <div className="flex items-center gap-2 text-body font-medium text-foreground">
            <Laptop size={17} className="text-primary" />
            <span>{thisDeviceName()}</span>
          </div>
          <div className="flex items-center gap-2 text-caption text-muted-foreground">
            <MapPin size={15} />
            <span>Accra, Greater Accra · IP 154.160.22.84</span>
          </div>
        </div>
      )}

      {!isCode ? (
        <SelfieCapture
          onCapture={handleSelfie}
          busy={checkingSelfie}
          capturedImage={selfieImage}
          onRetake={() => setSelfieImage(null)}
          dataTour="mfa-selfie"
        />
      ) : (
        <div className="flex flex-col items-center gap-5">
          <div data-tour="mfa-code">
            <OtpInput
              key={auth.method}
              value={usesPin ? auth.pin : auth.otp}
              onChange={usesPin ? auth.setPin : auth.setOtp}
              length={usesPin ? PIN_LENGTH : OTP_LENGTH}
              mask={usesPin}
              autoFocus
              disabled={verifying}
              invalid={auth.state === "error"}
              onComplete={(code) => window.setTimeout(() => handleComplete(code), 150)}
            />
          </div>

          <InlineError
            message={
              auth.state === "error"
                ? usesPin
                  ? "That PIN is not right. Please try again."
                  : "That code is not right or has expired. Resend it below."
                : undefined
            }
            className="-mt-2"
          />
          <AlertToast when={auth.state === "resent"} kind="success" message={`A new 6-digit code has been sent to ${REGISTERED_PHONE}.`} />

          {verifying ? (
            <div className="flex items-center justify-center gap-2 text-body text-muted-foreground">
              <AppLoader size={16} />
              <span>Logging you in...</span>
            </div>
          ) : usesPin ? (
            <Link
              href="/login/forgot-pin"
              className="text-body text-foreground underline decoration-foreground/30 underline-offset-4 transition-colors duration-hover hover:decoration-foreground"
            >
              Forgot PIN?
            </Link>
          ) : (
            <OtpHelp resend={auth.resend} onResend={auth.requestResend} shortcodeOpen={shortcodeOpen} onShortcodeOpenChange={setShortcodeOpen} />
          )}
          <StaySafeNote />
        </div>
      )}
    </AuthLayout>
  );
}

function VerifyStep() {
  const router = useRouter();
  const params = useSearchParams();
  const hydrated = useSessionHydrated();
  const { actor } = useSession();

  useEffect(() => {
    if (hydrated && !actor) router.replace("/login");
  }, [hydrated, actor, router]);

  if (!hydrated || !actor) return null;
  return <VerifyContent newDevice={params.get("device") === "new" || peekVerifyAtLogin()} />;
}

export default function MfaPage() {
  return (
    <Suspense>
      <VerifyStep />
    </Suspense>
  );
}
