import { redirect } from "next/navigation";
import { LandingPage } from "@/components/landing/landing-page";
import { LandingSiteLayout } from "@/components/landing/site-layout";
import { RETAIL_SIDE_OPEN } from "@/lib/launch";

export default function HomePage() {
  if (!RETAIL_SIDE_OPEN) redirect("/business");

  return (
    <LandingSiteLayout>
      <LandingPage audience="personal" />
    </LandingSiteLayout>
  );
}
