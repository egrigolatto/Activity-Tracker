# Activity Tracker

Aplicación web para gestionar y hacer seguimiento de actividades personales (proyectos, cursos, aprendizaje), con el foco puesto en la **continuidad**: saber cuánto hace que no trabajas en cada cosa, retomar desde tu último punto y registrar sesiones de concentración con temporizador.

🌐 **Demo**: https://activity-tracker-delta-sand.vercel.app (Fases 1–3 — auth + actividades)

## Características

- Cuentas propias con registro por **email/contraseña (argon2id)** o **Google OAuth**; datos totalmente aislados por usuario.
- Sesiones JWE con revocación server-side (`sessionVersion`) y recuperación de contraseña por email (Resend).
- Gestión de actividades con categorías predefinidas y estados (`active` / `paused` / `completed` / `archived`).
- Dashboard con orden automático por días sin actividad e indicadores de inactividad (umbrales configurables).
- Temporizador **Pomodoro** y **personalizado**, con sesiones tolerantes a cortes del navegador: servidor autoritativo por timestamps + reconciliación (los descansos y pausas nunca cuentan).
- Historial de sesiones con comentarios para retomar el contexto, y tiempo total por actividad siempre calculado (sin datos derivados almacenados).

## Stack

| Capa | Tecnología |
| --- | --- |
| Framework | Next.js 16 (App Router, Cache Components/PPR) + React 19 |
| Lenguaje | TypeScript estricto · pnpm |
| Base de datos | PostgreSQL en Neon (driver serverless, URL pooled) · Drizzle ORM |
| Auth | Auth.js v5 (Credentials + Google, estrategia JWT) |
| Validación / estilos / UI | Zod · Tailwind CSS 4 |
| Tests | Vitest (unit/integración) · Playwright (e2e) |
| Despliegue | Vercel (producción = `main`) |

## Requisitos previos

- Node.js 24+, pnpm 11+.
- Cuenta en [Neon](https://console.neon.tech) (plan Free) → `DATABASE_URL` pooled.
- Cuenta en [Resend](https://console.resend.com) → `RESEND_API_KEY` (sin ella, los emails se imprimen en consola).
- OAuth client "Web" en Google Cloud Console → `AUTH_GOOGLE_ID`/`AUTH_GOOGLE_SECRET` (redirect URI: `{origen}/api/auth/callback/google`).

Todas las claves y su formato están documentados en [`.env.example`](.env.example).

## Comenzar

```bash
pnpm install
cp .env.example .env.local   # completar valores reales
pnpm db:migrate              # aplicar migraciones Drizzle a Neon
pnpm dev                     # http://localhost:3000
```

## Comandos

| Comando | Qué hace |
| --- | --- |
| `pnpm dev` / `pnpm build` / `pnpm start` | Desarrollo, build, servidor de producción |
| `pnpm lint` / `pnpm typecheck` / `pnpm format` | Quality gates (también en CI: GitHub Actions) |
| `pnpm test` / `pnpm test:e2e` | Vitest (49 tests) / Playwright (11 e2e, levanta build propio) |
| `pnpm db:generate` / `db:migrate` / `db:studio` | Migraciones Drizzle |

## Modelo de datos (resumen)

```
User 1─n Activity 1─n Session 1─n FocusInterval
User 1─n Account (enlaces OAuth)   Category seed (6 valores)
```

Reglas que definen el diseño: el tiempo efectivo es la suma de intervalos de concentración (descansos y pausas son huecos); "días sin actividad", "última actividad" y "tiempo total" se calculan en consulta, nunca se almacenan; los recursos ajenos devuelven 404 (aislamiento); una sola sesión de temporizador abierta por usuario, con reconciliación ante cortes (tolerancia default 5 min).

## Roadmap

- ✅ **Fase 0** Documentación y decisiones de producto
- ✅ **Fase 1** Bootstrap (Next 16 + Neon + Auth.js + CI + Vercel)
- ✅ **Fase 2** Autenticación (registro, login, Google, reset, revocación, rate limits, e2e)
- ✅ **Fase 3** Gestión de actividades (CRUD, categorías, estados, borrado en cascada)
- 🔜 **Fase 4** Dashboard · **Fase 5** Temporizador y sesiones · **Fase 6** Detalle e historial · **Fase 7** Endurecimiento y lanzamiento

## Licencia

MIT — ver [LICENSE](LICENSE).
