import { Suspense } from "react";
import NewDepositFlow from "@/components/corporate/invest/NewDepositFlow";

export default function NewBusinessDepositPage() {
  return (
    <Suspense fallback={null}>
      <NewDepositFlow />
    </Suspense>
  );
}
