import { SendAndPayHub } from "@/components/payments/SendAndPayHub";
import LoadingReveal from "@/components/states/LoadingReveal";

function LoadingScreen() {
  return <SendAndPayHub loading />;
}

export default function Loading() {
  return (
    <LoadingReveal>
      <LoadingScreen />
    </LoadingReveal>
  );
}
