"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/ui/icon";

/**
 * Personal / Business pill. Each side is a real route, so the choice can be
 * linked and shared. It lives in the shared layout, so the white thumb slides
 * between the two instead of remounting.
 */
export function AudienceSwitcher({
  className = "",
  retailOpen,
}: {
  className?: string;
  retailOpen: boolean;
}) {
  const pathname = usePathname();
  const activeIndex = pathname.startsWith("/business") ? 1 : 0;
  const options = [
    {
      href: retailOpen ? "/" : "/business",
      label: "Personal",
      active: "/icons/switch-personal-active.svg",
      idle: { light: "/icons/switch-personal-inactive-light.svg", dark: "/icons/switch-personal-inactive-dark.svg" },
    },
    {
      href: "/business",
      label: "Business",
      active: "/icons/switch-business-active.svg",
      idle: { light: "/icons/switch-business-inactive-light.svg", dark: "/icons/switch-business-inactive-dark.svg" },
    },
  ] as const;

  return (
    <nav
      aria-label="Choose banking type"
      className={`relative grid h-[55px] w-[287px] grid-cols-2 rounded-full border-[0.667px] border-[var(--switch-border)] bg-[var(--switch-bg)] p-[5px] backdrop-blur-[12px] ${className}`}
    >
      <span
        aria-hidden
        className="absolute inset-y-[5px] left-[5px] w-[calc(50%-5px)] rounded-full bg-white shadow-[0_4px_14px_rgb(0_0_0/0.25)] transition-transform duration-300 ease-out motion-reduce:transition-none"
        style={{ transform: `translateX(${activeIndex * 100}%)` }}
      />
      {options.map((option, index) => {
        const isActive = index === activeIndex;
        return (
          <Link
            key={option.label}
            href={option.href}
            scroll={false}
            aria-current={isActive ? "page" : undefined}
            className={`relative z-10 flex items-center justify-center gap-2 rounded-full text-button transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current ${
              isActive ? "text-[var(--switch-active-fg)]" : "text-[var(--switch-idle-fg)]"
            }`}
          >
            {isActive ? <Icon src={option.active} width={17} /> : <Icon src={option.idle} width={17} />}
            {option.label}
          </Link>
        );
      })}
    </nav>
  );
}
