import type { DefaultSession } from "next-auth";

// Aumento de tipos de Auth.js v5 (JWT + session), según
// https://authjs.dev/getting-started/typescript
declare module "next-auth" {
  interface Session {
    user: {
      /** id de `users` — lo inyecta el callback jwt(). */
      id: string;
      /** claim del token; se valida contra BD en el DAL antes de confiar (D-22). */
      sessionVersion?: number;
    } & DefaultSession["user"];
  }

  interface User {
    id: string;
    /** Version de sesión para revocación server-side (D-22). */
    sessionVersion?: number;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    sessionVersion?: number;
  }
}
