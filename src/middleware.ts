import { NextResponse, type NextRequest } from "next/server";
import { RETAIL_SIDE_OPEN } from "@/lib/launch";

/**
 * The main deployment has no retail side. Personal log-in, personal onboarding and the personal recovery screens
 * send the visitor to the business log-in instead. Local development and preview deployments keep retail available.
 */
const RETAIL_PREFIXES = ["/register", "/select-banking", "/login/migrate", "/login/forgot-pin"];

export function middleware(request: NextRequest) {
  if (RETAIL_SIDE_OPEN) return NextResponse.next();

  const { pathname, searchParams } = request.nextUrl;
  const businessDoor = searchParams.get("type") === "business";
  const retail =
    ((pathname === "/login" || pathname === "/login/forgot-password") && !businessDoor) ||
    RETAIL_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (!retail) return NextResponse.next();

  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "?type=business";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/login", "/login/:path*", "/register", "/register/:path*", "/select-banking"],
};
