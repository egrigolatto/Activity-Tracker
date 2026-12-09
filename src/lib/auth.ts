import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";

// Auth.js v5 — D-04/D-22.
// Estrategia jwt obligatoria con Credentials (doc oficial). La cookie es un
// JWE cifrado por Auth.js; la revocación server-side llega en T2.2 con el
// callback de sesión comparando `sessionVersion` contra la tabla `users`.
// authorize() devuelve null a propósito: es el stub de T1.4, la verificación
// real (argon2id + búsqueda) se implementa en T2.2. NUNCA autenticar aquí.
export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt" },
  providers: [
    Credentials({
      name: "Email y contraseña",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Contraseña", type: "password" },
      },
      async authorize() {
        return null;
      },
    }),
  ],
});
