"use client";

/**
 * Business registration, first screen (/business/register): does the business already bank with GCB? New to GCB opens
 * the bank's account opening portal, as personal does. Account holders go on to the business type question
 * (/business/register/business-type), then the online request for their kind of business.
 */

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, UserCheck } from "@/components/ui/icons";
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
          </div>

          <p className="text-center text-body text-muted-foreground">
            Already registered?{" "}
            <Link
              href="/login?type=business"
              className="relative font-medium text-foreground underline decoration-foreground/30 underline-offset-4 transition-colors duration-hover after:absolute after:-inset-2 hover:decoration-foreground"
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
