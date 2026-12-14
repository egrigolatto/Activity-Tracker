# Plan de tareas — Activity Tracker

> Última actualización: 2026-12-13
> Estado general: **Fases 0–3 completadas** — próxima: Fase 4 (dashboard, desglosar al iniciar)

## Definición de terminado (por tarea)

- [ ] Código funcionando en local con la regla de negocio aplicable verificada.
- [ ] Tests asociados escritos y en verde (según [docs/development/testing-strategy.md](docs/development/testing-strategy.md)).
- [ ] `lint` + `typecheck` sin errores.
- [ ] Documentación actualizada si la implementación se desvió del diseño (y registro en docs/decisions.md).

Las referencias RF-xx / RN-xx / RNF-xx / HU-xx apuntan a los documentos de `docs/product/`; D-xx / P-xx y RN-Dxx apuntan a [docs/decisions.md](docs/decisions.md) y [docs/product/business-rules.md](docs/product/business-rules.md); `source-brief §n` a [docs/product/source-brief.md](docs/product/source-brief.md). En las fases en modo hoja de ruta, el formato completo (objetivo/componentes/dependencias/criterio) se aplica al desglosarse.

---

## Fase 0 — Documentación y decisiones ✅

- [x] T0.1 Análisis funcional, identificación de contradicciones y escenarios
  - Criterio de aceptación: incongruencias y vacíos del análisis resueltos con el usuario y registrados como decisiones canónicas (D-05…D-10) y reglas derivadas (RN-D1…RN-D7). **Hecho 2026-12-08.**
- [x] T0.2 Aprobación de la propuesta técnica y de documentación
  - Criterio de aceptación: aprobación explícita del usuario del registro completo de decisiones (D-01…D-15 y sucesivas). **Hecho.**
- [x] T0.3 Documentación completa del proyecto
  - Componentes: README.md, docs/product/*, docs/architecture/*, docs/development/*, docs/decisions.md, TASKS.md.
  - Criterio de aceptación: set generado con estados Confirmado/Propuesto/Pendiente y revisado.

---

## Fase 1 — Bootstrap técnico

- [x] T1.1 Crear proyecto Next.js + TypeScript + Tailwind con pnpm
  - Objetivo: base de la aplicación corriendo.
  - Componentes: `src/app/` (layout raíz, página placeholder), `tsconfig.json` estricto.
  - Dependencias: ninguna.
  - Criterio de aceptación: `pnpm dev` sirve la app sin errores; TS en `strict`. (RNF-08)
  - **Hecho 2026-12-08**: Next 16.5.1 + React 19.3.1 + Tailwind 4; `pnpm build` en verde. El template trae `cacheComponents` y `partialPrefetching` activados (ver D-20). Scaffold generado en temp y fusionado respetando `docs/`; `.gitignore` con excepción `!.env.example`; AGENTS.md extendido con contexto de proyecto.
- [x] T1.2 Tooling de calidad: ESLint, Prettier, scripts de package
  - Scripts: `dev`, `build`, `lint`, `typecheck`, `format`, `format:check`, `test`, `test:watch` (los `db:*` entran en T1.3 y `test:e2e` con Playwright en Fase 2, para no dejar scripts muertos).
  - Criterio de aceptación: `pnpm lint && pnpm typecheck` verdes en un repo limpio.
  - **Hecho 2026-12-08**: Prettier 3 + eslint-config-prettier (flat config) + Vitest 5 (smoke test en verde); `@types/node` subido a ^24 (coincide con el runtime y resuelve peer de Vitest). Caveat conocido: peer warnings de `eslint-config-next` (plugins que declaran soporte hasta ESLint 9 sobre ESLint 10) — lint funciona; herencia del template.
- [x] T1.3 Esquema Drizzle + conexión a Neon + migraciones
  - Componentes: `src/db/` (cliente y configuración Drizzle; el schema de negocio se define en la fase correspondiente), `drizzle/` migraciones, `.env.example` con `DATABASE_URL`, `AUTH_SECRET`, `AUTH_URL` (variables de email se añaden en T2.4).
  - Dependencias: T1.1.
  - Criterio de aceptación: `pnpm db:generate && pnpm db:migrate` aplican contra Neon sin errores; smoke test de conexión en Vitest. (RNF-05, RNF-06)
  - **Hecho 2026-12-09**: driver `neon-serverless` (Pool con transacciones), `db:migrate` aplicado contra Neon real, smoke `select 1` en verde, `db:generate` no-op válido con schema vacío (esperado; primera migración real en T2.1). `vitest.setup.ts` carga `.env.local` para tests; `.env.example` documenta claves; `allowBuilds.esbuild` aprobado para drizzle-kit.
- [x] T1.4 Instalar Auth.js sin flujos todavía
  - Componentes: `src/lib/auth.ts` con adapter Drizzle y provider Credentials stub.
  - Dependencias: T1.3.
  - Criterio de aceptación: proyecto compila con Auth.js configurado; no hay páginas de login aún.
  - **Hecho 2026-12-09**: `next-auth@5.0.0-beta.32` (canal beta: la doc oficial exige estrategia `jwt` con Credentials → registrada D-22, que corrige D-04; `@auth/drizzle-adapter` desinstalado por especulativo). `src/lib/auth.ts` con provider Credentials en stub (`authorize → null`) + route handler `/api/auth/[...nextauth]`. Smoke en `next start`: `/api/auth/providers` y `/api/auth/csrf` responden OK. `AUTH_SECRET` generado en `.env.local` (sin exponer). Nota: las `sessions` del DOMINIO (temporizador) no se tocan aquí — llegan en Fase 5.
- [x] T1.5 CI con GitHub Actions
  - Objetivo: `lint`, `typecheck`, `test` en cada push/PR.
  - Criterio de aceptación: pipeline verde en rama principal.
  - **Hecho 2026-12-09**: workflow `CI` (format:check + lint + typecheck + test + build) en push/PR a main/develop; run 48300745477 verde. Dos hallazgos de la primera corrida: (a) `tsc` a limpio necesita los tipos de rutas de Next → el script `typecheck` ahora corre `next typegen` primero (fix d6337c4); (b) actions actualizadas a checkout@v7/setup-node@v7/pnpm-action-setup@v6 (warning Node 20). Repo remoto: github.com/egrigolatto/Activity-Tracker (público, MIT).
- [x] T1.6 Deploy "hello" en Vercel con Neon de producción
  - Criterio de aceptación: preview deploy accesible; app lee `DATABASE_URL` de entorno.
  - **Hecho 2026-12-09**: producción en **https://activity-tracker-delta-sand.vercel.app** (200 anónimo verificado, `x-vercel-cache: HIT`; `/api/auth/providers` responde con el dominio real → confirma AUTH_URL innecesario). Incidente documentado: el proyecto importado con `main` solo-docs quedó corrupto (deploys Ready que el edge no servía); se borró y recreó, se migraron envs y se linkeó GitHub con rama de producción `main`. **Vercel Deployment Protection queda ON por decisión del usuario** (hoy la URL de producción responde 200; revisar Settings → Deployment Protection si algún visitante viera login de Vercel). Ver D-27.

## Fase 2 — Autenticación y aislamiento

- [x] T2.1 Tabla `user` + registro con validación Zod
  - Componentes: `src/db/schema` (user con columnas compatibles con Auth.js adapter: email UK, password_hash nullable, email_verified, name/image, session_version default 0; D-22/D-24), server action `register`, página `/register`.
  - Criterio de aceptación: email único, password hasheada con argon2id (RNF-01, D-16), errores de formulario claros. (RF-01)
  - **Hecho 2026-12-09**: (a) tabla + primera migración aplicada a Neon con tests de constraint; (b) `src/lib/password.ts` argon2id OWASP (`@node-rs/argon2`, valor numérico del enum + test de prefijo); (c) `registerUser` en `src/server/user-service.ts` (unicidad por índice de BD, sin TOCTOU; errores por campo en español con Zod 4), server action `useActionState` + página `/register` (estática, cacheComponents OK). Stubs/aliases: `server-only` no-op en Vitest. Tests: 6 archivos/15 verdes (3 de integración live contra Neon con limpieza). Pendiente e2e Playwright en T2.6.
- [x] T2.2 Login + sesión JWE + logout con `sessionVersion`
  - Dependencias: T2.1.
  - Criterio de aceptación: sesión sobrevive reload (cookie JWE); logout elimina la cookie; el callback valida `sessionVersion` contra BD y un cambio de contraseña invalida sesiones previas. (RF-02, RF-03, D-22)
  - **Hecho 2026-12-09**: (a) `authorize()` real vía `verifyCredentials` (dummy-hash iguala timing email-inexistente vs password-erróneo), callbacks jwt/session con `id`+`sessionVersion`, DAL `authz.getCurrentUser/requireUser` (revalida versión contra BD → revocación D-22). (b) `/login` (form `useActionState` + `signIn`: `AuthError`→error genérico, `NEXT_REDIRECT` se re-lanza), `/account` protegido (PPR: shell estático + contenido tras `<Suspense>`), `logoutAction`. Smoke HTTP end-to-end: anónimo sin filtración, sesión válida muestra datos, logout limpia cookie (`Max-Age=0`), bump de `session_version` revoca token viejo. Lección: bajo `cacheComponents` la lectura de sesión DEBE ir tras `<Suspense>` (ver D-28). Tests: 20 unit/integration. Pendiente: e2e Playwright (T2.6), middleware (T2.3).
- [x] T2.3 Proxy de rutas protegidas
  - Criterio de aceptación: sin sesión → redirect a `/login`; con sesión → no puede volver a páginas de auth. (RF-06)
  - **Hecho 2026-12-09**: Next 16 renombró middleware a **`src/proxy.ts`** (doc local). Solo checks optimistas sobre la cookie (`getToken`, sin BD — corre en cada request/prefetch); regla de rutas extraída a `src/lib/route-access.ts` (pura, 5 unit tests). Smoke HTTP: anónimo /account→307 /login · autenticado /login→307 /account · sesión válida→200 con datos · tras logout→307 /login. La autorización fina sigue en el DAL (D-28).
- [x] T2.4 Recuperación de contraseña por email
  - Componentes: tokens reset con expiración en BD, interfaz de envío de email (resuelve P-01), pantalla "solicitar reset" y "definir nueva".
  - Dependencias: T2.2.
  - Criterio de aceptación: flujo completo e2e con casilla de test; token expirado rechazado. (RF-04)
  - **Hecho 2026-12-09**: tabla `password_reset_tokens` (solo SHA-256 del token, TTL 30 min, un link vivo por cuenta, un uso; migración 0002 aplicada). `src/server/email.ts` — adaptador Resend por fetch (sin SDK) + modo consola automático sin API key (P-01 cerrada con Resend). `requestPasswordReset` (respuesta genérica anti-enumeración) + `completePasswordReset` (argon2id nueva + **sessionVersion+1 dentro de transacción → revoca sesiones, D-22**). Páginas `/forgot-password` y `/reset-password/[token]` (PPR `instant=false` por `params`), banner `?reset=ok` y link desde /login. Tests: 3 unit email + 4 integración + 2 e2e (8/8 verdes). UX: login/registro conservan el email tipeado tras error.
- [x] T2.5 Rate limiting en login/registro/reset
  - Criterio de aceptación: defaults 5 intentos / ventana 15 min (configurables; calibrar en P-04); bloqueo temporal con mensaje claro. (RNF-03)
  - **Hecho 2026-12-09**: limiter por BD con upsert atómico (D-29) + tabla `rate_limits` (migración 0001 aplicada a Neon) + `consumeRateLimit/purgeExpiredRateWindows` + `clientIpFromForwardedFor`. Integrado en `loginAction` y `registerAction` (reset lo usará en T2.4). Tests: 3 unit IP + 4 integración (límite, independencia, ventana caducada, purga). El bloqueo visible en UI se cubrirá en e2e T2.6.
- [x] T2.6 Suite de aislamiento y e2e de auth
  - Objetivo: Playwright cubre registro→login→logout→ruta protegida, reset y acceso cruzado U2→recursos de U1 (RF-05, en lo existente); Vitest cubre esquemas.
  - Criterio de aceptación: escenarios de testing-strategy.md Fase 2 en verde.
  - **Hecho 2026-12-09**: harness Playwright (config: build+start en :3000 con `AUTH_URL` explícito — Auth.js usa AUTH_URL como override del host y rompe redirects si desentona; proyectos chromium + mobile; global setup/teardown limpian datos `e2e-%` y rate limits de la BD compartida). Specs: flujo feliz completo (registro→login→account→logout→acceso bloqueado), email duplicado, credenciales inválidas, **revocación sessionVersion end-to-end** y smoke móvil. 6/6 ✓ (~11s). Descubrimiento clave documentado en D-28: bajo PPR el `redirect()` del servidor dentro de `<Suspense>` no mueve la barra en carga dura y `/login` rebotaba en el proxy (token revocado pero bien formado = loop); la salida correcta de sesión revocada es `signOut` (limpia cookie). Reset por email no tiene UI todavía (T2.4) — su e2e se agrega allí; acceso cruzado U2→U1 cubierto por DAL/proxy hasta que existan recursos (F3+). CI: job e2e pendiente de secrets (P-09).
- [x] T2.7 Sign-in con Google (D-24)
  - Componentes: re-instalar `@auth/drizzle-adapter` con tablas `accounts`/`verification_tokens`, provider Google (`allowDangerousEmailAccountLinking` + `email_verified`), botones en `/login` y `/register`, envs `AUTH_GOOGLE_ID`/`AUTH_GOOGLE_SECRET`.
  - Prequisito del usuario: OAuth client en Google Cloud Console — **listo** (credenciales cargadas en `.env.local`).
  - Dependencias: T2.2.
  - Criterio de aceptación (RF-33): primer ingreso Google crea user+account; login Google con email ya registrado (password) accede a la misma cuenta; cuenta sin password no recibe token de reset; tests de link y no-duplicación en verde.
  - **Hecho 2026-12-10**: adapter con tablas propias (`accounts` PK compuesta + FK cascade, migración 0003 aplicada; `verification_tokens` omitida — sin magic links; `sessions` no necesaria por jwt). Provider Google auto-detectando envs + flag de link condicionada al guard `isGoogleEmailVerified` en el callback `signIn`. Botón compartido (form server action, funciona sin JS) en login/registro; aviso `?error=google`. E2E: providers incluye google, el botón navega a accounts.google.com, botones visibles; 11/11 verdes sin regresión del flujo password. **Falta validación manual**: primer login real con tu Gmail (test user) para confirmar creación/enlace en BD — se hace en el smoke de producción tras subir las envs a Vercel.

---

## Fase 3 — Actividades (desglosada 2026-12-12)

- [x] T3.1 Esquema categories + activities
  - Componentes: `categories` (slug UK, seed 6 valores D-12), `activities` (userId FK cascade, categoryId FK restrict, `activity_status` enum PG, timestamps, índices dashboard), migración 0004 aplicada, `pnpm db:seed` idempotente (`.mjs` sin deps, verificado 2x).
  - Dependencias: T2.x.
  - Criterio de aceptación: migración limpia en Neon; integration tests de FK/enum/cascade (54 unit+integration verdes).
  - **Hecho 2026-12-12**: incluye hallazgo de test reutilizado (errores de Drizzle viajan en `cause` — mismo helper que D-29).
- [x] T3.2 `activity-service` (CRUD dueño-céntrico) + Zod
  - Componentes: `src/server/activity-service.ts` (`create/list/get/update/changeStatus/deleteActivityPreview/delete`), `src/lib/validations/activity.ts`; **toda operación filtra por userId (RN-01/RN-15)**; recursos ajenos → null/404; confirmación de borrado expone nº de sesiones (tablas F5 → devolver 0 hasta entonces, interfaz ya lista).
  - Criterio: unit de validaciones/transiciones de estado (RF-11, RN-14); integración U1↛U2 (404) y borrado en cascada.
  - **Hecho 2026-12-12**: service + validaciones (`activity.ts` con la tabla de transiciones como función pura del domain-model). Unit: transiciones + schemas; integración con dos dueños: invisibilidad ajena (get/list/update/status/delete), ciclo RN-14, delete→not_found idempotente. Suite 65/66 ✓. Aprendizajes Drizzle: `returning` no admite columnas de join (relectura con `getActivity`); shape cruzado exige `innerJoin` explícito.
- [x] T3.3 UI de actividades
  - Componentes: `/activities` (PPR protegida, lista del usuario), alta/edición (modal o página), cambio de estado, borrado con confirmación (RF-07…RF-10).
  - Criterio: e2e CRUD completo (crear DocuMind → editar → pausar → borrar).
  - **Hecho 2026-12-13**: páginas `/activities` (shell + Suspense, D-28), `/activities/new` y `/activities/[id]/edit` (esta `instant=false`: resolver `params` dentro de Suspense con navegación SPA dejaba el form montado-oculto — hallazgo documentado); acciones server dueño-céntricas (`requireUserId` en cada action); `ActivityForm` reutilizado, `StatusButtons` (form+bind por transición permitida), `DeleteButton` en dos pasos con texto de sesiones (sessionCount listo para F5), etiquetas ES en `src/lib/labels.ts`, home reemplazada por landing con CTAs, link a actividades desde `/account`. E2E nuevo (4 specs: anónimo 307, ciclo completo, validación server, más 14/14 suite). Lecciones: PPR puede dejar montado el form de la página anterior (los testes usan `:visible`); AUTH_URL de .env.local mandó redirects a :3000 en sondas de otros puertos; 3 servers + chromium = OOM (137) que fingía "crash" de rutas.
- [x] T3.4 Cierre de fase: cobertura, limpieza, doc de decisiones local
  - **Hecho 2026-12-13**: auditoría RF-07…RF-12 con trazas (list/get y categories anotadas en código); removidos los 5 svgs huérfanos del template; README (roadmap + demo) actualizado; suite final: 65/66 vitest, 14/14 e2e, CI en verde por cada commit.

## Fase 4 — Dashboard (desglosada 2026-12-13)

- [x] T4.1 Consulta derivada del dashboard
  - Criterio: unit del cálculo de días/umbrales (reloj inyectado); integración de orden con/creación mixta.
  - **Hecho 2026-12-13**: `src/lib/inactivity.ts` (puro: días + niveles 7/21 con umbrales inyectables, 4 unit) + `src/server/dashboard.ts` (`getDashboardActivities`: solo `active` RN-05/06, oldest-first, `lastSessionAt/totalMs` nulos hasta F5 — la forma del tipo ya está lista para el COALESCE, D-18). 2 integración (exclusión pausadas, aislamiento de dueño, niveles por antigüedad). Flak resuelto: backdates con margen de 1 min vs floor de `now()` del server.
- [x] T4.2 Página /activities/:dashboard + tarjetas RF-14
  - Criterio: responsive; vacío y mixtos.
  - **Hecho**: `/dashboard` PPR (◐) con shell estático + feed en Suspense (D-28), `DashboardCard` con rank, chip de nivel (`data-level`), métricas RF-14, badge "sin sesiones" (RN-D2/RF-15) por `data-testid`, vacío con CTA; link "Panel" desde `/account`.
- [x] T4.3 e2e dashboard
  - Criterio (D-18): orden con antigüedades/estados mixtos y badge "sin sesiones"; orden con sesiones → F5.
  - **Hecho**: `seedDashboardActivities` (30/10/1 días + una pausada de 40 que no debe verse) + 2 specs (anónimo 307; orden, chips por umbral, 3 badges). Suite total: **16/16 e2e**, 72 vitest, typecheck 0.

## Fase 5 — Temporizador y sesiones (desglosada 2026-12-13; la crítica)

- [x] T5.1 Esquema `sessions` + `focus_intervals`
  - Criterio: migración aplicada; integración: violaciones de ambos índices únicos, cascade activity→sessions→intervals, completed no bloquea nueva sesión.
  - **Hecho 2026-12-13**: migración 0005 aplicada a Neon. Invariantes como índices parciales únicos: `sessions_one_open_per_user` (RN-11: running|interrupted bloquean, completed libera) y `focus_intervals_one_open_per_session` (pausa=reanuda sin estados extra). id de sesión sin default (D-11), `pomodoro_config` jsonb (M-01), cascadas D-08 verificadas por test. 5 integración nuevas (77/78 suite).
  - Componentes: `sessions` (id uuid **generado por el cliente**, PK = idempotencia D-11; userId/activityId FK cascade; `mode` pomodoro|custom; `status` running|interrupted|completed (D-17: sin estado discarded — se BORRA); startedAt/endedAt; comment; pomodoroConfig jsonb snapshot; índices: **único parcial "una sesión abierta por usuario"** `(user_id) WHERE status IN (running,interrupted)` — RN-11 como invariante de BD; `(activity_id, started_at)`); `focus_intervals` (sessionId FK cascade, startedAt, endedAt nullabierto = en curso; **único parcial un intervalo abierto por sesión**; sin filas de pausa/descanso — son huecos, RN-D5).
  - Criterio: migración aplicada; integración: violaciones de ambos índices únicos, cascade activity→sessions→intervals, completed no bloquea nueva sesión.
- [x] T5.2 Núcleo puro de tiempo/reconciliación (`src/lib/session-time.ts`)
  - Funciones puras con reloj inyectado: `effectiveMs(intervals, now)`, `reconcileOpenInterval(open, now, toleranceMs)` → `{kind:"close"}` si brecha ≤ tolerancia | `{kind:"interrupt", countedMs}`; la máquina de fases del Pomodoro (reducer) se implementa como módulo puro en T5.4 junto a su UI.
  - Criterio: **100% de ramas** (política de testing-strategy; la zona de mayor riesgo): cortes, suspensiones, brechas límite, 0 efectivo, doble cierre.
  - **Hecho 2026-12-13**: `effectiveMs` (suma con clamp anti-skew), `reconcileOpenInterval(lastAlive, now, tolerancia)` (≤ tolerancia → **continue**: una recarga no parte el foco; > → interrupt con crédito topado a la tolerancia; límite inclusivo; `lastAlive` = max(inicio del intervalo, keepalive `last_seen_at`), ver D-05 actualizado), `finalizeSession` (cierra abierto en max(start, now); `saveable = total>0` centraliza D-07/RN-10). Unit con reloj fijo y **coverage 100 % ramas/statements** — umbral por archivo fijado en vitest.config (falla CI si baja) + script `test:coverage`.
- [x] T5.3 `SessionService` (BD + reglas)
  - Criterio: integración contra Neon (invariante RN-11 con dos llamadas concurrentes reales, idempotencia por uuid, reglas 9–13).
  - **Hecho 2026-12-13**: `startSession` (actividad propia+active RF-26, tx sesión+intervalo, dup→`session_open_exists`), `pause/resume` (pausa=descanso=hueco RN-D5; resume idempotente), `finishSession` (delegando en `finalizeSession`; 0 efectivo → DELETE total D-07/RN-10 verificado sin huérfanos), `getOpenSession`, `reconcileOpenSession` (política D-05 vía session-time), `resolveInterruptedSession` (save con minutos confirmados ajustando el último intervalo / discard = DELETE D-17). Zod en inputs, reloj inyectado en todo. 6 integración incluyendo **dos starts concurrentes reales** (Promise.all → gana uno por índice único). 95/96 suite, typecheck 0, build ✓.
- [x] T5.4 Componente temporizador (client)
  - Máquina de fases Pomodoro (focus→corta→…→larga por ciclo, defaults 25/5/15/4 configurables) + modo custom (duración definida, sin ciclos; finalización manual); display por `setInterval` PERO la verdad = timestamps enviados al servidor (RNF-15); snapshot de contexto en localStorage solo como acelerador de UX; reintentos de red idempotentes; `visibilitychange` re-sincroniza.
  - Criterio: unit del reducer de fases con reloj fake; e2e con `page.clock`.
  - **Hecho 2026-12-13** (commits T5.4a/b): `pomodoro-machine.ts` puro (7 unit) + `/timer/[activityId]` con acciones server por evento, banner de interrumpida y resolve UI. Nota: la reconciliación usa `last_seen_at` (keepalive 45 s, nueva columna 0006) — **una recarga no parte el foco**; solo la ausencia > tolerancia marca interrupted.
- [x] T5.5 Integración UI rutas
  - **Hecho 2026-12-13**: CTA "▶ Trabajar ahora" (dashboard) y "▶ Trabajar" (cards actividades); layout protegido con `OpenSessionBanner` (running verde / interrupted ámbar) tras `<Suspense>` (D-28); RN-11: navegar a otra actividad con corrida activa redirige a la corrida. Hotfix post-deploy: `/timer` faltaba en `PROTECTED_PREFIXES` **y** en `config.matcher` del proxy (la clasificación sin matcher no se ejecuta → anónimo recibía 200); agregados ambos + unit que verifica la sincronía matcher↔prefijos.
- [x] T5.6 e2e del corazón
  - **Hecho 2026-12-13** (timer.spec.ts, 4 casos): recarga a mitad de foco → misma corrida/intervalo intacto; doble clic Iniciar → 1 sesión; 2ª pestaña → ve corrida existente sin duplicar; ausencia larga (backdate last_seen+intervalo) → interrupted + banner ámbar → confirmar minutos → completed, y descarte → DELETE (D-17). Suite completa 20/20 e2e + 104/105 vitest.
- [x] T5.7 Dashboard v2 con sesiones (cierra D-18)
  - **Hecho 2026-12-13**: `getDashboardActivities` = única consulta agregada con LATERAL sobre `focus_intervals` de sesiones `completed` (COALESCE(última sesión, created_at) para orden, totalMs real, sessionCount); corrida `running` no cuenta (RN-09) verificado en integración. Nuevos campos en card: última sesión / tiempo total reales; badge `sin-sesiones` sigue para actividades vírgenes.

## Fase 6 — Detalle, historial y derivados (hoja de ruta)

- [ ] T6.1 Página de detalle con métricas derivadas e historial cronológico. (RF-29, RF-30)
- [ ] T6.2 Edición de comentario y eliminación de sesión con recálculo automático. (RF-31, RF-32, D-14)
- [ ] T6.3 Tests: derivados tras editar/borrar sesión; e2e "retomar con contexto".

## Fase 7 — Endurecimiento y despliegue (hoja de ruta)

- [ ] T7.1 Suite e2e completa (desktop + viewport móvil), revisión de seguridad (RNF-01..04) y verificación de rendimiento del dashboard (RNF-13).
- [ ] T7.2 Pulido UX y a11y básico (RNF-07, RNF-14).
- [ ] T7.3 Deploy final + smoke en producción + docs de uso (P-02).

---

## Backlog post-MVP (referencia)

Ver lista en [docs/product/mvp-scope.md](docs/product/mvp-scope.md) y fases post-MVP en [docs/development/implementation-plan.md](docs/development/implementation-plan.md).
