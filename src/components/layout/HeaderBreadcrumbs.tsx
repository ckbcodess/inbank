"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronRight } from "@/components/ui/icons";
import { findPlan } from "@/lib/insurance-plans";

/** The full name of each Send & Pay flow, as the person knows it, never a clipped form of it. */
const RAIL_BREADCRUMB_LABELS: Record<string, string> = {
  bill: "Bills",
  bank: "To Bank",
  ach: "Other Local Banks",
  wallet: "Mobile Money Transfer",
  momo: "Mobile Money Transfer",
  "wallet-to-bank": "Wallet to Bank Transfer",
  proxy: "Proxy Payments",
  group: "Group Payments",
  papss: "PAPSS Payment",
  airtime: "Airtime Top-up",
  data: "Internet Bundle",
  "card-topup": "Card Top-up",
  ecg: "ECG Prepaid",
  ghanagov: "Ghana.gov Payment",
  swift: "Outside Ghana Transfer",
  qr: "QR Payment",
  cardless: "Cardless Withdrawal",
};

/** A route segment, by name. The label is the page's own name in full. */
const ROUTE_LABELS: Record<string, string> = {
  overview: "Home",
  accounts: "My Accounts",
  statement: "Statement",
  expenses: "My Spends",
  requests: "Place a Request",
  payments: "Send & Pay",
  bank: "Bank Transfer",
  send: "Send Money",
  standing: "Scheduled Payments",
  payees: "Beneficiaries",
  beneficiaries: "Beneficiaries",
  bills: "Bills",
  bulk: "Bulk Upload",
  cards: "Cards",
  transactions: "Transaction History",
  trade: "Trade Payments",
  approvals: "Approvals",
  tasks: "Tasks",
  reports: "Reports",
  notifications: "Notifications",
  "fx-rates": "Foreign Exchange Rates",
  "locate-us": "Locate Us",
  help: "FAQs",
  issues: "Reported Issues",
  admin: "Admin",
  customers: "Customers",
  audit: "Audit Log",
  exceptions: "Exceptions",
  "fee-concessions": "Fee Concessions",
  settings: "Settings",
  invest: "Invest",
  treasury: "Treasury Bills & Bonds",
  profile: "Securities Account",
  "term-deposits": "Term Deposit",
  redeem: "Redeem Term Deposit",
  close: "Redeem Term Deposit",
  maturity: "When It Matures",
};

/** The pages directly under Invest → Treasury Bills & Bonds. */
const TREASURY_LABELS: Record<string, string> = {
  buy: "Buy",
  statement: "Statement",
};

/** The pages under one holding. The holding itself is "Investment". */
const HOLDING_SUB_LABELS: Record<string, string> = {
  advice: "Advice",
  maturity: "When It Matures",
  rediscount: "Rediscount",
};

/** The pages under one insurance policy. The policy itself is "Policy". */
const POLICY_SUB_LABELS: Record<string, string> = {
  beneficiaries: "Update Beneficiaries",
  statement: "Statement",
  pay: "Pay Outstanding",
  cancel: "Cancel Policy",
  claim: "File a Claim",
};

/** What a record page under each list is called: "Account Details", never a bare "Details". */
const DETAIL_LABELS: Record<string, string> = {
  accounts: "Account Details",
  cards: "Card Details",
  transactions: "Transaction Details",
  issues: "Case",
  trade: "Application Details",
  bulk: "Batch Details",
  standing: "Scheduled Payment Details",
  customers: "Customer Details",
  "term-deposits": "Deposit Details",
};

/** A "new" page under each list is named for what it creates. */
const NEW_LABELS: Record<string, string> = {
  standing: "New Scheduled Payment",
  trade: "New Trade Request",
  groups: "Create Group",
  "term-deposits": "New Term Deposit",
};

/** Under Cards, "request" is the Request a Card flow (or its replacement variant). */
const CARDS_REQUEST_LABEL = "Request a Card";
const CARDS_REPLACE_LABEL = "Replace a Card";

interface Crumb {
  label: string;
  href: string;
  isLast: boolean;
}

function BreadcrumbView({ list }: { list: Crumb[] }) {
  if (list.length === 0) return null;

  return (
    <nav aria-label="Breadcrumbs" className="hidden sm:flex items-center gap-2 text-body leading-none min-w-0">
      {list.map((crumb, idx) => (
        <div key={crumb.href || crumb.label} className="flex items-center gap-2">
          {idx > 0 && (
            <ChevronRight
              size={13}
              className="text-muted-foreground/40 shrink-0"
              aria-hidden="true"
            />
          )}
          {crumb.isLast ? (
            <span className="font-medium text-foreground truncate max-w-[320px]">
              {crumb.label}
            </span>
          ) : (
            <Link
              href={crumb.href}
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              {crumb.label}
            </Link>
          )}
        </div>
      ))}
    </nav>
  );
}

export default function HeaderBreadcrumbs() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  if (!pathname || pathname === "/") return null;

  const segments = pathname.split("/").filter(Boolean);
  if (segments.length === 0) return null;

  const rail = searchParams.get("rail") ?? "";
  const paymentCategory = searchParams.get("category") ?? "";

  // Dedicated handling for Groups routes under Beneficiaries: Beneficiaries > Create Group / Beneficiaries > Edit Group
  const isBeneficiariesGroups =
    (segments[0]?.toLowerCase() === "beneficiaries" && segments[1]?.toLowerCase() === "groups") ||
    segments[0]?.toLowerCase() === "groups";

  if (isBeneficiariesGroups) {
    const isCreate = segments.includes("new");
    const isEdit = segments.includes("edit");

    const groupCrumbs: Crumb[] = [
      {
        label: "Beneficiaries",
        href: "/beneficiaries?tab=groups",
        isLast: !isCreate && !isEdit,
      },
    ];

    if (isCreate) {
      groupCrumbs.push({
        label: "Create Group",
        href: "/beneficiaries/groups/new",
        isLast: true,
      });
    } else if (isEdit) {
      groupCrumbs.push({
        label: "Edit Group",
        href: pathname,
        isLast: true,
      });
    }

    return <BreadcrumbView list={groupCrumbs} />;
  }

  // Bulk Upload is separate from Send & Pay, so its trail starts at Bulk Upload.
  if (segments[0] === "business" && segments[1] === "payments" && segments[2] === "bulk") {
    const sub = segments[3];
    const subLabel = sub === "history" ? "Past Batches" : sub ? "Batch Details" : undefined;
    return (
      <BreadcrumbView
        list={[
          { label: "Bulk Upload", href: "/business/payments/bulk", isLast: !sub },
          ...(subLabel ? [{ label: subLabel, href: pathname, isLast: true }] : []),
        ]}
      />
    );
  }

  // An approval is one page, named for what is being approved. Its "payment" or "trade" segment is not a page.
  if (segments[0] === "business" && segments[1] === "tasks" && (segments[2] === "payment" || segments[2] === "trade") && segments.length > 3) {
    return (
      <BreadcrumbView
        list={[
          { label: "Tasks", href: "/business/tasks", isLast: false },
          {
            label: segments[2] === "payment" ? "Payment Approval" : "Trade Approval",
            href: pathname,
            isLast: true,
          },
        ]}
      />
    );
  }

  // A request is one page too: its "request" segment is not a page (`/business/tasks/request` does not exist), so the
  // trail goes straight from Tasks to the request.
  if (segments[0] === "business" && segments[1] === "tasks" && segments[2] === "request" && segments.length > 3) {
    return (
      <BreadcrumbView
        list={[
          { label: "Tasks", href: "/business/tasks", isLast: false },
          { label: "Request Details", href: pathname, isLast: true },
        ]}
      />
    );
  }

  // A failed payment task is one page too: its "failed" segment is not a page (`/business/tasks/failed` does not exist).
  if (segments[0] === "business" && segments[1] === "tasks" && segments[2] === "failed" && segments.length > 3) {
    return (
      <BreadcrumbView
        list={[
          { label: "Tasks", href: "/business/tasks", isLast: false },
          { label: "Failed Payment", href: pathname, isLast: true },
        ]}
      />
    );
  }

  // A holding is one page, and so are its Advice, maturity and rediscount pages. Its "holdings" segment is not a page.
  if (segments[0] === "invest" && segments[1] === "treasury" && segments[2] === "holdings" && segments.length > 3) {
    const sub = segments[4] ? HOLDING_SUB_LABELS[segments[4]] : undefined;
    return (
      <BreadcrumbView
        list={[
          { label: "Invest", href: "/invest", isLast: false },
          { label: "Investment", href: `/invest/treasury/holdings/${segments[3]}`, isLast: !sub },
          ...(sub ? [{ label: sub, href: pathname, isLast: true }] : []),
        ]}
      />
    );
  }

  // Insure: a plan is named for itself, a policy is "Policy", and neither "plans" nor "policies" is a page.
  if (segments[0] === "insure" && (segments[1] === "plans" || segments[1] === "policies" || segments[1] === "profile")) {
    const home = { label: "Insure", href: "/insure", isLast: false };
    if (segments[1] === "profile") {
      return <BreadcrumbView list={[home, { label: "Insurance Profile", href: pathname, isLast: true }]} />;
    }
    if (segments[1] === "plans" && segments[2]) {
      const buying = segments[3] === "buy";
      return (
        <BreadcrumbView
          list={[
            home,
            { label: findPlan(segments[2])?.name ?? "Plan", href: `/insure/plans/${segments[2]}`, isLast: !buying },
            ...(buying ? [{ label: "Apply", href: pathname, isLast: true }] : []),
          ]}
        />
      );
    }
    if (segments[1] === "policies" && segments[2]) {
      const sub = segments[3] ? POLICY_SUB_LABELS[segments[3]] : undefined;
      return (
        <BreadcrumbView
          list={[
            home,
            { label: "Policy", href: `/insure/policies/${segments[2]}`, isLast: !sub },
            ...(sub ? [{ label: sub, href: pathname, isLast: true }] : []),
          ]}
        />
      );
    }
  }

  // Loans: the advance's own page and what hangs off it ("products" is not a page; "history" is Past Advances).
  if (segments[0] === "loans" && segments[1] === "products" && segments[2] === "salary-advance") {
    const sub = segments[3] === "history" ? "Past Advances" : segments[3] === "about" ? "About" : undefined;
    return (
      <BreadcrumbView
        list={[
          { label: "Loans", href: "/loans", isLast: false },
          { label: "Salary Advance", href: "/loans/salary-advance", isLast: !sub },
          ...(sub ? [{ label: sub, href: pathname, isLast: true }] : []),
        ]}
      />
    );
  }

  // Loans: an advance is "Advance", and its id is never shown. "salary-advance" is the request form.
  if (segments[0] === "loans" && segments[1] && segments[1] !== "salary-advance") {
    const repaying = segments[2] === "repay";
    return (
      <BreadcrumbView
        list={[
          { label: "Loans", href: "/loans", isLast: false },
          { label: "Advance", href: `/loans/${segments[1]}`, isLast: !repaying },
          ...(repaying ? [{ label: "Repay Now", href: pathname, isLast: true }] : []),
        ]}
      />
    );
  }

  const crumbs: Crumb[] = [];
  let currentPath = "";

  segments.forEach((segment, index) => {
    currentPath += `/${segment}`;
    const isLast = index === segments.length - 1;
    const key = segment.toLowerCase();
    const parent = segments[index - 1]?.toLowerCase();

    let label = ROUTE_LABELS[key];

    // Pages under Treasury Bills & Bonds are named in full.
    if (parent === "treasury" && TREASURY_LABELS[key]) label = TREASURY_LABELS[key];

    // Send Money names itself after the rail it is on.
    if (key === "send" && rail && RAIL_BREADCRUMB_LABELS[rail]) {
      const bankCategoryLabels: Record<string, string> = {
        own: "Between My Accounts",
        "between-accounts": "Between My Accounts",
        gcb: "Other GCB Accounts",
        "other-gcb": "Other GCB Accounts",
        other: "Other Local Banks",
        international: "Outside Ghana",
      };
      const bankCategoryLabel = (rail === "bank" || rail === "swift") ? bankCategoryLabels[paymentCategory] : undefined;
      label = bankCategoryLabel
        ? bankCategoryLabels[paymentCategory]
        : RAIL_BREADCRUMB_LABELS[rail];
    }

    // Under Cards, "request" is the Request a Card flow.
    if (key === "request" && parent === "cards") {
      label = searchParams.get("replace") ? CARDS_REPLACE_LABEL : CARDS_REQUEST_LABEL;
    }

    // "new" is named for what it creates.
    if (key === "new") {
      label = (parent && NEW_LABELS[parent]) || "New";
    }

    if (!label) {
      const isRecordId = /\d/.test(segment) || /^(acc|acct|card|tx|usr|batch|lc|app|si|so|cust)-/i.test(segment);
      if (isRecordId && parent && DETAIL_LABELS[parent]) {
        label = DETAIL_LABELS[parent];
      } else if (isRecordId) {
        label = "Details";
      } else {
        // Anything unlisted reads as a title: "locate-us" becomes "Locate Us".
        label = segment
          .split("-")
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(" ");
      }
    }

    // `/business` is the business surface, not a page: it is the root, so it is not a crumb.
    if (index === 0 && key === "business") return;

    // The treasury, term deposit and products "homes" are just the Invest page, so they aren't a step of their own.
    if (!isLast && (currentPath === "/invest/treasury" || currentPath === "/invest/term-deposits" || currentPath === "/invest/products")) return;

    crumbs.push({
      label,
      href: currentPath,
      isLast,
    });
  });

  return <BreadcrumbView list={crumbs} />;
}
