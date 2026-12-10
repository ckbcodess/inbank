import { Suspense } from "react";
import BeneficiaryPaymentFlow from "@/components/corporate/payments/BeneficiaryPaymentFlow";

export default function PayToWalletPage() {
  return (
    <Suspense fallback={null}>
      <BeneficiaryPaymentFlow rail="wallet" />
    </Suspense>
  );
}
