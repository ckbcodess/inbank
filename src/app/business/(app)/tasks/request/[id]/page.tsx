"use client";

import { use } from "react";
import BeneficiaryRequestDetail from "@/components/corporate/requests/BeneficiaryRequestDetail";
import RequestDetail from "@/components/corporate/requests/RequestDetail";
import { findRequest } from "@/lib/corporate/requests";

/** One address for every non-financial request: a change asked of the bank, or a new beneficiary waiting for approval. */
export default function TaskRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return findRequest(id) ? <RequestDetail id={id} /> : <BeneficiaryRequestDetail id={id} />;
}
