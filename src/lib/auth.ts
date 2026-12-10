import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { getDb } from "@/db";
import { accounts, users } from "@/db/schema";
import { verifyCredentials } from "@/server/user-service";
import { isGoogleEmailVerified } from "@/lib/authz-google";

// Auth.js v5 — D-04/D-22/D-24.
// Estrategia jwt (obligatoria con Credentials): la cookie es un JWE. El adapter
// de BD persiste usuarios/enlaces de OAuth (Google), no sesiones.
// La revocación vive en el DAL (authz.getCurrentUser) comparando
// `sessionVersion` del token contra la BD en cada request autenticado.

// El adapter se construye solo si hay BD configurada: los flujos con Google
// la requieren; el build de CI (sin DATABASE_URL) sigue compilando y el login
// por password funciona en cualquier entorno con BD.
const adapter = process.env.DATABASE_URL
  ? DrizzleAdapter(getDb(), { usersTable: users, accountsTable: accounts })
  : undefined;

const googleEnabled = Boolean(
  process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET,
);

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter,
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
        return {
          id: user.id,
          email: user.email,
          name: user.name ?? undefined,
          sessionVersion: user.sessionVersion,
        };
      },
    }),
    // D-24: link automático por email (flag condicionada al guard de
    // email_verified del callback signIn). Auth.js auto-detecta
    // AUTH_GOOGLE_ID/AUTH_GOOGLE_SECRET.
    ...(googleEnabled
      ? [
          Google({
            allowDangerousEmailAccountLinking: true,
          }),
        ]
      : []),
  ],
  callbacks: {
    signIn({ account, profile }) {
      if (account?.provider === "google") return isGoogleEmailVerified(profile);
      return true;
    },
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
