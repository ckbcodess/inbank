import type { CSSProperties } from "react";
import { Icon } from "@/components/ui/icon";
import { container, sectionIntro, sectionTitle, sectionY } from "@/components/ui/layout";
import { businessFeatures } from "@/content/landing";

/** "Take control of your business banking": four cards over three, as in the frame. */
export function BusinessFeatures() {
  return (
    <section
      id="features"
      aria-labelledby="features-title"
      // --band is a flat grey in light and a radial gradient in dark, so it is set as `background`.
      className={`w-full ${sectionY}`}
      style={{ background: "var(--band)" }}
    >
      <div className={`${container} flex flex-col items-center gap-12`}>
        <div className="flex max-w-[44rem] flex-col items-center text-center">
          <h2 id="features-title" className={sectionTitle}>
            Take control of your business banking
          </h2>
          <p className={sectionIntro}>Enjoy a convenient way to manage your finances, wherever life takes you.</p>
        </div>

        {/* 12 columns at desktop: the first four cards span 3, the last three span 4. */}
        <ul className="grid w-full gap-5 sm:grid-cols-2 lg:grid-cols-12">
          {businessFeatures.map((feature, i) => (
            <li
              key={feature.title}
              style={{ "--i": i } as CSSProperties}
              className={`reveal-item flex flex-col gap-12 rounded-[20px] bg-biz-card p-6 shadow-[var(--biz-card-shadow)] lg:min-h-[260px] ${
                i < 4 ? "lg:col-span-3" : "lg:col-span-4"
              } ${i === businessFeatures.length - 1 ? "sm:col-span-2 lg:col-span-4" : ""}`}
            >
              <span className="grid size-[52px] place-items-center rounded-[19px] bg-step-tint">
                <Icon src={feature.icon} width={24} />
              </span>
              <div>
                <h3 className="text-h3 text-ink-strong">{feature.title}</h3>
                <p className="pt-2 text-small text-ink-muted">{feature.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
