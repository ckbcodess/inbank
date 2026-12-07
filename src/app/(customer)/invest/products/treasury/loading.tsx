import { InvestProductsSkeleton } from "@/components/states/PageSkeletons";
import LoadingReveal from "@/components/states/LoadingReveal";

function LoadingScreen() {
  return <InvestProductsSkeleton groups={2} rows={2} action />;
}

export default function Loading() {
  return (
    <LoadingReveal>
      <LoadingScreen />
    </LoadingReveal>
  );
}
