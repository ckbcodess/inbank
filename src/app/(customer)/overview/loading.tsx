import { OverviewContent } from "@/components/dashboard/v2/OverviewContent";
import LoadingReveal from "@/components/states/LoadingReveal";

function LoadingScreen() {
  return <OverviewContent loading />;
}

export default function Loading() {
  return (
    <LoadingReveal>
      <LoadingScreen />
    </LoadingReveal>
  );
}
