import { container, sectionIntro, sectionTitle, sectionY } from "@/components/ui/layout";
import type { LandingContent } from "@/content/landing";

/**
 * FAQ list built on native <details>, so it opens with keyboard and screen
 * readers without any client JavaScript. They share a `name`, so opening one
 * closes the one before it.
 */
export function FaqSection({ faq }: { faq: LandingContent["faq"] }) {
  return (
    <section id="faqs" aria-labelledby="faqs-title" className={`${container} ${sectionY}`}>
      <div className="grid gap-10 lg:grid-cols-[22rem_minmax(0,1fr)] lg:gap-20">
        <div className="lg:sticky lg:top-24 lg:self-start">
          <h2 id="faqs-title" className={sectionTitle}>
            Frequently asked questions
          </h2>
          <p className={sectionIntro}>{faq.lead}</p>
        </div>

        <div>
          {faq.items.map((item) => (
            <details key={item.question} name="faqs" className="faq-item group border-b-[0.667px] border-divider">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 sm:py-6 [&::-webkit-details-marker]:hidden focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current">
                <span className="text-lead font-semibold tracking-[-0.01em] text-ink-strong">
                  {item.question}
                </span>
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-faq-icon text-ink-strong transition-[rotate,background-color,color] duration-300 ease-out group-open:rotate-45 group-open:bg-amber group-open:text-black motion-reduce:transition-none">
                  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
                    <path d="M9 3.5v11M3.5 9h11" />
                  </svg>
                </span>
              </summary>
              <p className="max-w-[40rem] pb-6 text-h4 leading-[1.7] text-ink-muted">{item.answer}</p>
            </details>
          ))}
          {faq.help ? (
            <p className="pt-8 text-small text-ink-muted">
              <span className="font-semibold text-ink-strong">Need assistance?</span> {faq.help}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
