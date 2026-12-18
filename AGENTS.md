<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Activity Tracker — contexto para agentes

**Qué es**: app web full-stack de seguimiento de actividades personales con temporizador de sesiones. MVP implementado y desplegado (Fases 0–7 + T7.4/T7.5 con MCP remoto); ver `TASKS.md` para el estado real. PWA offline-first pospuesta (D-34/P-10); tag de versionado planificado (P-11).

**Stack vigente**: Next.js 16 (App Router, `cacheComponents: true` — todo contenido dinámico va en `<Suspense>`/`connection()`), React 19, TypeScript estricto, Tailwind CSS 4, pnpm. Drizzle/Neon, Auth.js (Credentials + Google) y `@modelcontextprotocol/sdk` integrados.

**Comandos**: `pnpm dev` | `pnpm build` | `pnpm lint` | `pnpm typecheck` | `pnpm test` | `pnpm test:coverage` | `pnpm format` | `pnpm format:check` | `pnpm test:e2e` | `pnpm test:e2e:ui` | `pnpm db:generate` | `pnpm db:migrate` | `pnpm db:seed` | `pnpm db:studio`. Variables en `.env.example` (copiar a `.env.local`). Harness e2e Playwright disponible (`pnpm test:e2e`). La documentación interna (`docs/`, `TASKS.md`) está ignorada por Git por decisión del usuario: no forzar su versionado sin pedirlo.

**Reglas inquebrantables** (detalle en `docs/product/business-rules.md` y `docs/decisions.md`):
1. No almacenar valores derivados (días sin actividad, tiempo total, última actividad): siempre en consulta (RNF-12).
2. Toda query/server action filtra por `userId` del dueño (RN-15); recursos ajenos devuelven 404, nunca 403.
3. El servidor es autoritativo para timestamps de sesiones; reconciliación con tolerancia default 5 min (D-05).
4. No crear dos sesiones `running`/`interrupted` por usuario (RN-11, índice único parcial).
5. No commitear `.env*` (excepto `.env.example`) ni inventar dependencias fuera del stack aprobado.
6. Documentación en español; nombres técnicos en inglés. Cualquier desviación del diseño → registrar en `docs/decisions.md` y ajustar `TASKS.md`.

**Flujo de trabajo**: ramas `main` (estable) + `develop` (integración); trabajar sobre `develop`; un commit por tarea de `TASKS.md` con mensaje conventional en inglés, **previa aprobación del usuario**. No implementar tareas no aprobadas.

**Lectura previa antes de escribir código de una zona**: `docs/architecture/domain-model.md` (entidades y estados de sesión), `docs/product/functional-requirements.md` (RF-xx de la tarea) y `docs/development/testing-strategy.md` (quién prueba qué). Skills de referencia en `.agents/skills/`.

**Plantilla de página privada (cacheComponents — D-28)**: `page.tsx` = shell estático + `<Suspense>` que envuelve un Server Component hijo. Si no hay sesión válida, NO usar `redirect()` del server dentro del stream (no mueve la barra en carga dura y con token revocado rebota en el proxy): renderizar un cliente que ejecute `signOut` (`src/components/session-expired-redirect.tsx` como referencia). `redirect()` del server solo en contextos bloqueantes (proxy, server actions). Ver `src/app/(protected)/account/`.
