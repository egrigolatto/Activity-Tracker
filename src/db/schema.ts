import {
  integer,
  pgTable,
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
