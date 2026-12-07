import { InvestHome } from "@/components/invest/InvestHome";
import LoadingReveal from "@/components/states/LoadingReveal";

function LoadingScreen() {
  return <InvestHome loading />;
}

export default function Loading() {
  return (
    <LoadingReveal>
      <LoadingScreen />
    </LoadingReveal>
  );
}
