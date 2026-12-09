"use client";

/**
 * Business Place a request — statements, cheque books and bank letters for one account. The same flow as personal's,
 * pointed at the business account pages; the Statement choice opens the business statement page.
 */

import { Suspense, use } from "react";
import PageHeader from "@/components/layout/PageHeader";
import RequestFlow from "@/components/accounts/RequestFlow";
import { findBusinessAccount } from "@/lib/corporate/accounts";

export default function BusinessAccountRequestsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const account = findBusinessAccount(id);

  if (!account) {
    return <PageHeader title="Account Not Found" backTo={{ href: "/business/accounts", label: "Accounts" }} />;
  }

  return (
    <Suspense fallback={null}>
      <RequestFlow account={account} accountsPath="/business/accounts" statementHref={`/business/accounts/${account.id}/statement`} />
    </Suspense>
  );
}
