import { Suspense } from "react";
import ConfirmRequest from "@/components/corporate/onboarding/ConfirmRequest";

export default function ConfirmRequestPage() {
  return (
    <Suspense fallback={null}>
      <ConfirmRequest />
    </Suspense>
  );
}
