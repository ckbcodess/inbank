import { Suspense } from "react";
import SupplierPaymentFlow from "@/components/corporate/payments/SupplierPaymentFlow";

export default function PayToWalletPage() {
  return (
    <Suspense fallback={null}>
      <SupplierPaymentFlow rail="wallet" />
    </Suspense>
  );
}
