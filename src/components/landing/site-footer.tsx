import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { container } from "@/components/ui/layout";
import { SUPPORT_PHONE, SUPPORT_TEL, links } from "@/content/landing";
import { RETAIL_SIDE_OPEN } from "@/lib/launch";

const columns = [
  {
    title: "Internet Banking",
    links: [
      { label: "Personal login", href: RETAIL_SIDE_OPEN ? links.personalLogin : links.businessLogin },
      { label: "Business login", href: links.businessLogin },
      { label: "Register", href: "#get-started" },
    ],
  },
  {
    title: "Help",
    links: [
      { label: "FAQs", href: "#faqs" },
      { label: "Forgot password", href: RETAIL_SIDE_OPEN ? links.forgotPassword : `${links.forgotPassword}?type=business` },
      { label: "Report suspicious activity", href: SUPPORT_TEL },
    ],
  },
  {
    title: "Talk to us",
    links: [
      { label: SUPPORT_PHONE, href: SUPPORT_TEL },
      { label: "Find a branch", href: links.findBranch },
      { label: "Contact us", href: links.contact },
    ],
  },
  {
    title: "GCB Bank",
    links: [
      { label: "About GCB", href: links.about },
      { label: "Privacy policy", href: links.privacy },
      { label: "Terms of use", href: links.terms },
    ],
  },
];

/** Black in both themes, as in the frames. */
export function SiteFooter() {
  return (
    <footer className="w-full overflow-hidden bg-black text-white">
      <div className={`${container} pt-16`}>
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[280px_repeat(4,minmax(0,200px))] lg:gap-10">
          <div className="flex flex-col gap-4">
            <Icon src="/icons/logo-footer.svg" width={50} height={43.0555} alt="GCB" />
            <p className="max-w-[220px] text-small text-white/60">Banking made simple. Anytime, anywhere.</p>
          </div>
          {columns.map((column) => (
            <nav key={column.title} aria-label={column.title}>
              <h2 className="text-small font-semibold text-white">{column.title}</h2>
              <ul className="flex flex-col gap-3 pt-[18px]">
                {column.links.map((link) => (
                  <li key={link.label}>
                    <Link href={link.href} className="text-small text-white/60 transition-colors hover:text-white">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        {/* Oversized wordmark, cropped at the baseline. */}
        <div aria-hidden className="h-[clamp(80px,17.5vw,264px)] overflow-hidden pt-[clamp(32px,5.3vw,80px)]">
          <p className="bg-[linear-gradient(180deg,#999999,#000000_91.288%)] bg-clip-text text-[clamp(84px,18.65vw,282px)] leading-[0.936] font-bold tracking-[-0.07em] whitespace-nowrap text-transparent">
            GCB Bank
          </p>
        </div>

        <div className="pt-5 pb-8">
          <div className="flex flex-col gap-2 border-t-[0.667px] border-white/12 pt-6 text-caption text-white/50 sm:flex-row sm:justify-between">
            <p>© 2026 GCB Bank PLC. All rights reserved.</p>
            <p>Ghana · English</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
