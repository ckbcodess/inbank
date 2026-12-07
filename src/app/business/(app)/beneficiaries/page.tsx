import { Suspense } from "react";
import BusinessBeneficiaries from "@/components/corporate/beneficiaries/BusinessBeneficiaries";

export default function BusinessBeneficiariesPage() {
  return (
    <Suspense fallback={null}>
      <BusinessBeneficiaries />
    </Suspense>
  );
}
