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

### D-04 — Autenticación con Auth.js Credentials y sesiones en BD
- **Fecha**: 2026-12-08 · **Estado**: Confirmado
- **Contexto**: multiusuario desde el diseño; requisito de aislamiento (RN-15).
- **Decisión**: NextAuth v5 con adapter Drizzle, estrategias de sesión en base de datos.
- **Alternativas**: JWT propio (más superficie de error); proveedores gestionados (coste externo, menos mérito de portfolio).
- **Consecuencias**: tablas de sesión en esquema inicial; logout revocable realmente.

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

## Cuestiones pendientes

| ID | Tema | Qué falta para resolverlo |
| --- | --- | --- |
| P-01 | Proveedor de email definitivo (Resend vs SMTP) | Prueba con cuenta real en Fase 2 (D-09). |
| P-02 | Plan/dominio de Vercel y estrategia de envs de producción | Decisión en Fase 7. |
| P-03 | Diseño visual del dashboard y onboarding de primera visita | Maquetación en Fases 4/6; puede ser manual. |
| P-04 | Calibración de umbrales D-13 y tolerancia D-05 con uso real | Tras 2 semanas de uso personal. |
| P-05 | Licencia del repositorio (portfolio público) | Decisión del usuario antes del repo público. |
| P-06 | Validación de los criterios de éxito 1–2 de product-overview.md (uso personal y tiempo de lectura del dashboard) | Uso real post-MVP. |
| P-07 | ¿Añadir heartbeat para sincronización real entre pestañas/dispositivos? | Solo si post-MVP el uso multi-dispositivo lo exige (D-15). |
| P-08 | Ubicación de preferencias de Pomodoro por usuario (M-01) | Diseño de detalle en Fase 5. |

## Desviaciones respecto al plan

| Fecha | Desviación | Motivo | Docs actualizados |
| --- | --- | --- | --- |
| — | (ninguna hasta la fecha) | | |
