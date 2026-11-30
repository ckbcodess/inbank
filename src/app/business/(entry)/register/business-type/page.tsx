"use client";

/**
 * Business type (/business/register/business-type): asked of GCB account holders only. Each answer opens the online
 * request for that kind of business (/business/register/sole-proprietor or /business/register/company).
 */

import { useRouter } from "next/navigation";
import { Building2, Store } from "@/components/ui/icons";
import AuthLayout from "@/components/auth/AuthLayout";
import ChoiceTile from "@/components/auth/ChoiceTile";

export default function BusinessTypePage() {
  const router = useRouter();

  return (
    <AuthLayout
      title="Your Business Type"
      backHref="/business/register"
      backLabel="Back to registration options"
      width="compact"
    >
      <div className="flex flex-col gap-2">
        <ChoiceTile
          icon={Store}
          label="Sole Proprietor"
          line="Registered in your own name."
          onClick={() => router.push("/business/register/sole-proprietor")}
        />
        <ChoiceTile
          icon={Building2}
          label="Company or Organisation"
          line="Limited company, partnership, NGO and others."
          onClick={() => router.push("/business/register/company")}
        />
      </div>
    </AuthLayout>
  );
}
