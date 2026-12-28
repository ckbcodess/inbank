import { LoansHome } from "@/components/loans/LoansHome";
import LoadingReveal from "@/components/states/LoadingReveal";

function LoadingScreen() {
  return <LoansHome loading />;
}

export default function Loading() {
  return (
    <LoadingReveal>
      <LoadingScreen />
    </LoadingReveal>
  );
}
