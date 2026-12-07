"use client";

import { usePathname } from "next/navigation";
import { AdminDashboardSkeleton, ListPageSkeleton } from "@/components/states/PageSkeletons";
import LoadingReveal from "@/components/states/LoadingReveal";

/** The dashboard has its own shape; every other admin page that has no loading file of its own is a list. */
function LoadingScreen() {
  const pathname = usePathname();
  return pathname === "/admin" ? <AdminDashboardSkeleton /> : <ListPageSkeleton action={false} />;
}

export default function Loading() {
  return (
    <LoadingReveal>
      <LoadingScreen />
    </LoadingReveal>
  );
}
