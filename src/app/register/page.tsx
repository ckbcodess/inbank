"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Landmark, Plus, UserCheck } from "@/components/ui/icons";
import AuthLayout from "@/components/auth/AuthLayout";
import ChoiceRow from "@/components/auth/ChoiceRow";
import OpenGcbAccountDialog from "@/components/auth/OpenGcbAccountDialog";

export default function GetStartedPage() {
  const router = useRouter();

  // Screen 1: How will you like to register?
  // Screen 2: How would you like to proceed?
  const [screen, setScreen] = useState<1 | 2>(1);
  const [showCoosModal, setShowCoosModal] = useState(false);

  const loginLine = (
    <p className="text-center text-body text-muted-foreground">
      Already registered?{" "}
      <Link
        href="/login"
        className="relative font-medium text-foreground underline decoration-foreground/30 underline-offset-4 transition-colors duration-hover after:absolute after:-inset-2 hover:decoration-foreground"
      >
        Log In
      </Link>
    </p>
  );

  return (
    <>
      <AuthLayout
        title={
          screen === 1
            ? "How Would You Like to Register?"
            : "How Would You Like to Get Started?"
        }
        description={
          screen === 1
            ? "Select the option that best describes your relationship with GCB."
            : "Choose how you would like to use Internet Banking."
        }
        onBack={screen === 2 ? () => setScreen(1) : undefined}
        backHref={screen === 1 ? "/login" : undefined}
        backLabel={screen === 2 ? "Back to registration options" : "Back to login"}
        width="compact"
      >
        {screen === 1 ? (
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              {/* GCB account holder: /register/account-holder asks which ID the account was opened with */}
              <ChoiceRow
                dataTour="gs-existing"
                icon={<UserCheck size={18} />}
                title="GCB Account Holder"
                description="I already have a GCB account."
                onClick={() => router.push("/register/account-holder")}
              />
              <ChoiceRow
                dataTour="gs-new"
                icon={<Plus size={18} />}
                title="New to GCB"
                description="I do not have a GCB account."
                onClick={() => setScreen(2)}
              />
            </div>
            {loginLine}
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <ChoiceRow
                dataTour="gs-cos"
                icon={<Landmark size={18} />}
                title="Open a GCB Account"
                description="Open an account and access Internet Banking."
                onClick={() => setShowCoosModal(true)}
                external
              />
              <ChoiceRow
                dataTour="gs-walletcard"
                icon={<Plus size={18} />}
                title="Use a Wallet or Card"
                description="Use mobile money or a bank card."
                onClick={() => router.push("/register/wallet-card")}
              />
            </div>
            {loginLine}
          </div>
        )}
      </AuthLayout>

      {/* COOS Redirection Confirmation Modal */}
      <OpenGcbAccountDialog
        open={showCoosModal}
        onOpenChange={setShowCoosModal}
        dataTourConfirm="gs-cos-confirm"
      />
    </>
  );
}
