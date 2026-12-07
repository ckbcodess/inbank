import { AccountsContent } from "@/components/accounts/AccountsContent";
import LoadingReveal from "@/components/states/LoadingReveal";

function LoadingScreen() {
  return <AccountsContent loading />;
}

export default function Loading() {
  return (
    <LoadingReveal>
      <LoadingScreen />
    </LoadingReveal>
  );
}
