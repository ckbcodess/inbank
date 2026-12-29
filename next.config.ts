import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // NIBS MVP — mock-data UI prototype. No standalone/server output needed.
  //
  // `@hugeicons/core-free-icons` is 16k files / 73MB behind a 6MB barrel index.
  // It was in `transpilePackages`, which pushed the whole thing through SWC on
  // every compile — both packages already ship ESM with an exports map and
  // `sideEffects: false`, so they never needed transpiling. Optimizing the
  // barrel instead rewrites `{ Tick02Icon } from "@hugeicons/core-free-icons"`
  // to the single-icon subpath, so a compile touches one file, not the barrel.
  experimental: {
    agentUpgrade: "security",
    optimizePackageImports: [
      "@hugeicons/core-free-icons",
      "@hugeicons/react",
      "@react-three/drei",
      "recharts",
      "date-fns",
      "framer-motion",
      "motion",
      "@base-ui/react",
      "sonner",
      "clsx",
      "tailwind-merge",
      "zustand",
    ],
  },
  devIndicators: false,

  // Pictures: serve the smallest format the browser takes, and let the optimised copies live for a week instead of
  // the default minute, so a returning visit doesn't fetch them again. Every `quality` an <Image> uses must be listed
  // here (Next 16 refuses unlisted ones): 75 is the default, 95 is the app-download picture on the dashboard.
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 60 * 60 * 24 * 7,
    qualities: [75, 95],
  },

  // Onboarding and sign-in addresses were renamed (see agents/AGENTS.md). Every old address still works. These are
  // temporary (307) while the paths settle; make them permanent once they're final. Order matters: the most specific
  // rule comes first.
  async redirects() {
    return [
      { source: "/signup", has: [{ type: "query", key: "flow", value: "wallet_card" }], destination: "/register/wallet-card", permanent: false },
      { source: "/signup", destination: "/register/new-customer", permanent: false },
      { source: "/get-started", destination: "/register", permanent: false },
      { source: "/activate", destination: "/register/account-holder", permanent: false },
      { source: "/card-verification", destination: "/register/verify-card", permanent: false },
      { source: "/migrate", destination: "/login/migrate", permanent: false },
      { source: "/forgot-password", destination: "/login/forgot-password", permanent: false },
      { source: "/forgot-pin", destination: "/login/forgot-pin", permanent: false },
      { source: "/mfa", destination: "/login/verify-device", permanent: false },
      { source: "/business/signup/enrol", has: [{ type: "query", key: "type", value: "sole" }], destination: "/business/register/sole-proprietor", permanent: false },
      { source: "/business/signup/enrol", destination: "/business/register/company", permanent: false },
      { source: "/business/signup", has: [{ type: "query", key: "step", value: "type" }], destination: "/business/register/business-type", permanent: false },
      { source: "/business/signup", has: [{ type: "query", key: "type" }], destination: "/business/register/business-type", permanent: false },
      { source: "/business/signup", destination: "/business/register", permanent: false },
      { source: "/business/activate", destination: "/business/register/invitation", permanent: false },
      { source: "/business/payments/supplier", destination: "/business/payments/bank", permanent: false },
      { source: "/business/approvals", destination: "/business/tasks", permanent: false },
      { source: "/business/approvals/:path*", destination: "/business/tasks/:path*", permanent: false },
      // Companies no longer manage their own users; GCB staff do (2026-12-07).
      { source: "/business/administration/:path*", destination: "/business/overview", permanent: false },
      { source: "/business/tasks/user-change/:path*", destination: "/business/tasks", permanent: false },
      // Requests moved into Tasks (2026-12-18).
      { source: "/business/requests", destination: "/business/tasks?type=non-financial", permanent: false },
      { source: "/business/requests/:path*", destination: "/business/tasks/request/:path*", permanent: false },
      // Personal in-app routes. `/loans/salary-advance` now means the product page, so the old flow address can't
      // redirect (it would loop); it opens the product page, whose button starts the flow.
      { source: "/cards/request", destination: "/cards/new", permanent: false },
      { source: "/payments/standing", destination: "/payments/standing-orders", permanent: false },
      { source: "/payments/standing/:path*", destination: "/payments/standing-orders/:path*", permanent: false },
      { source: "/payments/groups/new", destination: "/beneficiaries/groups/new", permanent: false },
      { source: "/invest/products/term-deposits/open", destination: "/invest/products/term-deposits/offers", permanent: false },
      { source: "/invest/products/treasury/open", destination: "/invest/products/treasury/offers", permanent: false },
      { source: "/invest/products/treasury-bills/open", destination: "/invest/products/treasury/offers", permanent: false },
      { source: "/invest/products/bonds/open", destination: "/invest/products/treasury/offers", permanent: false },
      { source: "/invest/treasury/buy", destination: "/invest/products/treasury/new", permanent: false },
      { source: "/invest/treasury", destination: "/invest", permanent: false },
      { source: "/invest/term-deposits/new", destination: "/invest/products/term-deposits/new", permanent: false },
      { source: "/loans/products/salary-advance/:path*", destination: "/loans/salary-advance/:path*", permanent: false },
      { source: "/groups", destination: "/beneficiaries?tab=groups", permanent: false },
      { source: "/groups/new", destination: "/beneficiaries/groups/new", permanent: false },
      { source: "/groups/:id/edit", destination: "/beneficiaries?tab=groups&edit=:id", permanent: false },
      { source: "/beneficiaries/groups", destination: "/beneficiaries?tab=groups", permanent: false },
      { source: "/beneficiaries/groups/:id/edit", destination: "/beneficiaries?tab=groups&edit=:id", permanent: false },
    ];
  },

  // Files in /public are served with "revalidate every time" unless told otherwise. These never change under the
  // same name in practice (rename a file when you replace it), so a browser can keep them for a week and refresh in
  // the background for another day.
  async headers() {
    const cache = [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }];
    return [
      "/images/:path*",
      "/flags/:path*",
      "/brands/:path*",
      "/dashboard/:path*",
      "/illustrations/:path*",
      "/icons/:path*",
      "/fonts/:path*",
      "/plans/:path*",
      "/models/:path*",
      "/hero-film/:path*",
    ].map(
      (source) => ({ source, headers: cache }),
    );
  },
};

export default nextConfig;
