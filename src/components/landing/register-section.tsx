import type { CSSProperties } from "react";
import Image from "next/image";
import { Icon } from "@/components/ui/icon";
import { PillLink } from "@/components/ui/pill-link";
import { container, sectionIntro, sectionTitle, sectionY } from "@/components/ui/layout";
import type { LandingContent } from "@/content/landing";

export function RegisterSection({ register }: { register: LandingContent["register"] }) {
  const { imageBox } = register;

  return (
    <section id="get-started" aria-labelledby="get-started-title" className={`${container} ${sectionY}`}>
      <div className="grid overflow-hidden rounded-[28px] bg-panel sm:rounded-[40px] lg:min-h-[664px] lg:grid-cols-[635fr_605fr]">
        {/* Photo panel: the crop follows the frame, as fractions of the panel. */}
        <div className="relative aspect-[4/3] overflow-hidden bg-[#ece6dc] lg:aspect-auto">
          <div className="absolute" style={imageBox}>
            <Image
              src={register.image}
              alt={register.imageAlt}
              fill
              sizes="(min-width: 1024px) 1110px, 175vw"
              className="object-cover"
            />
          </div>
          <span className="absolute bottom-6 left-6 flex items-center gap-2 rounded-full bg-white/92 px-4 py-2.5 text-small font-semibold text-[#1b2127] backdrop-blur-[8px]">
            <Icon src={register.badge.icon} width={16} />
            {register.badge.label}
          </span>
        </div>

        <div className="flex flex-col justify-center px-6 py-10 sm:px-14 sm:py-16">
          <div>
            <h2 id="get-started-title" className={`${sectionTitle} max-w-[28rem]`}>
              {register.title}
            </h2>
            <p className={`${sectionIntro} max-w-[28rem]`}>{register.lead}</p>
          </div>

          <ol className="mt-8 flex max-w-[30rem] flex-col gap-5">
            {register.steps.map((step, i) => (
              <li key={step.text} style={{ "--i": i } as CSSProperties} className="reveal-item flex items-center gap-3.5">
                <span className="grid size-[38px] shrink-0 place-items-center rounded-full bg-step-tint">
                  <Icon src={step.icon} width={step.iconSize} />
                </span>
                <span className="text-h4 text-ink-strong">{step.text}</span>
              </li>
            ))}
          </ol>

          <div className="mt-10 flex flex-wrap items-center gap-3">
            <PillLink variant="outline" href={register.getStartedHref}>
              Get started
            </PillLink>
            <PillLink variant="solid" href={register.loginHref} className="group">
              Log in
              <Icon className="transition-[translate] duration-200 ease-out group-hover:translate-x-0.5 motion-reduce:transition-none" src={{ light: "/icons/arrow-light.svg", dark: "/icons/arrow-dark.svg" }} width={17} />
            </PillLink>
          </div>

          {register.note ? <p className="mt-5 max-w-[26rem] text-small text-ink-muted">{register.note}</p> : null}
        </div>
      </div>
    </section>
  );
}
