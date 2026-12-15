import { content, type Audience } from "@/content/landing";
import { BusinessFeatures } from "./business-features";
import { CtaBand } from "./cta-band";
import { FaqSection } from "./faq-section";
import { Hero } from "./hero";
import { PersonalFeatures } from "./personal-features";
import { RegisterSection } from "./register-section";
import { Reveal } from "./reveal";
import { SecuritySection } from "./security-section";
import { StandingOrdersSection } from "./standing-orders-section";

/** One page, two audiences: the sections are shared and the copy comes from content/landing. */
export function LandingPage({ audience }: { audience: Audience }) {
  const c = content[audience];

  return (
    <>
      <Hero audience={audience} hero={c.hero} />
      {/* Each section carries its own 96px rhythm (components/ui/layout.ts) and rises in on scroll. */}
      <Reveal>
        <RegisterSection register={c.register} />
      </Reveal>
      <Reveal>{audience === "personal" ? <PersonalFeatures /> : <BusinessFeatures />}</Reveal>
      <Reveal>
        <SecuritySection security={c.security} />
      </Reveal>
      <Reveal>
        <StandingOrdersSection />
      </Reveal>
      <Reveal>
        <FaqSection faq={c.faq} />
      </Reveal>
      <Reveal>
        <CtaBand pattern={c.ctaPattern} getStartedHref={c.register.getStartedHref} loginHref={c.register.loginHref} />
      </Reveal>
    </>
  );
}
