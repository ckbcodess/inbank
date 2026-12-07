import EnrolmentLoader from "@/components/corporate/onboarding/EnrolmentLoader";
import LoadingReveal from "@/components/states/LoadingReveal";

/** A small loader rather than a skeleton, by the designer's choice (2026-11-27). */
function LoadingScreen() {
  return <EnrolmentLoader />;
}

export default function Loading() {
  return (
    <LoadingReveal>
      <LoadingScreen />
    </LoadingReveal>
  );
}
