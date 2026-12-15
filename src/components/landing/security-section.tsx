import type { CSSProperties } from "react";
import { Icon } from "@/components/ui/icon";
import { PillLink } from "@/components/ui/pill-link";
import { MorphCard } from "./morph-card";
import {
  SUPPORT_PHONE,
  SUPPORT_TEL,
  securityTips,
  type LandingContent,
} from "@/content/landing";

/**
 * The dark security card. It stays dark in both themes, as in the frames. It starts
 * full-bleed and settles into the page column as it reaches mid-screen (MorphCard).
 */
export function SecuritySection({
  security,
}: {
  security: LandingContent["security"];
}) {
  return (
    <section
      id="security"
      aria-labelledby="security-title"
      className="w-full overflow-hidden pb-16 lg:pb-24"
    >
      <MorphCard className="bg-[linear-gradient(180deg,#181819,#000000)]">
        {/* Content keeps the settled card's width, so only the card edges move. */}
        <div className="mx-auto grid max-w-[1232px] gap-10 px-6 py-10 sm:px-12 sm:py-12 lg:grid-cols-[minmax(0,1fr)_480px] lg:items-center lg:gap-20 lg:px-16 lg:py-14">
          <div className="flex flex-col items-start">
            <p className="text-small font-semibold text-eyebrow">
              Bank securely with GCB
            </p>
            <h2
              id="security-title"
              className="mt-3 max-w-[384px] text-h2 text-balance text-white"
            >
              Your security is important to us.
            </h2>
            <p className="mt-4 max-w-[480px] text-lead text-pretty text-white/65">
              {security.body}
            </p>
            <PillLink variant="amber" href={SUPPORT_TEL} className="mt-8">
              <Icon src="/icons/phone.svg" width={17} />
              Call {SUPPORT_PHONE}
            </PillLink>
          </div>

          <ul className="flex flex-col gap-3">
            {securityTips.map((tip, i) => (
              <li
                key={tip.title}
                style={{ "--i": i } as CSSProperties}
                className="reveal-item flex items-center gap-[18px] rounded-[20px] border-[0.667px] border-white/10 bg-white/[0.06] px-5 py-[22px] backdrop-blur-[6px] sm:px-6"
              >
                <span className="grid size-[46px] shrink-0 place-items-center rounded-full bg-amber">
                  <Icon src={tip.icon} width={20} />
                </span>
                <div className="min-w-0">
                  <h3 className="text-h3 text-white">{tip.title}</h3>
                  <p className="pt-0.5 text-small text-white/60">{tip.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </MorphCard>
    </section>
  );
}
