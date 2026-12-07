import { DetailPageSkeleton } from "@/components/states/PageSkeletons";
import LoadingReveal from "@/components/states/LoadingReveal";

function LoadingScreen() {
  return <DetailPageSkeleton />;
}

export default function Loading() {
  return (
    <LoadingReveal>
      <LoadingScreen />
    </LoadingReveal>
  );
}
