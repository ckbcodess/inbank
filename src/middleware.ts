import { NextResponse, type NextRequest } from "next/server";

/**
 * The live build has no retail side. Personal log-in, personal onboarding and the personal recovery screens
 * send the visitor to the business log-in instead. Local development keeps every retail address.
 */
const RETAIL_PREFIXES = ["/register", "/select-banking", "/login/migrate", "/login/forgot-pin"];

export function middleware(request: NextRequest) {
  if (process.env.NODE_ENV !== "production") return NextResponse.next();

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
