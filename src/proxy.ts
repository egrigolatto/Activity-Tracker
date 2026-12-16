import { NextResponse, type NextRequest } from "next/server";
import { decode } from "next-auth/jwt";
import {
  pickSessionCookieName,
  proxyRedirect,
  routeKind,
} from "@/lib/route-access";

// Proxy de Next 16 (antes middleware): SOLO checks optimistas sobre la cookie
// de sesión — nunca BD (corre en todo request/prefetch, guía authentication).
// La autorización real vive en el DAL (authz) y en cada server action (RNF-02).

export async function proxy(request: NextRequest) {
  const kind = routeKind(request.nextUrl.pathname);
  if (kind === "public") return NextResponse.next();

  const secret = process.env.AUTH_SECRET;
  if (!secret) return NextResponse.next(); // sin config, el DAL ya protege

  // Auth.js usa nombres de cookie distintos por esquema (ver D-30): se lee el
  // que exista y se decodifica con ese salt.
  const cookies = request.cookies
    .getAll()
    .reduce<Record<string, string>>((acc, c) => {
      acc[c.name] = c.value;
      return acc;
    }, {});
  const cookieName = pickSessionCookieName(cookies);
  let isLoggedIn = false;
  if (cookieName) {
    try {
      const token = await decode({
        token: cookies[cookieName],
        secret,
        salt: cookieName,
      });
      isLoggedIn = Boolean(token?.id);
    } catch {
      // Cookie corrupta, expirada o firmada con otro secret: tratar como
      // anónimo (nunca 500; /login y el resto deben seguir siendo alcanzables).
      isLoggedIn = false;
    }
  }

  const to = proxyRedirect(kind, isLoggedIn);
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
    "/timer/:path*",
    "/login",
    "/register",
  ],
};
