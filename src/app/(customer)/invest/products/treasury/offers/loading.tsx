import { InvestProductsSkeleton } from "@/components/states/PageSkeletons";
import LoadingReveal from "@/components/states/LoadingReveal";

function TreasuryOpenLoadingScreen() {
  return <InvestProductsSkeleton groups={2} rows={3} />;
}

export default function TreasuryOpenLoading() {
  return (
    <LoadingReveal>
      <TreasuryOpenLoadingScreen />
    </LoadingReveal>
  );
}
