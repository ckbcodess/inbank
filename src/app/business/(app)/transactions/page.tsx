"use client";

/**
 * Business Transactions — the company's ledger across all its accounts, with the filters a finance team uses
 * (account, direction, date, status, search). `?account=<id>` opens it on one account, from Account Details.
 */

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import TransactionList from "@/components/TransactionList";
import { businessAccounts, businessTransactions } from "@/lib/corporate/accounts";
import { approvalStatusLabel, findApprovalByReference } from "@/lib/corporate/approvals";

function BusinessTransactionsContent() {
  const accountId = useSearchParams().get("account") ?? undefined;

  return (
    <div className="flex flex-col">
      <TransactionList
        key={accountId ?? "all"}
        layout="table"
        transactions={businessTransactions()}
        accounts={businessAccounts()}
        startHref="/business/payments"
        // A payment still waiting on an Authoriser opens its approval page (the path and what was asked), not a receipt for money that has not moved.
        receiptHref={(t) => {
          const item = t.state === "awaiting-approval" ? findApprovalByReference(t.reference) : undefined;
          return item?.status === "open" && item.type === "payment" ? `/business/tasks/payment/${item.id}?from=transactions` : `/business/transactions/${t.id}`;
        }}
        initialAccountId={accountId}
        statusLabel={(t) => (t.state === "awaiting-approval" ? approvalStatusLabel(t.reference) : undefined)}
      />
    </div>
  );
}

export default function BusinessTransactionsPage() {
  return (
    <Suspense fallback={null}>
      <BusinessTransactionsContent />
    </Suspense>
  );
}
