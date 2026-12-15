"use client";

import { usePathname } from "next/navigation";
import { content } from "@/content/landing";
import { container } from "@/components/ui/layout";

/**
 * A notice across the full width of the page, above the header. It scrolls away with
 * the page. Only the side that has a `notice` shows it; switching sides folds it away.
 */
export function SiteBanner() {
  const pathname = usePathname();
  const open = Boolean(content[pathname.startsWith("/business") ? "business" : "personal"].notice);
  const notice = content.personal.notice ?? content.business.notice;

  if (!notice) return null;

  return (
    <div className="site-banner" data-open={open}>
      <div className="min-h-0 overflow-hidden">
        <p className={`${container} py-3 text-center text-small font-semibold text-balance`}>{notice}</p>
      </div>
    </div>
  );
}
