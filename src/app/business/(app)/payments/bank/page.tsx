import { Suspense } from "react";
import SupplierPaymentFlow from "@/components/corporate/payments/SupplierPaymentFlow";

export default function PayToBankPage() {
  return (
    <Suspense fallback={null}>
      <SupplierPaymentFlow rail="bank" />
    </Suspense>
  );
}
