// Guard D-24 (puro, testeable): el auto-link por email de Google (flag
// allowDangerousEmailAccountLinking) SOLO es aceptable porque Google entrega
// emails verificados. Si el profile no afirma email_verified === true, se
// rechaza el ingreso: nadie puede apropiarse de una cuenta con un email
// "parecido" no verificado en otro proveedor.
export function isGoogleEmailVerified(
  profile: Record<string, unknown> | null | undefined,
): boolean {
  return profile?.email_verified === true;
}
