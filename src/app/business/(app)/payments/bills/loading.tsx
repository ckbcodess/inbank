import { FormPageSkeleton } from "@/components/states/PageSkeletons";
import LoadingReveal from "@/components/states/LoadingReveal";

function LoadingScreen() {
  return <FormPageSkeleton fields={4} />;
}

export default function Loading() {
  return (
    <LoadingReveal>
      <LoadingScreen />
    </LoadingReveal>
  );
}
