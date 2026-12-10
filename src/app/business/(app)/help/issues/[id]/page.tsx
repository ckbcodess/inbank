"use client";

/** One business reported issue. */

import { use } from "react";
import { IssueDetailView } from "@/components/help/IssueDetailView";

export default function BusinessIssueDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <IssueDetailView id={id} helpPath="/business/help" />;
}
