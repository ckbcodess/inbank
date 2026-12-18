import { AuthPageSkeleton } from "@/components/states/AuthPageSkeleton";
import LoadingReveal from "@/components/states/LoadingReveal";

function LoadingScreen() {
  return <AuthPageSkeleton />;
}

export default function Loading() {
  return (
    <LoadingReveal>
      <LoadingScreen />
    </LoadingReveal>
  );
}
