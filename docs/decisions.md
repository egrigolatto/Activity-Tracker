# Registro de decisiones — Activity Tracker

> Última actualización: 2026-12-08

Convención de estados: **Confirmado** (aprobado por el usuario) · **Propuesto** (recomendación pendiente de aprobación) · **Pendiente** (sin resolver) · **Superado** (reemplazado por otra decisión, indicar cuál).

Convención de referencias: `source-brief §n` refiere al brief original archivado en [docs/product/source-brief.md](product/source-brief.md); `RF-xx`/`HU-xx` a [functional-requirements.md](product/functional-requirements.md); `RN-xx`/`RN-Dxx` a [business-rules.md](product/business-rules.md); `RNF-xx` a [non-functional-requirements.md](product/non-functional-requirements.md).

## Decisiones

### D-01 — Enfoque de producto: continuidad, no gestión de proyectos
- **Fecha**: 2026-12-08 · **Estado**: Confirmado
- **Contexto**: necesidad personal de no perder el hilo entre múltiples actividades.
- **Decisión**: la app se centra en seguimiento de actividades, inactividad dinámica y sesiones con contexto; sin tareas, subtareas, equipos ni workflows.
- **Alternativas**: integrarse en Notion/Trello (no resuelve el problema del tiempo ni del foco); gestor de tareas clásico (complejidad sin valor para el objetivo).
- **Consecuencias**: alcance acotado; el diferenciador es el temporizador tolerante a fallos.

### D-02 — Monolito full-stack Next.js, sin backend Express
- **Fecha**: 2026-12-08 · **Estado**: Confirmado
- **Contexto**: source-brief §8 propone stack full-stack sencillo.
- **Decisión**: Next.js App Router con server actions como API interna; React + TypeScript + Tailwind.
- **Alternativas**: Express aparte (doble despliegue sin necesidad); Remix (menos alineado con el stack pedido).
- **Consecuencias**: un solo deploy (Vercel); compartir tipos y esquemas Zod entre capas.

### D-03 — PostgreSQL en Neon + Drizzle ORM
- **Fecha**: 2026-12-08 · **Estado**: Confirmado (proveedor evaluable)
- **Contexto**: datos relacionales claros; requisito de publicabilidad y free tier.
- **Decisión**: Neon como proveedor Postgres con driver serverless; Drizzle + drizzle-kit para esquema/migraciones.
- **Alternativas**: Supabase (solo usaríamos su Postgres; su auth/RLS se solapan con lo propio); SQLite (no publicable); Prisma (runtime y tooling más pesados).
- **Consecuencias**: Drizzle aísla al proveedor; cambiar a Supabase/propio es migración de config.

### D-04 — Autenticación con Auth.js Credentials
- **Fecha**: 2026-12-08 · **Estado**: Parcialmente superado por D-22 (el fragmento "sesiones en BD" no es viable con Credentials)
- **Contexto**: multiusuario desde el diseño; requisito de aislamiento (RN-15).
- **Decisión**: NextAuth v5 con provider Credentials. La estrategia de sesión quedó definida en D-22.
- **Alternativas**: JWT propio (más superficie de error); proveedores gestionados (coste externo, menos mérito de portfolio); Neon Auth/Better Auth (evaluada al detectar el conflicto; descartada por reabrir D-09 y la stack base).
- **Consecuencias**: una sola librería de auth, estándar del ecosistema; la revocación server-side se implementa vía `sessionVersion` (D-22).

### D-05 — Servidor autoritativo + reconciliación para el temporizador
- **Fecha**: 2026-12-08 · **Estado**: Confirmado (decisión del usuario en análisis, Q1)
- **Contexto**: contradicción entre RN-11 (una sesión activa) y RN-12 (sesiones sobreviven al navegador); cierre accidental con sesión corriendo.
- **Decisión**: eventos de sesión persistidos con timestamp del servidor; al reconectar, intervalo abierto se cierra si la brecha ≤ tolerancia (default 5 min, RN-D7), si no la sesión pasa a `interrupted` y el usuario confirma el tiempo real antes de iniciar otra.
- **Alternativas**: cliente autoritativo + localStorage (pierde datos, contradice RN-12); heartbeat (complejidad desproporcionada para MVP).
- **Consecuencias**: `Session.status` incluye `interrupted`; la UI del temporizador es reconstruible desde el servidor; es la mayor complejidad del proyecto → Fase 5 y tests exhaustivos.

### D-06 — Modelo Session + FocusInterval con todo derivado
- **Fecha**: 2026-12-08 · **Estado**: Confirmado
- **Contexto**: source-brief §5 prohíbe derivaciones innecesarias; RN-07, RN-08, RN-13.
- **Decisión**: una corrida = una `Session` con N `FocusInterval`; tiempo efectivo = suma de intervalos; pausas y descansos son huecos, no datos; última actividad, días sin actividad y totales se calculan en consulta.
- **Alternativas**: almacén de eventos tipo journal (más fiel, más complejo de consultar para el MVP); columnas derivadas desnormalizadas (violación RNF-12).
- **Consecuencias**: consultas agregadas en dashboard/historial; índices desde el inicio; evolución posible a journal vía ADR si surge necesidad de auditoría fina.

### D-07 — Sesiones con 0 tiempo efectivo no se guardan
- **Fecha**: 2026-12-08 · **Estado**: Confirmado (Q2 del usuario)
- **Contexto**: RN-10 no aclaraba si tales sesiones debían existir.
- **Decisión**: si al terminar no hay tiempo concentrado, no se crea registro y se avisa en pantalla.
- **Alternativa**: guardar con duración 0 (historial con ruido, consultas con filtros extra).
- **Consecuencias**: toda sesión `completed` tiene tiempo > 0 → RN-03/09 se simplifican.

### D-08 — Eliminación física en cascada de actividades, con confirmación
- **Fecha**: 2026-12-08 · **Estado**: Confirmado (Q5 del usuario)
- **Contexto**: RN-12 sugería preservación; brief permitía eliminar actividades sin definir el destino del historial.
- **Decisión**: DELETE real con cascada a sesiones e intervalos; confirmación explícita indicando sesiones afectadas; `archived` es la vía recomendada para conservar historial.
- **Alternativas**: soft delete (complejidad transversal); prohibir borrar (rígido).
- **Consecuencias**: FKs `ON DELETE CASCADE`; el texto de confirmación es parte de la UX de la Fase 3.

### D-09 — Recuperación de contraseña con email transaccional
- **Fecha**: 2026-12-08 · **Estado**: Confirmado (Q4 del usuario)
- **Contexto**: el MVP incluye reset de contraseña pero el stack no tenía cómo enviar email (inconsistencia detectada en el análisis entre source-brief §3.1 y §8).
- **Decisión**: se añade proveedor de email transaccional gratuito (Resend como primera opción; SMTP genérico como alternativa).
- **Alternativas**: reset asistido por admin (hueco funcional, mala experiencia publicable); excluir recuperación del MVP (contradice source-brief §3.1).
- **Consecuencias**: nueva dependencia externa en Fase 2; secretos en env; interfaz de envío desacoplada para poder cambiar de proveedor (P-01).

### D-10 — Restricción de temporizador por estado de actividad
- **Fecha**: 2026-12-08 · **Estado**: Confirmado (Q3 del usuario)
- **Contexto**: RN-05 y RN-06 no decían si se podía temporizar sobre actividades no activas.
- **Decisión**: solo `active`; en `paused` se ofrece reactivar en el acto; `completed`/`archived` exigen cambio de estado explícito (RN-14 manual).
- **Alternativas**: permitir temporizar en cualquier estado (diluye RN-05/RN-06); restringir solo a `active` sin aviso (rígido al retomar una pausada).
- **Consecuencias**: validación en `SessionService.startSession` + flujo UI de reactivación (RF-26).

### D-11 — Idempotencia de sesiones con uuid de cliente
- **Fecha**: 2026-12-08 · **Estado**: Confirmado
- **Contexto**: source-brief §5 pide evitar registros duplicados ante reintentos.
- **Decisión**: `Session.id` es uuid generado al iniciar la corrida; los endpoints de evento son idempotentes; constraint único natural por PK.
- **Alternativas**: heurística "última sesión hace < X segundos" (frágil ante reintentos lentos); claves de idempotencia HTTP externas (infraestructura innecesaria).
- **Consecuencias**: reintentos de red seguros; el snapshot local usa ese id para reconciliar.

### D-12 — Categorías como tabla seed
- **Fecha**: 2026-12-08 · **Estado**: Confirmado
- **Contexto**: categorías predefinidas en MVP pero evolución futura a personalizadas.
- **Decisión**: tabla `category` sembrada con los 6 valores; FK desde actividad; sin UI de gestión todavía.
- **Alternativa**: enum de Postgres (añadir valores después = migración y código disperso).
- **Consecuencias**: el post-MVP de categorías custom solo toca datos y UI.

### D-13 — Umbrales de inactividad 7/21 días configurables
- **Fecha**: 2026-12-08 · **Estado**: Confirmado; pendientes de calibración (P-04)
- **Contexto**: el dashboard necesita indicador visual sin procesos programados.
- **Decisión**: verde ≤ 7 días, amarillo 8–21, rojo > 21, gris sin sesiones; constantes de configuración.
- **Alternativas**: umbrales fijos en código (inflexibles); detección por percentil del historial (complejidad sin datos suficientes).
- **Consecuencias**: trivial de recalibrar; sin jobs.

### D-14 — Sesiones editables y eliminables
- **Fecha**: 2026-12-08 · **Estado**: Confirmado
- **Contexto**: errores de registro inevitables (comentario olvidado, sesión duplicada manual).
- **Decisión**: comentario editable; sesión eliminable con confirmación; derivados se recalculan solos.
- **Alternativas**: sesiones inmutables (castiga el error humano); soft-delete de sesiones (más estado para un beneficio marginal).
- **Consecuencias**: depende estructuralmente de D-06 (todo derivado).

### D-15 — "Recuperación nivel MVP" acotada
- **Fecha**: 2026-12-08 · **Estado**: Confirmado
- **Contexto**: riesgo de desborde del alcance del temporizador.
- **Decisión**: recuperar = no perder tiempo + no duplicar + una sola sesión abierta. Sin sync en vivo multi-pestaña/dispositivo, sin offline completo, sin notificaciones de sistema.
- **Alternativas**: incluir heartbeat y sync real en el MVP (sobreingeniería); recuperación solo-local (contradice RN-12).
- **Consecuencias**: la multi-pestaña se aborda solo por invariante RN-11; heartbeat queda post-MVP (P-07).

### D-16 — Hash de contraseñas con argon2id
- **Fecha**: 2026-12-08 · **Estado**: Confirmado (decisión de cierre de revisión)
- **Contexto**: RNF-01 quedó abierto entre dos algoritmos.
- **Decisión**: argon2id con coste de memoria configurable.
- **Alternativas**: bcrypt (más difundido en ejemplos NextAuth, sin coste de memoria, más vulnerable a ataques con GPU).
- **Consecuencias**: primera dependencia específica de Fase 2; parametrización de coste documentada en `.env.example`.

### D-17 — Una sesión `interrupted` descartada se elimina sin dejar registro
- **Fecha**: 2026-12-08 · **Estado**: Confirmado (cierra M-02 de domain-model.md)
- **Contexto**: al reconciliar, el usuario puede confirmar que no trabajó tiempo real; el diagrama de arquitectura prometía un estado `discarded` inexistente en el modelo.
- **Decisión**: no existe estado `discarded`; descartar una sesión = eliminar el registro (`Session` y sus intervalos) de la base de datos.
- **Alternativas**: conservarla como borrador visible (más estado, consultas con filtros, contradice el espíritu de D-07).
- **Consecuencias**: el enum de estado queda en `running | interrupted | completed`; coherente con D-07.

### D-18 — Validación del dashboard en dos tiempos (Fase 4 sin sesiones)
- **Fecha**: 2026-12-08 · **Estado**: Confirmado
- **Contexto**: el criterio de salida original de Fase 4 exigía "datos mixtos con sesiones", pero la tabla `session` no existe hasta Fase 5.
- **Decisión**: en Fase 4 el dashboard se valida con actividades sin sesiones y los cuatro estados; el e2e de orden con sesiones históricas se ejecuta al cierre de Fase 5.
- **Alternativas**: seed manual de sesiones ficticias en Fase 4 (datos falsos, trabajo descartable).
- **Consecuencias**: ajusta criterios de implementation-plan.md, testing-strategy.md y TASKS.md.

### D-19 — El brief original se archiva en el repositorio
- **Fecha**: 2026-12-08 · **Estado**: Confirmado
- **Contexto**: ~29 requisitos citaban secciones de un "brief §x" que no vivía en el repo, rompiendo la trazabilidad.
- **Decisión**: el texto original se conserva en `docs/product/source-brief.md` con su numeración; las referencias del análisis en vivo (C/A/P sin dígito) se reescriben a IDs canónicos.
- **Alternativas**: reescribir todas las citas hacia secciones de product-overview (se pierde el documento de origen); mantener un analysis-log aparte (cuarto espacio de IDs por mantener).
- **Consecuencias**: trazabilidad de requisito → decisión → tarea verificable por un tercero; valor de portfolio del enfoque spec-driven.

### D-20 — Adoptar los defaults del template Next 16.5.1 (Cache Components + Partial Prefetching)
- **Fecha**: 2026-12-08 · **Estado**: Confirmado (con opción de revisión en Fase 2)
- **Contexto**: el scaffold oficial de Next 16.5.1 viene con `cacheComponents: true` y `partialPrefetching: true` habilitados por defecto.
- **Decisión**: mantener los defaults; la UI de auth/dashboard se construirá respetando el modelo (contenido dinámico dentro de `<Suspense>`/`connection()`), apoyándonos en la skill `next-cache-components-adoption`.
- **Alternativas**: desactivar `cacheComponents` (comportamiento clásico; menos fricción inicial pero contradice la convención vigente del framework y su valor de portfolio).
- **Consecuencias**: riesgo conocido de fricción con Auth.js en rutas dinámicas; si Fase 2 lo comprueba costoso, se reabre esta decisión (marcar D-20 como Superado por su reemplazo).

### D-21 — Skills de agente versionadas en el repositorio
- **Fecha**: 2026-12-08 · **Estado**: Confirmado
- **Contexto**: `npx autoskills` instaló 10 skills detectadas para el stack; el usuario aprobó solo 6 (descartadas: seo, typescript-advanced-types, nodejs-backend-patterns, nodejs-best-practices).
- **Decisión**: conservar `.agents/skills/` (6) + `skills-lock.json` commiteados, con el lockfile depurado para reflejar exactamente lo instalado.
- **Alternativas**: no versionar skills (setup no reproducible); instalar las 10 (ruido y skills no aplicables al dominio).
- **Consecuencias**: guías de cache-components, React, Tailwind, a11y y diseño disponibles para todo agente que trabaje el repo; ~704 KB.

### D-22 — Sesión de autenticación: JWE (estrategia jwt) + `sessionVersion` en el usuario
- **Fecha**: 2026-12-09 · **Estado**: Confirmado (aprueba el usuario al detectar el conflicto con la doc oficial)
- **Contexto**: la referencia de Auth.js establece que el provider Credentials **solo funciona con sesiones JWT**; la parte "sesiones en BD" de D-04 era inviable tal como se aprobó.
- **Decisión**: `session.strategy = "jwt"` (cookie JWE cifrada por Auth.js); sin adapter de sesiones. La tabla `users` es propia (T2.1) con columna `sessionVersion` (int, default 0); el callback de sesión compara la versión del token con la de BD → cambio de contraseña o cierre forzado incrementa la versión y **revoca todas las sesiones** en el siguiente request. `@auth/drizzle-adapter` se desinstala (quedaría especulativo).
- **Alternativas**: cookies de sesión propias en BD (revocación total pero más código y consultas; descartada en la misma pregunta); Neon Auth/Better Auth (cambiar la decisión base de stack; descartada).
- **Consecuencias**: RF-03 se cumple con logout de cookie + revocación diferida por versión; sin tablas `session`/`account`/`verification_token` de Auth.js en el esquema (menos tablas, modelo de dominio más limpio); OAuth futuro reintroduciría adapter si hace falta (reversible). **Actualización 2026-12-09**: Google OAuth aprobado (D-24) → el adapter vuelve en T2.7 por necesidad real, no especulativa.

### D-24 — Google como segundo proveedor de autenticación
- **Fecha**: 2026-12-09 · **Estado**: Confirmado (pedido del usuario + elección de política de link)
- **Contexto**: además de email/contraseña, el usuario quiere iniciar sesión con su cuenta de Google (menos fricción diaria; el reset de contraseña de Google no depende de P-01).
- **Decisión**: provider Google de Auth.js con `@auth/drizzle-adapter` (reintroducido) sobre las tablas propias `users`/`accounts`/`verification_tokens`; estrategia de sesión `jwt` + `sessionVersion` sin cambios (D-22). Link automático de cuentas: `allowDangerousEmailAccountLinking: true` condicionado a que Google entregue `email_verified: true` (supuesto documentado de esa flag). `users.password_hash` pasa a **nullable** (cuenta Google pura). El reset por email (RF-04) aplica solo a cuentas con `password_hash`.
- **Alternativas**: mantener sin adapter y hacer upsert manual en el callback `signIn` (reinventar lo que el adapter resuelve, con riesgo de bugs de linking); prohibir el link (dos cuentas para la misma persona, peor UX); Neon Auth/Better Auth (descartado en D-22 por reabrir stack y P-01).
- **Consecuencias**: OAuth client en Google Cloud Console (credenciales `AUTH_GOOGLE_ID`/`AUTH_GOOGLE_SECRET` en `.env.local` y Vercel — lo crea el usuario); T2.1 ajusta el esquema; nueva T2.7 implementa el flujo con tests de link/duplicados; la superficie de seguridad crece (state/nonce los maneja Auth.js). **Implementado 2026-12-10** (T2.7): guard extra `isGoogleEmailVerified` en el callback `signIn`; botón como form-server-action; e2e del wiring en verde; validación manual del consentimiento real pendiente del smoke en producción.

### D-25 — Flujo branch-first de Neon: una rama `production` hasta datos reales
- **Fecha**: 2026-12-09 · **Estado**: Propuesto
- **Contexto**: el proyecto Neon tiene una sola rama (`production`) y la base está vacía; las ramas Neon dan aislamiento de datos por fase pero añaden gestión de endpoints.
- **Decisión**: mantener `production` como BD de desarrollo hasta que existan datos personales reales (≈ Fin de Fase 4); desde Fase 5, crear ramas Neon por fase con `neon checkout <rama> --create`.
- **Alternativas**: ramas desde el día 1 (coste sin beneficio con BD vacía); never branch (riesgo sobre datos reales en la fase del temporizador).
- **Consecuencias**: `.neon` queda apuntando a `production`; cuando se active, la convención de nombres será `dev-faseN-<feature>` y `neon env pull --no-env-pull` queda prohibido para no pisar `.env.local` (usar `neon env pull --file .env.neon-branch`).

### D-26 — Licencia MIT
- **Fecha**: 2026-12-09 · **Estado**: Confirmado (cierra P-05)
- **Contexto**: el repo es público desde el inicio y el proyecto tiene vocación de portfolio.
- **Decisión**: MIT (archivo `LICENSE`, copyright 2026 Emanuel Grigolatto).
- **Alternativas**: AGPL (protege mejoras del servicio, fricciona adopción y no hay modelo de negocio definido); Apache-2.0 (patentes explícitas, texto más largo — innecesario para el alcance); sin licencia (equivale a todos los derechos reservados, incompatible con portfolio).
- **Consecuencias**: máxima interoperabilidad y señal estándar de open source en portfolio; si a futuro se ofrece como SaaS pago, re-licenciar desde MIT es viable (autor único).

### D-27 — Despliegue Vercel: proyecto recreado, integración git y rama de producción
- **Fecha**: 2026-12-09 · **Estado**: Confirmado (con el OK del usuario al borrado/recreación)
- **Contexto**: el proyecto Vercel original se importó cuando `main` solo tenía docs; quedó en estado inconsistente (deployments `Ready` con build válido que el edge devolvía 404 en todas las URLs, incluidos redeploys). Sumado: Vercel Authentication activa para producción.
- **Decisión**: borrar y recrear el proyecto (mismo nombre), migrar `DATABASE_URL`/`AUTH_SECRET` por API sin exponer valores, desplegar vía CLI `--prod`, conectar la GitHub App desde el dashboard y fijar **`productionBranch = main`**. La **protección de deploys la gestiona el usuario**: eligió dejar **Vercel Deployment Protection activada** (`all_except_custom_domains`); al momento de este cierre la URL de producción responde **200 anónimo** (verificado). Dominio: `activity-tracker-delta-sand.vercel.app`.
- **Alternativas**: ticket a soporte (lento), dejar el proyecto roto y usar otro nombre (ensucia cuenta/portfolio), protección ON en producción (incompatible con demo pública).
- **Consecuencias**: push a `main` → deploy de producción; push a `develop`/PR → preview. La política de protección es decisión del usuario (no tocar `ssoProtection` desde el agente sin pedido explícito); si el demo público empieza a pedir login Vercel, el ajuste está en Settings → Deployment Protection → Production. Cerrar Fase 2 debería incluir un smoke post-deploy automatizado (candidato a T7).

### D-28 — Páginas protegidas: lectura de sesión siempre tras `<Suspense>` (cacheComponents)
- **Fecha**: 2026-12-09 · **Estado**: Confirmado (hallazgo verificado en runtime)
- **Contexto**: `/account` leía la sesión a nivel de página con `export const instant=false`. Con `cacheComponents`, `auth()` (cookies + `crypto.getRandomValues`) es una lectura request-time que NO puede prerenderizarse: Next emitía "unstable value while prerendering" y servía el shell estático, de modo que ni el `redirect()` ni los datos corrían → la página 200 **sin proteger** (falso negativo en el smoke).
- **Decisión**: patrón canónico para toda página privada — page.tsx = shell estático + `<Suspense>`; un Server Component hijo (`account-content`) hace `getCurrentUser()` y, sin sesión válida, renderiza `SessionExpiredRedirect` (cliente) que ejecuta `signOut`. `/account` quedó como Partial Prerender (◐) con e2e verde (6/6).
- **Alternativas**: `instant=false` a nivel página (no basta: no envuelve el await), middleware-only (T2.3 complementa, no reemplaza la autorización fina RNF-02), `redirect()` del servidor dentro del límite (falla en carga dura: llega como instrucción de vuelo y no mueve la barra; y navegar a `/login` con token revocado pero bien formado rebotaba en el proxy → **loop**).
- **Consecuencias**: plantilla obligatoria para dashboard (F4), detalle (F6) y temporizador (F5); documentado en AGENTS.md. Regla: `redirect()` del server solo en contextos bloqueantes (proxy, server actions); dentro de streams PPR se usa client-side `signOut`/`router`.

### D-29 — Rate limiting por BD con ventana fija (sin servicios externos)
- **Fecha**: 2026-12-09 · **Estado**: Confirmado
- **Contexto**: RNF-03 exige limitar fuerza bruta en login/registro/reset. En serverless (Vercel) los contadores en memoria no funcionan entre instancias; Upstash/Redis sería un servicio extra fuera del MVP.
- **Decisión**: tabla `rate_limits` (clave `action:identifier`, contador, inicio de ventana) con upsert atómico único por request; ventana fija. Defaults: login/registro 5/15min, reset 3/30min (calibrables, P-04). Identificador: IP (`x-forwarded-for` primer hop) para login/registro; email para reset. Purga oportunista (~5% de requests) de ventanas vencidas.
- **Alternativas**: Vercel WAF (config de dashboard, opaca, no portable fuera de Vercel — se puede sumar después como capa extra); Upstash QStash/Redis (dependencia externa que el brief pide evitar); memoria (roto en serverless).
- **Consecuencias**: 1 escritura/atribución por intento en acciones sensibles — costo irrelevante a escala MVP; la lógica vive en `src/server/rate-limit.ts` testeada contra Neon real. Si el tráfico crece, migrar a WAF/Redis sin tocar callers (misma firma).

### D-31 — Link de reset derivado del origin de la request (allowlist)
- **Fecha**: 2026-12-12 · **Estado**: Confirmado (bug reportado por el usuario en el smoke de producción)
- **Contexto**: el reset enviado desde producción generaba emails con `http://localhost:3000/...`: el link se construía con `AUTH_URL` (variable que decidimos no poner en Vercel, D-22/D-27) y caía al fallback de desarrollo. Los links de email no pueden deducirse de "la request del navegador" como las cookies: hay que inyectarlos explícitamente.
- **Decisión**: `requestPasswordReset` recibe el `origin` de la request (server action) y lo usa como base SOLO si pasa una allowlist (`localhost|127.0.0.1|*.vercel.app`); si no, fallback `AUTH_URL` → localhost. Un Origin forjado por un atacante no puede poner un dominio de phishing en el email de un usuario.
- **Alternativas**: fijar `SITE_URL`/`AUTH_URL` solo en Vercel (simple pero manual por ambiente y no cubre previews dinámicos); confiar el Origin sin validar (vulnerable); hardcodear el dominio de producción (se rompe con previews).
- **Consecuencias**: con dominio propio en el futuro hay que ampliar la allowlist (o setear `AUTH_URL`, que sigue respetándose como fallback). Test de regresión: el html del email contiene la base del origin.

### D-30 — Cookie `__Secure-` en producción: lectura explícita en el proxy
- **Fecha**: 2026-12-12 · **Estado**: Confirmado (bug reproducido y verificado end-to-end)
- **Contexto**: login Google OK en local pero en Vercel rebotaba a `/login` sin logs ni errores. Sondas externas (cookie JWE fabricada con el mismo `AUTH_SECRET`): `/api/auth/session` respondía sesión completa ✓ pero `/account` devolvía 307 ✗ → el proxy no encontraba la cookie: Auth.js la escribe como `__Secure-authjs.session-token` bajo HTTPS y `getToken` del proxy buscaba el nombre http (`authjs.session-token`).
- **Decisión**: el proxy lee `req.cookies`, detecta qué nombre de cookie de sesión existe (`pickSessionCookieName`, puro y testeado) y decodifica con `decode({ token, secret, salt: nombre })`.
- **Alternativas**: `getToken({ cookieName })` (varía entre versiones beta del API); forzar nombres sin prefijo (perdería seguridad); middleware sin detección (el bug actual).
- **Consecuencias**: el patrón vale para cualquier lector externo de la cookie (jobs, debugging). Lección operativa: los logs de Vercel solo registran advertencias/errores de función → un 307 silencioso del proxy es indetectable por logs; la sonda con cookie fabricada fue lo que lo demostró en minutos.

## Cuestiones pendientes

| ID | Tema | Qué falta para resolverlo |
| --- | --- | --- |
| P-01 | Proveedor de email definitivo (Resend vs SMTP) | **Cerrada 2026-12-09**: Resend elegido por el usuario; adaptador fetch sin SDK en `src/server/email.ts`, modo consola sin API key. Falta que el usuario cree la cuenta/key (instrucciones en docs/development/service-setup.md). |
| P-02 | Plan/dominio de Vercel y estrategia de envs de producción | **Cerrada 2026-12-09**: hobby plan, dominio `activity-tracker-delta-sand.vercel.app`, envs migradas por API (ver D-27). |
| P-03 | Diseño visual del dashboard y onboarding de primera visita | Maquetación en Fases 4/6; puede ser manual. |
| P-04 | Calibración de umbrales D-13 y tolerancia D-05 con uso real | Tras 2 semanas de uso personal. |
| P-05 | Licencia del repositorio (portfolio público) | **Cerrada 2026-12-09**: MIT (archivo `LICENSE` en la raíz; ver D-26). |
| P-06 | Validación de los criterios de éxito 1–2 de product-overview.md (uso personal y tiempo de lectura del dashboard) | Uso real post-MVP. |
| P-07 | ¿Añadir heartbeat para sincronización real entre pestañas/dispositivos? | Solo si post-MVP el uso multi-dispositivo lo exige (D-15). |
| P-08 | Ubicación de preferencias de Pomodoro por usuario (M-01) | Diseño de detalle en Fase 5. |
| P-09 | Job e2e de Playwright en CI | Agregar secrets `DATABASE_URL`/`AUTH_SECRET` al repo y habilitar el job en ci.yml; hoy el e2e corre local. |

## Desviaciones respecto al plan

| Fecha | Desviación | Motivo | Docs actualizados |
| --- | --- | --- | --- |
| — | (ninguna hasta la fecha) | | |
