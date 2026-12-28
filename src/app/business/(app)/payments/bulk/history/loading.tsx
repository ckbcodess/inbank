import { ListPageSkeleton } from "@/components/states/PageSkeletons";
import LoadingReveal from "@/components/states/LoadingReveal";

export default function Loading() {
  return (
    <LoadingReveal>
      <ListPageSkeleton />
    </LoadingReveal>
  );
}
