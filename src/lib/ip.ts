// Extracción de IP cliente detrás de proxies (Vercel): x-forwarded-for trae
// "cliente, proxy1, …" — el primer elemento es el cliente. Puro y testeable.
export function clientIpFromForwardedFor(value: string | null): string {
  const first = value?.split(",")[0]?.trim();
  return first && first.length > 0 ? first : "unknown";
}
