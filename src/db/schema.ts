import {
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

// users — identidad y aislamiento (RN-01, RN-15).
// Compatible con Auth.js adapter (id, name, email, emailVerified, image) para
// el link de Google de D-24, más passwordHash (nullable) y sessionVersion (D-22).
// Sin columnas derivadas (RNF-12).
export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    // nullable: una cuenta creada solo por Google (D-24) no tiene contraseña.
    passwordHash: text("password_hash"),
    name: text("name"),
    image: text("image"),
    emailVerified: timestamp("email_verified", {
      mode: "date",
      withTimezone: true,
    }),
    // Revocación server-side de sesiones JWE (D-22): se incrementa al cambiar
    // la contraseña; el callback de sesión compara esta versión contra el token.
    sessionVersion: integer("session_version").notNull().default(0),
    createdAt: timestamp("created_at", {
      mode: "date",
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", {
      mode: "date",
      withTimezone: true,
    })
      .notNull()
      .default(sql`now()`),
  },
  (t) => [uniqueIndex("users_email_key").on(t.email)],
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

// rate_limits — ventana fija por (acción, identificador). Suficiente para la
// escala del MVP sin servicios externos; sobrevive a instancias serverless.
// Identificador = IP (login/registro) o email (reset) — ver D-29.
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(), // `${action}:${identifier}`
  count: integer("count").notNull().default(1),
  windowStartedAt: timestamp("window_started_at", {
    mode: "date",
    withTimezone: true,
  })
    .notNull()
    .defaultNow(),
});

// password_reset_tokens — RF-04/D-09. Se guarda SOLO el hash SHA-256 del
// token enviado por email (un token filtrado en logs/BD no concede acceso).
// Un solo uso (usedAt) y expiración corta (TTL en el servicio).
export const passwordResetTokens = pgTable(
  "password_reset_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", {
      mode: "date",
      withTimezone: true,
    }).notNull(),
    usedAt: timestamp("used_at", { mode: "date", withTimezone: true }),
    createdAt: timestamp("created_at", {
      mode: "date",
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("password_reset_tokens_hash_key").on(t.tokenHash),
    index("password_reset_tokens_user_idx").on(t.userId),
  ],
);

// accounts — enlaces de proveedores OAuth (D-24). Propiedades con los nombres
// exactos que espera @auth/drizzle-adapter. Sin sessionsTable: la estrategia
// de sesión es jwt (D-22), el adapter solo persiste usuarios y enlaces.
export const accounts = pgTable(
  "accounts",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("provider_account_id").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    id_token: text("id_token"),
    session_state: text("session_state"),
    token_type: text("token_type"),
    scope: text("scope"),
    expires_at: integer("expires_at"),
    expires_in: integer("expires_in"),
    created_at: timestamp("created_at", {
      mode: "date",
      withTimezone: true,
    }),
  },
  (t) => [
    primaryKey({
      name: "accounts_provider_provider_account_id_key",
      columns: [t.provider, t.providerAccountId, t.userId],
    }),
  ],
);
