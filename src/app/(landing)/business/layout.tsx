import type { ReactNode } from "react";
import { LandingSiteLayout } from "@/components/landing/site-layout";

export default function BusinessLandingLayout({ children }: { children: ReactNode }) {
  return <LandingSiteLayout>{children}</LandingSiteLayout>;
}
