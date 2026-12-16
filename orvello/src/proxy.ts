import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

// Keeps signed-out visitors out of the merchant dashboard. This is the first check, not the only one:
// every Server Action and Route Handler under /dashboard verifies the session again (lib/session.ts).
export function proxy(request: NextRequest) {
  const signedIn = verifySession(request.cookies.get(SESSION_COOKIE)?.value) !== null;
  const { pathname, search } = request.nextUrl;

  if (pathname === "/login") {
    return signedIn ? NextResponse.redirect(new URL("/dashboard", request.url)) : NextResponse.next();
  }
  if (!signedIn) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", pathname + search);
    return NextResponse.redirect(login);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/login"],
};
