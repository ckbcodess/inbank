import { DashboardSkeleton } from "@/components/states/PageSkeletons";
import LoadingReveal from "@/components/states/LoadingReveal";

/** The same shape as personal Home: greeting, hero, panels on the sheet. */
function LoadingScreen() {
  return <DashboardSkeleton />;
}

export default function Loading() {
  return (
    <LoadingReveal>
      <LoadingScreen />
    </LoadingReveal>
  );
}
