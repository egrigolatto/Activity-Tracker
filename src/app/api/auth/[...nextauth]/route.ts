import { handlers } from "@/lib/auth";

// Endpoint de Auth.js v5 (login/logout/csrf). Los flujos reales se activan
// en T2.2; el provider Credentials está en stub (authorize → null).
export const { GET, POST } = handlers;
