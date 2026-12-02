import { NextResponse, type NextRequest } from "next/server";

/**
 * Coarse route guard: requests to protected pages without a session cookie go to
 * sign-in. Role and setup checks happen client-side against /auth/me (Guard).
 * The dev mock has no cookie, so the check is skipped when it is enabled.
 */
const PROTECTED = ["/home", "/exams", "/attempts", "/progress", "/rewards", "/profile", "/setup", "/admin"];
const MOCK = process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_API_MOCK === "1";

export function proxy(request: NextRequest) {
  if (MOCK) return NextResponse.next();
  const { pathname, search } = request.nextUrl;
  // The Offline Library must open without a network round trip, so it is not gated here.
  if (pathname.startsWith("/exams/offline")) return NextResponse.next();
  const isProtected = PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (!isProtected || request.cookies.has("sulong_session")) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = "/sign-in";
  url.search = `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|serwist|icons|manifest.webmanifest|~offline|favicon.ico).*)"],
};
