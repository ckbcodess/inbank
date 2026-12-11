import CustomerShell from "@/components/layout/CustomerShell";
import { redirect } from "next/navigation";
import { RETAIL_SIDE_OPEN } from "@/lib/launch";

/**
 * Every customer/corporate surface renders inside this shell. The Admin Portal
 * lives in its own route group with its own shell — the two never nest
 * (section 12.1).
 */
export default function CustomerLayout({ children }: { children: React.ReactNode }) {
  if (!RETAIL_SIDE_OPEN) redirect("/login?type=business");
  return <CustomerShell>{children}</CustomerShell>;
}
