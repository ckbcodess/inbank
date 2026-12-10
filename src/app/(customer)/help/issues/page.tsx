"use client";

/**
 * Reported Issues: every case the customer has raised and where it stands, open ones first. Report an issue from the
 * Help menu lands here with `?new=1`, which opens the form over the list. Shared with business.
 */

import { ReportedIssuesView } from "@/components/help/ReportedIssuesView";

export default function ReportedIssuesPage() {
  return <ReportedIssuesView helpPath="/help" />;
}
