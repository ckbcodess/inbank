"use client";

/**
 * Confirm a request your Relationship Manager started (/business/register/confirm; bank call, 2026-12-18: an RM-initiated
 * request needs a confirmation by the requesting party). A signatory opens the link sent to the business's email on file,
 * reads what was captured on their behalf, and either confirms it with a one-time code sent to their mobile or says it is
 * not right. They can't edit it: only the RM can, and any edit voids a confirmation. Channels sees the request only after
 * it is confirmed. The page is a Dev Mode state for now: nothing is read from the store, and `?state=` jumps to a screen
 * (review, code, confirmed, declined, expired). Demo: any six digits work; 000000 is a wrong code.
 */

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, Clock, Undo2 } from "@/components/ui/icons";
import AuthLayout from "@/components/auth/AuthLayout";
import StaySafeNote from "@/components/auth/StaySafeNote";
import OtpInput, { OTP_LENGTH } from "@/components/auth/OtpInput";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { InlineError } from "@/components/ui/inline-error";
import { Textarea } from "@/components/ui/textarea";
import { KeyboardDock } from "@/components/ui/keyboard-dock";

type Screen = "review" | "code" | "confirmed" | "declined" | "expired";

/** What the RM captured for the business. Sample data; a real one is read from the request. */
const REQUEST = {
  reference: "ENR-2026-0931",
  company: "Adinkra Textiles Ltd",
  rm: "Kwame Asante",
  sentTo: "Esi Owusu · •••• •• 4821",
  accounts: ["Adinkra Textiles Operations · •••• 7890", "Adinkra Textiles USD · •••• 7902"],
  people: [
    { name: "Adwoa Mensah", roles: "Initiator" },
    { name: "Kofi Boateng", roles: "Authorizer" },
    { name: "Esi Owusu", roles: "Super Admin" },
  ],
} as const;

const RESEND_SECONDS = 30;
const SCREENS: readonly Screen[] = ["review", "code", "confirmed", "declined", "expired"] as const;

export default function ConfirmRequest() {
  const router = useRouter();
  const params = useSearchParams();
  const fromUrl = params.get("state") as Screen | null;
  const [screen, setScreen] = useState<Screen>(fromUrl && SCREENS.includes(fromUrl) ? fromUrl : "review");
  const [digits, setDigits] = useState<string[]>(Array(OTP_LENGTH).fill(""));
  const [codeError, setCodeError] = useState("");
  const [busy, setBusy] = useState(false);
  const [countdown, setCountdown] = useState(RESEND_SECONDS);
  const [reason, setReason] = useState("");
  const [saying, setSaying] = useState(false);

  // Dev Mode changes ?state= while the page is open.
  useEffect(() => {
    if (fromUrl && SCREENS.includes(fromUrl)) setScreen(fromUrl);
  }, [fromUrl]);

  useEffect(() => {
    if (screen !== "code" || countdown <= 0) return;
    const t = window.setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => window.clearTimeout(t);
  }, [screen, countdown]);

  function toCode() {
    setDigits(Array(OTP_LENGTH).fill(""));
    setCodeError("");
    setCountdown(RESEND_SECONDS);
    setScreen("code");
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
      setScreen("confirmed");
    }, 600);
  }

  if (screen === "expired") {
    return (
      <AuthLayout
        icon={Clock}
        align="center"
        title="This Link Has Expired"
        description={`Ask ${REQUEST.rm} to send you a new one. Nothing has been sent to the bank.`}
        width="compact"
      >
        <Button size="xl" className="w-full" variant="outline" onClick={() => router.push("/login?type=business")}>
          Back to Log In
        </Button>
      </AuthLayout>
    );
  }

  if (screen === "confirmed") {
    return (
      <AuthLayout
        icon={Check}
        align="center"
        title="Request Confirmed"
        description={`Thank you. ${REQUEST.rm} has been told, and your request is now with the bank. We will email the business as it moves.`}
        width="compact"
      >
        <p className="text-center text-body text-muted-foreground tabular">{REQUEST.reference}</p>
      </AuthLayout>
    );
  }

  if (screen === "declined") {
    return (
      <AuthLayout
        icon={Undo2}
        align="center"
        title="We Have Told Your Relationship Manager"
        description={`${REQUEST.rm} will correct the request and send you a new link. Nothing has been sent to the bank.`}
        width="compact"
      >
        <p className="text-center text-body text-muted-foreground tabular">{REQUEST.reference}</p>
      </AuthLayout>
    );
  }

  if (screen === "code") {
    return (
      <AuthLayout
        title="Enter the Code"
        description={`We sent a 6-digit code to ${REQUEST.sentTo.split(" · ")[1]}, the mobile the bank holds for ${REQUEST.sentTo.split(" · ")[0]}.`}
        onBack={() => setScreen("review")}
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
      title="Confirm Your Request"
      description={`${REQUEST.rm} from GCB Bank started this request for ${REQUEST.company}. Check it is right.`}
      width="compact"
    >
      <div className="flex flex-col gap-6">
        <section className="flex flex-col gap-2">
          <h2 className="text-h4 font-medium text-foreground">Accounts</h2>
          <ul className="flex flex-col gap-1">
            {REQUEST.accounts.map((a) => (
              <li key={a} className="text-body text-foreground tabular">
                {a}
              </li>
            ))}
          </ul>
        </section>
        <section className="flex flex-col gap-2">
          <h2 className="text-h4 font-medium text-foreground">People</h2>
          <ul className="flex flex-col gap-1">
            {REQUEST.people.map((p) => (
              <li key={p.name} className="flex justify-between gap-4 text-body">
                <span className="text-foreground">{p.name}</span>
                <span className="text-muted-foreground">{p.roles}</span>
              </li>
            ))}
          </ul>
        </section>

        {saying ? (
          <div className="flex flex-col gap-4">
            <Field label="What Is Not Right?" htmlFor="confirm-reason" optional>
              <Textarea id="confirm-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example, Kofi should be an Initiator" />
            </Field>
            <Button size="xl" className="w-full" variant="outline" onClick={() => setScreen("declined")}>
              Send to My Relationship Manager
            </Button>
            <button
              type="button"
              onClick={() => setSaying(false)}
              className="cursor-pointer self-center text-body text-muted-foreground transition-colors duration-hover hover:text-foreground"
            >
              Back
            </button>
          </div>
        ) : (
          <KeyboardDock>
            <div className="flex flex-col gap-3">
              <p className="text-body text-muted-foreground">
                Confirming sends it to the bank. You can&apos;t change it here; if something is wrong, say so and {REQUEST.rm} will correct it.
              </p>
              <Button size="xl" className="w-full" onClick={toCode}>
                Confirm With a Code
              </Button>
              <button
                type="button"
                onClick={() => setSaying(true)}
                className="cursor-pointer self-center text-body text-foreground underline underline-offset-4 transition-colors duration-hover hover:text-foreground/80"
              >
                This isn&apos;t right
              </button>
            </div>
          </KeyboardDock>
        )}
      </div>
    </AuthLayout>
  );
}
