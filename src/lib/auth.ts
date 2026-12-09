import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { verifyCredentials } from "@/server/user-service";

// Auth.js v5 — D-04/D-22.
// Estrategia jwt (obligatoria con Credentials, doc oficial): la cookie es un
// JWE cifrado. La revocación server-side vive en el DAL (authz.getCurrentUser),
// que compara `sessionVersion` del token contra la BD en cada request autenticado
// — el callback de sesión no debe ser el punto de defensa (RNF-02).
export const { handlers, auth, signIn, signOut } = NextAuth({
  session: {
    strategy: "jwt",
    // 30 días; la revocación por sessionVersion puede acortarlo de hecho.
    maxAge: 60 * 60 * 24 * 30,
  },
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      name: "Email y contraseña",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Contraseña", type: "password" },
      },
      async authorize(credentials) {
        const email =
          typeof credentials?.email === "string" ? credentials.email : "";
        const password =
          typeof credentials?.password === "string" ? credentials.password : "";
        if (!email || !password) return null;
        const user = await verifyCredentials(email, password);
        if (!user) return null;
        // Auth.js guarda este objeto; el callback jwt() copia id/sessionVersion.
        return {
          id: user.id,
          email: user.email,
          name: user.name ?? undefined,
          sessionVersion: user.sessionVersion,
        };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.sessionVersion = user.sessionVersion;
      }
      return token;
    },
    session({ session, token }) {
      // El token llega tipado desde el @auth/core anidado (pnpm), donde el
      // augmentation de next-auth/jwt no aterriza en lecturas: cast acotado.
      const tokenId = token.id as string | undefined;
      const tokenVersion = token.sessionVersion as number | undefined;
      if (session.user && tokenId) {
        session.user.id = tokenId;
        // solo como CLAIM del token; la autoridad es la columna de BD que lee
        // el DAL (authz.getCurrentUser) — RNF-02.
        session.user.sessionVersion = tokenVersion;
      }
      return session;
    },
  },
});
