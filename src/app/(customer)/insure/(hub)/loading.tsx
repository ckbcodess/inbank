import { InsureHome } from "@/components/insure/InsureHome";
import LoadingReveal from "@/components/states/LoadingReveal";

function LoadingScreen() {
  return <InsureHome loading />;
}

export default function Loading() {
  return (
    <LoadingReveal>
      <LoadingScreen />
    </LoadingReveal>
  );
}
