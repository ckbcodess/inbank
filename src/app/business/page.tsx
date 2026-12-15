import { LandingPage } from "@/components/landing/landing-page";
import { LandingSiteLayout } from "@/components/landing/site-layout";

export default function BusinessLandingPage() {
  return (
    <LandingSiteLayout>
      <LandingPage audience="business" />
    </LandingSiteLayout>
  );
}
