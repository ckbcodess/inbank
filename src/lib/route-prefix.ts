"use client";

import { usePathname } from "next/navigation";

/** Returns `"/business"` inside the business shell and `""` inside personal banking. */
export function useRoutePrefix(): string {
  const pathname = usePathname();
  return pathname.startsWith("/business") ? "/business" : "";
}

/** Returns `"/business/insure"` or `"/insure"`. */
export function useInsureBase(): string {
  return `${useRoutePrefix()}/insure`;
}

/** Returns `"/business/loans"` or `"/loans"`. */
export function useLoansBase(): string {
  return `${useRoutePrefix()}/loans`;
}
