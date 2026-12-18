import { FormPageSkeleton } from "@/components/states/PageSkeletons";
import LoadingReveal from "@/components/states/LoadingReveal";

export default function Loading() {
  return (
    <LoadingReveal>
      <FormPageSkeleton />
    </LoadingReveal>
  );
}
