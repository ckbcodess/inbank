"use client";

import { InlineError } from "@/components/ui/inline-error";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Building2, Eye, EyeOff, User } from "@/components/ui/icons";
import { Button } from "@/components/ui/button";
import { KeyboardDock } from "@/components/ui/keyboard-dock";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Label } from "@/components/ui/label";
import AuthLayout from "@/components/auth/AuthLayout";
import { useSession } from "@/lib/session-store";
import { ACTORS, findActorByPhone } from "@/lib/mock-data";
import { toLocalMobile } from "@/lib/phone";
import type { Actor } from "@/lib/roles";
import { findLegacyUser } from "@/lib/migration";
import { BUSINESS_SIGN_IN_OPEN, RETAIL_SIDE_OPEN, RETAIL_SWITCHER_OPEN, signInOpenFor } from "@/lib/launch";
import { WorkInProgress } from "@/components/states/WorkInProgress";

import { Field } from "@/components/ui/field";
type LoginState = "idle" | "submitting" | "error";

/** A business login is found by email, among the business actors only. */
function findBusinessActorByEmail(email: string): Actor | undefined {
  const wanted = email.trim().toLowerCase();
  return wanted ? ACTORS.find((a) => a.role.startsWith("CORPORATE_") && a.email.toLowerCase() === wanted) : undefined;
}

function LoginForm({ initialType }: { initialType?: "personal" | "business" }) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [bankingType, setBankingType] = useState<"personal" | "business">(() => {
    if (initialType) return initialType;
    return !RETAIL_SIDE_OPEN || searchParams.get("type") === "business" ? "business" : "personal";
  });
  const { signIn } = useSession();
  // Set when login is closed: the form is replaced by the work-in-progress screen.
  const [closed, setClosed] = useState(false);
  // The launch switches in lib/launch.ts control which login doors are available.
  const doorOpen = bankingType === "business" ? BUSINESS_SIGN_IN_OPEN : RETAIL_SIDE_OPEN;

  const [mobile, setMobile] = useState("");
  const [country, setCountry] = useState("GH");
  const business = bankingType === "business";
  // Business logs in with an email address; personal keeps the mobile number.
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [state, setState] = useState<LoginState>(() => (searchParams.get("state") === "error" ? "error" : "idle"));

  useEffect(() => {
    // Only canonicalise /login itself — never redirect away when LoginView is embedded under the / splash screen.
    if (initialType || pathname !== "/login") return;
    if (!RETAIL_SIDE_OPEN && searchParams.get("type") !== "business") {
      router.replace("/login?type=business");
    }
  }, [initialType, pathname, router, searchParams]);

  function handleTypeChange(nextType: "personal" | "business") {
    setBankingType(nextType);
    setMobile("");
    setEmail("");
    setCountry("GH");
    setPassword("");
    setState("idle");
    const params = new URLSearchParams(window.location.search);
    params.set("type", nextType);
    router.replace(`/login?${params.toString()}`);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setState("submitting");

    window.setTimeout(() => {
      // A closed door shows the work-in-progress screen, whatever credentials were entered.
      if (!doorOpen) {
        setClosed(true);
        return;
      }
      // An old internet-banking customer: this person is moving to the new system. Legacy users are found by mobile.
      if (!business && findLegacyUser(mobile)) {
        router.push(`/login/migrate?user=${encodeURIComponent(toLocalMobile(mobile))}`);
        return;
      }
      const actor = business ? findBusinessActorByEmail(email) : findActorByPhone(mobile);
      if (!actor) {
        // Fallback for prototype testing: allow login if the number matches a demo persona or default actor
        const defaultActor =
          bankingType === "business"
            ? (ACTORS.find((a) => a.role.startsWith("CORPORATE_")) ?? ACTORS[5])
            : (ACTORS.find((a) => a.id === "u-retail") ?? ACTORS[0]);
        if (!signInOpenFor(defaultActor)) {
          setClosed(true);
          return;
        }
        continueWith(defaultActor);
        return;
      }
      if (!signInOpenFor(actor)) {
        setClosed(true);
        return;
      }
      continueWith(actor);
    }, 600);
  }

  /** Every password log-in has a second step: a PIN (personal and business). */
  function continueWith(actor: Actor) {
    signIn(actor);
    router.push("/login/verify-device");
  }

  if (closed) {
    return <SignInClosed onBack={() => setClosed(false)} />;
  }

  return (
    <AuthLayout
      businessBanner={business}
      vAlign="center"
      title={bankingType === "business" ? "GCB Business Internet Banking" : "GCB Personal Internet Banking"}
      width="compact"
      footer={
        // A business request saved part way is picked up from here, on any device. It sits under the card, apart from
        // logging in (designer, 2026-12-07).
        business ? (
          <div className="flex justify-center">
            <Link
              href="/business/register/continue"
              className="text-body text-muted-foreground underline underline-offset-4 transition-colors duration-hover hover:text-foreground"
            >
              Started an application? Resume here
            </Link>
          </div>
        ) : undefined
      }
      pageFooter={
        // Where business login is open, each door links to the other, at the foot of the page.
        // Live, the footer switch is the retail switcher, so it stays off there: business is the only door.
        RETAIL_SWITCHER_OPEN && (business || BUSINESS_SIGN_IN_OPEN) && (
          <button
            type="button"
            data-tour={business ? "entry-personal" : "entry-business"}
            onClick={() => handleTypeChange(business ? "personal" : "business")}
            className="inline-flex items-center gap-2 text-caption font-medium text-muted-foreground transition-[color,opacity] duration-hover after:absolute after:-inset-3 relative hover:text-foreground active:opacity-70 underline underline-offset-4 cursor-pointer"
          >
            {business ? (
              <>
                <User size={13.5} className="shrink-0" />
                <span>Switch to Personal Banking</span>
              </>
            ) : (
              <>
                <Building2 size={13.5} className="shrink-0" />
                <span>Switch to Business Banking</span>
              </>
            )}
          </button>
        )
      }
    >
      <form onSubmit={handleSubmit} className="flex flex-col">
        {/* Fields Group */}
        <div className="flex flex-col gap-3">
          {business ? (
            <Field label="Email Address" htmlFor="email">
              <Input
                id="email"
                type="email"
                autoComplete="username"
                placeholder="Enter your email address"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (state === "error") setState("idle");
                }}
                required
              />
            </Field>
          ) : (
          <Field label="Mobile Number" htmlFor="mobile">
            <PhoneInput
              id="mobile"
              autoComplete="username"
              value={mobile}
              country={country}
              onCountryChange={(code) => {
                setCountry(code);
                setMobile("");
                if (state === "error") setState("idle");
              }}
              onValueChange={(v) => {
                setMobile(v);
                if (state === "error") setState("idle");
              }}
              required
            />
          </Field>
          )}

          {/* Password Input */}
          <div className="flex flex-col gap-2">
            <Label htmlFor="password">
              Password
            </Label>
            <div className={`relative ${state === "error" ? "animate-pin-shake" : ""}`}>
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (state === "error") setState("idle");
                }}
                className="pr-12"
                aria-invalid={state === "error"}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                // Keeps the caret in the field while the password is shown or hidden.
                onMouseDown={(e) => e.preventDefault()}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-2 top-1/2 -translate-y-1/2 flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-[color,background-color,scale] duration-hover after:absolute after:-inset-1 hover:text-foreground hover:bg-muted/50 active:scale-95 cursor-pointer"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <InlineError
              className="text-left text-caption"
              message={
                state === "error" &&
                (business
                  ? "The email or password entered is incorrect. Please try again."
                  : "The mobile number or password entered is incorrect. Please try again.")
              }
            />
            <Link
              href={business ? "/login/forgot-password?type=business" : "/login/forgot-password"}
              className="relative mt-1 self-end text-caption text-foreground underline decoration-foreground/30 underline-offset-4 transition-colors duration-hover after:absolute after:-inset-2 hover:decoration-foreground"
            >
              Forgot password?
            </Link>
          </div>
        </div>

        {/* Action Buttons Group */}
        <div className="mt-5 flex flex-col gap-2">
          <KeyboardDock>
            <Button
              type="submit"
              variant="default"
              size="xl"
              loading={state === "submitting"}
              className="w-full"
            >
              Log in
            </Button>
          </KeyboardDock>

          <Button
            nativeButton={false}
            render={<Link href={bankingType === "business" ? "/business/register" : "/register"} data-tour="login-get-started" />}
            variant="outline"
            size="xl"
            className="w-full"
          >
            <span>New to Internet Banking?</span> Register
          </Button>

        </div>
      </form>
    </AuthLayout>
  );
}

/** Shown in place of the login form while login is closed. Nothing is logged in. */
function SignInClosed({ onBack }: { onBack: () => void }) {
  return (
    <AuthLayout vAlign="center" title="Log in" width="compact">
      <div className="flex flex-col gap-5">
        <WorkInProgress title="Online banking login" />
        <Button variant="outline" onClick={onBack}>
          Back to log in
        </Button>
      </div>
    </AuthLayout>
  );
}

/**
 * The form reads `?type=` and `?state=` once, when it is built. Keying it on them rebuilds it whenever they change
 * while the page stays mounted (the Demo hub moves between the personal and business doors, and to the error
 * state, without leaving `/login`), so the URL and the screen can't disagree.
 */
function LoginDoor({ initialType }: { initialType?: "personal" | "business" }) {
  const params = useSearchParams();
  return <LoginForm initialType={initialType} key={`${initialType ?? params.get("type") ?? ""}|${params.get("state") ?? ""}`} />;
}

export function LoginView({ initialType }: { initialType?: "personal" | "business" }) {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-background" />}>
      <LoginDoor initialType={initialType} />
    </Suspense>
  );
}
