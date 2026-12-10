"use client";

/** One reported issue: where it stands, its references, and a one-tap withdraw. Shared with business. */

import { use } from "react";
import { IssueDetailView } from "@/components/help/IssueDetailView";

export default function IssueDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <IssueDetailView id={id} helpPath="/help" />;
}
