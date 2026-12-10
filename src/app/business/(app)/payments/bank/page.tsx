import { Suspense } from "react";
import BeneficiaryPaymentFlow from "@/components/corporate/payments/BeneficiaryPaymentFlow";

export default function PayToBankPage() {
  return (
    <Suspense fallback={null}>
      <BeneficiaryPaymentFlow rail="bank" />
    </Suspense>
  );
}
