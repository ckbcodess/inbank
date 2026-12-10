"use client";

/** Business FAQs: the same screen as personal's, with answers about approvals, roles and bulk payments. */

import { FaqsView } from "@/components/help/FaqsView";
import { BUSINESS_FAQS, BUSINESS_FAQ_TOPICS } from "@/lib/corporate/faqs";

export default function BusinessFaqsPage() {
  return <FaqsView faqs={BUSINESS_FAQS} topics={BUSINESS_FAQ_TOPICS} helpPath="/business/help" />;
}
