import {
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type { SessionTimerState } from "../lib/session-timer-state";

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

// categories — tabla seed compartida (D-12, RF-12). Predefinidas en el MVP; la
// estructura habilita categorías por usuario post-MVP sin migrar datos.
export const categories = pgTable(
  "categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
  },
  (t) => [uniqueIndex("categories_slug_key").on(t.slug)],
);

export const CATEGORY_SLUGS = [
  "proyecto",
  "curso",
  "aprendizaje",
  "lectura",
  "personal",
  "otro",
] as const;

// activity_status — estados del source-brief §3.2. Enum nativo de Postgres:
// la validez del estado se garantiza aunque la app tenga un bug (RN/RNF-05).
export const activityStatusEnum = pgEnum("activity_status", [
  "active",
  "paused",
  "completed",
  "archived",
]);

// activities — unidad de seguimiento (RN-01: pertenece a un único usuario).
// Sin campos derivados (última sesión, totales): RNF-12.
export const activities = pgTable(
  "activities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }), // D-08: borrado en cascada
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }), // seed: no se borran
    name: text("name").notNull(),
    description: text("description"),
    status: activityStatusEnum("status").notNull().default("active"),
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
      .defaultNow(),
  },
  (t) => [
    // índice del dashboard (Fase 4): activities activas del usuario por antigüedad
    index("activities_user_status_idx").on(t.userId, t.status),
    index("activities_user_created_idx").on(t.userId, t.createdAt),
  ],
);

export type Activity = typeof activities.$inferSelect;
export type NewActivity = typeof activities.$inferInsert;

// ---- Fase 5: sesiones de concentración (domain-model) ----

export const sessionModeEnum = pgEnum("session_mode", ["pomodoro", "custom"]);
// D-17: no existe "discarded" — descartar una interrupted = DELETE.
export const sessionStatusEnum = pgEnum("session_status", [
  "running",
  "interrupted",
  "completed",
]);

// sessions — una corrida de temporizador (RN-D4). id lo genera el CLIENTE
// antes del primer POST: reintentos y dobles submits caen en el mismo row
// (D-11 idempotencia). userId duplicado a propósito de activity.userId para
// el índice de sesión única y auditoría barata; el servicio valida coherencia.
export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    activityId: uuid("activity_id")
      .notNull()
      .references(() => activities.id, { onDelete: "cascade" }), // D-08
    mode: sessionModeEnum("mode").notNull(),
    status: sessionStatusEnum("status").notNull().default("running"),
    startedAt: timestamp("started_at", {
      mode: "date",
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
    // Señal de vida del navegador (keepalive cada ~45 s): distingue "recargó
    // la página" de "desapareció horas" sin necesidad de sincronización
    // multi-pestaña (D-05/RNF-15; D-15 sigue sin heartbeats cross-tab).
    lastSeenAt: timestamp("last_seen_at", {
      mode: "date",
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
    endedAt: timestamp("ended_at", { mode: "date", withTimezone: true }),
    comment: text("comment"),
    // Snapshot de duraciones usadas en la corrida (M-01: config por sesión;
    // preferencias por usuario quedan pendientes).
    pomodoroConfig: jsonb("pomodoro_config"),
    // Estado operativo del temporizador (D-05): fase/ciclo/pausa/deadline.
    timerState: jsonb("timer_state").$type<SessionTimerState>(),
  },
  (t) => [
    // RN-11 como invariante de BD: a lo sumo UNA sesión abierta por usuario
    uniqueIndex("sessions_one_open_per_user")
      .on(t.userId)
      .where(sql`${t.status} IN ('running', 'interrupted')`),
    index("sessions_activity_started_idx").on(t.activityId, t.startedAt),
  ],
);

// focus_intervals — único portador de tiempo trabajado (RN-D5). endedAt null =
// concentración en curso. Pausas y descansos NO tienen filas: son huecos.
export const focusIntervals = pgTable(
  "focus_intervals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    startedAt: timestamp("started_at", {
      mode: "date",
      withTimezone: true,
    }).notNull(),
    endedAt: timestamp("ended_at", { mode: "date", withTimezone: true }),
  },
  (t) => [
    // a lo sumo un intervalo abierto por sesión (el "abierto" lo maneja el
    // servicio cerrando/reabriendo; el índice lo hace imposible en BD)
    uniqueIndex("focus_intervals_one_open_per_session")
      .on(t.sessionId)
      .where(sql`${t.endedAt} IS NULL`),
    index("focus_intervals_session_closed_idx").on(t.sessionId, t.endedAt),
  ],
);

export type Session = typeof sessions.$inferSelect;
export type FocusInterval = typeof focusIntervals.$inferSelect;

// ---- MCP: access tokens personales (PAT) ----
// Permiten que clientes MCP (OpenCode, etc.) invoquen herramientas en nombre
// del usuario sin reutilizar cookies de Auth.js. Solo se guarda el hash.
export const mcpTokens = pgTable(
  "mcp_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    tokenPrefix: text("token_prefix").notNull(),
    tokenHash: text("token_hash").notNull(),
    scopes: jsonb("scopes").$type<string[]>().notNull(),
    expiresAt: timestamp("expires_at", { mode: "date", withTimezone: true }),
    revokedAt: timestamp("revoked_at", { mode: "date", withTimezone: true }),
    lastUsedAt: timestamp("last_used_at", {
      mode: "date",
      withTimezone: true,
    }),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("mcp_tokens_token_hash_key").on(t.tokenHash),
    index("mcp_tokens_user_idx").on(t.userId),
  ],
);
