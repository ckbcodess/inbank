"use client";

/**
 * FAQs: the answers customers look for most, by topic, with search. An answer that has a place in the app links
 * to it. When the answer isn't here, the doors to a person (Contact support) and to a written case (Report an issue,
 * Reported Issues) sit at the end. The screen is shared with business (`components/help/FaqsView`).
 */

import { FaqsView } from "@/components/help/FaqsView";
import { FAQS, FAQ_TOPICS } from "@/lib/faqs";

export default function FaqsPage() {
  return <FaqsView faqs={FAQS} topics={FAQ_TOPICS} helpPath="/help" />;
}
