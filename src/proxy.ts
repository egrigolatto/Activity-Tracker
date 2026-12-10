import { NextResponse, type NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { proxyRedirect, routeKind } from "@/lib/route-access";

// Proxy de Next 16 (antes middleware): SOLO checks optimistas sobre la cookie
// de sesión — nunca BD (corre en todo request/prefetch, guía authentication).
// La autorización real vive en el DAL (authz) y en cada server action (RNF-02).

export async function proxy(request: NextRequest) {
  const kind = routeKind(request.nextUrl.pathname);
  if (kind === "public") return NextResponse.next();

  const secret = process.env.AUTH_SECRET;
  if (!secret) return NextResponse.next(); // sin config, el DAL ya protege

  const token = await getToken({ req: request, secret });
  const to = proxyRedirect(kind, Boolean(token?.id));
  if (to) {
    return NextResponse.redirect(new URL(to, request.url));
  }
  return NextResponse.next();
}

export const config = {
  // Se corre solo donde importa: rutas protegidas y de auth (el resto ni entra).
  matcher: [
    "/account/:path*",
    "/dashboard/:path*",
    "/activities/:path*",
    "/login",
    "/register",
  ],
};
