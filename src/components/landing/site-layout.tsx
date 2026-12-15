import type { ReactNode } from "react";
import { AudienceSwitcher } from "./audience-switcher";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";
import { SmoothScroll } from "./smooth-scroll";
import { RETAIL_SIDE_OPEN } from "@/lib/launch";

export function LandingSiteLayout({ children }: { children: ReactNode }) {
  return (
    <SmoothScroll>
      <div className="landing-site">
        <SiteHeader />
        {/* With personal closed there is only one audience, so there is nothing to switch. */}
        {RETAIL_SIDE_OPEN && <AudienceSwitcher className="absolute top-[88px] left-1/2 z-40 -translate-x-1/2 lg:top-[96px]" />}
        <main>{children}</main>
        <SiteFooter />
      </div>
    </SmoothScroll>
  );
}
