// Clasificación de rutas para el proxy (optimistic checks) — puro y testeable.
// RF-06: sin sesión no se entra a rutas privadas; con sesión no se vuelve a
// páginas de auth. Fuente: docs de Auth.js v5 + guía de proxy de Next 16.

export const AUTH_ROUTES = ["/login", "/register"] as const;
export const PROTECTED_PREFIXES = [
  "/account",
  "/dashboard",
  "/activities",
] as const;

export type RouteKind = "auth" | "protected" | "public";

export function routeKind(pathname: string): RouteKind {
  if (AUTH_ROUTES.some((r) => pathname === r)) return "auth";
  if (
    PROTECTED_PREFIXES.some(
      (p) => pathname === p || pathname.startsWith(`${p}/`),
    )
  )
    return "protected";
  return "public";
}

/**
 * A dónde redirigir según el estado de sesión; null = dejar pasar.
 * La verificación optimista del proxy puede quedarse corta (token aún válido
 * pero sesión revocada); el DAL (authz.getCurrentUser) es la autoridad (D-22/D-28).
 */
export function proxyRedirect(
  kind: RouteKind,
  isLoggedIn: boolean,
): string | null {
  if (kind === "protected" && !isLoggedIn) return "/login";
  if (kind === "auth" && isLoggedIn) return "/account";
  return null;
}
