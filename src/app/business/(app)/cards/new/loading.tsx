import { Bone } from "@/components/states/PageSkeletons";
import LoadingReveal from "@/components/states/LoadingReveal";

function RequestCardLoadingScreen() {
  return (
    <div role="status" aria-busy="true" className="mx-auto flex w-full max-w-[540px] flex-col gap-5">
      <span className="sr-only">Loading</span>
      <div data-page-header>
        <Bone className="h-6 w-42 rounded-lg" />
      </div>
      <div className="flex flex-col gap-2">
        {[0, 1, 2].map((i) => (
          <Bone key={i} className="h-[76px] w-full rounded-2xl" style={{ animationDelay: `${i * 60}ms` }} />
        ))}
      </div>
    </div>
  );
}

export default function RequestCardLoading() {
  return (
    <LoadingReveal>
      <RequestCardLoadingScreen />
    </LoadingReveal>
  );
}
