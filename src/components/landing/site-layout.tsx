import type { ReactNode } from "react";
import "./landing.css";
import { AudienceSwitcher } from "./audience-switcher";
import { SiteBanner } from "./site-banner";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";
import { SmoothScroll } from "./smooth-scroll";

/** Shared by Personal (/) and Business (/business), so the header and switcher persist across the switch. */
export function LandingSiteLayout({ children }: { children: ReactNode }) {
  return (
    <SmoothScroll>
      <div className="landing-site">
        <SiteBanner />
        {/* Everything below hangs from the notice's bottom edge, whatever height it wraps to. */}
        <div className="relative">
          <SiteHeader />
          {/* Positioned by a wrapper: the switcher is itself `relative`, which would win over `absolute`
              and put it in the flow, pushing the hero's foot below the fold. */}
          <div className="absolute top-[88px] left-1/2 z-40 -translate-x-1/2 lg:top-[96px]">
            <AudienceSwitcher />
          </div>
          <main>{children}</main>
          <SiteFooter />
        </div>
      </div>
    </SmoothScroll>
  );
}
