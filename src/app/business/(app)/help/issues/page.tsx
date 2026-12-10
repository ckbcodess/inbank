"use client";

/** Business Reported Issues: the same list and form as personal's. */

import { ReportedIssuesView } from "@/components/help/ReportedIssuesView";

export default function BusinessReportedIssuesPage() {
  return <ReportedIssuesView helpPath="/business/help" />;
}
