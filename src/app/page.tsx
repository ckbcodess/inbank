import { LandingPage } from "@/components/landing/landing-page";
import { LandingSiteLayout } from "@/components/landing/site-layout";

export default function HomePage() {
  return (
    <LandingSiteLayout>
      <LandingPage audience="personal" />
    </LandingSiteLayout>
  );
}
