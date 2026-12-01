"use client";

/**
 * Business registration, first screen (/business/register): does the business already bank with GCB? New to GCB opens
 * the bank's account opening portal, as personal does. Account holders go on to the business type question
 * (/business/register/business-type), then the online request for their kind of business.
 */

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, RotateCcw, UserCheck } from "@/components/ui/icons";
import AuthLayout from "@/components/auth/AuthLayout";
import ChoiceTile from "@/components/auth/ChoiceTile";
import OpenGcbAccountDialog from "@/components/auth/OpenGcbAccountDialog";

export default function BusinessRegisterPage() {
  const router = useRouter();
  const [showOpenAccount, setShowOpenAccount] = useState(false);

  return (
    <>
      <AuthLayout
        title="Register Your Business"
        description="Select the option that best describes your relationship with GCB."
        backHref="/login?type=business"
        backLabel="Back to login"
        width="compact"
      >
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <ChoiceTile
              icon={UserCheck}
              label="GCB Account Holder"
              line="Already banks with GCB."
              onClick={() => router.push("/business/register/business-type")}
            />
            <ChoiceTile
              icon={Plus}
              label="New to GCB"
              line="Open a business account first."
              onClick={() => setShowOpenAccount(true)}
              external
            />
            {/* Picks up a request saved part way, on any device (designer, 2026-12-01). */}
            <ChoiceTile
              icon={RotateCcw}
              label="Resume Your Application"
              line="Pick up where you left off."
              onClick={() => router.push("/business/register/continue")}
            />
          </div>

          <p className="text-center text-body text-muted-foreground">
            Already registered?{" "}
            <Link
              href="/login?type=business"
              className="font-medium text-foreground underline underline-offset-4 hover:text-foreground/80"
            >
              Log In
            </Link>
          </p>
        </div>
      </AuthLayout>

      <OpenGcbAccountDialog open={showOpenAccount} onOpenChange={setShowOpenAccount} />
    </>
  );
}
