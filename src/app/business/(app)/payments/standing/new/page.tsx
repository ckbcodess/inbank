import { Suspense } from "react";
import StandingOrderForm from "@/components/corporate/payments/StandingOrderForm";

export default function NewBusinessStandingOrderPage() {
  // The form reads `?from=` (the account the person came from), which needs a Suspense boundary.
  return (
    <Suspense>
      <StandingOrderForm />
    </Suspense>
  );
}
