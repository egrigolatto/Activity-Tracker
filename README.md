# Activity Tracker

Aplicación web para gestionar y hacer seguimiento de actividades personales (proyectos, cursos, aprendizaje), con el foco puesto en la **continuidad**: saber cuánto hace que no trabajas en cada cosa, retomar desde tu último punto y registrar sesiones de concentración con temporizador.

🌐 **Demo**: https://activity-tracker-delta-sand.vercel.app (Fase 1 — bootstrap, sin funcionalidad aún)

## Objetivo

Centralizar actividades que suelen quedar abandonadas entre alternancias de foco, visualizar la inactividad de forma dinámica y ayudar a retomar el contexto mediante notas por sesión. Uso personal inicial, con arquitectura preparada para múltiples usuarios y despliegue público. Detalle: [docs/product/product-overview.md](docs/product/product-overview.md).

## Características

- Registro de actividades con categorías predefinidas y estados (`active`, `paused`, `completed`, `archived`).
- Dashboard con orden automático por días sin actividad e indicadores visuales de inactividad.
- Temporizador Pomodoro y temporizador personalizado, con registro de tiempo efectivo de concentración.
- Sesiones persistentes con recuperación ante cierre de navegador (servidor autoritativo + reconciliación).
- Historial cronológico de sesiones con comentarios para retomar el contexto.
- Total de tiempo invertido por actividad, siempre calculado (nunca almacenado).

## Tecnologías

| Categoría | Tecnología | Motivo |
| --- | --- | --- |
| Framework full-stack | Next.js (App Router) + React | Backend y frontend en una sola aplicación, sin servicio independiente |
| Lenguaje | TypeScript (estricto) | Tipado extremo a extremo y refactor seguro |
| Gestor de paquetes | pnpm | Rápido, eficiente en disco, estándar moderno |
| Autenticación | Auth.js (NextAuth v5) — Credentials + Google OAuth, sesión JWE con revocación por `sessionVersion` | Patrón oficial para Credentials; sin proveedor externo de auth (D-04/D-22/D-24) |
| Base de datos | PostgreSQL (Neon) | Relacional, integridad referencial, free tier suficiente |
| ORM / Migraciones | Drizzle ORM | Ligero, SQL-first, gran integración con TypeScript |
| Validación | Zod | Un esquema de validación compartido cliente/servidor |
| Estilos | Tailwind CSS | UI rápida y consistente, responsive desde el diseño |
| Tests | Vitest + Playwright | Unitarios de dominio y flujos e2e críticos |
| Email transaccional | Resend (API REST por fetch, sin SDK) | Recuperación de contraseña; modo consola sin API key (D-09/P-01 cerrada) |
| Despliegue | Vercel | Origen de Next.js, integración nativa con Neon |

El detalle técnico está en [docs/architecture/architecture-overview.md](docs/architecture/architecture-overview.md).

## Requisitos previos

- Node.js 20+ y pnpm 9+.
- Cuenta en Neon (o un PostgreSQL propio accesible).
- Cuenta en un proveedor de email transaccional (Resend o SMTP) para la recuperación de contraseña — elección pendiente ([docs/decisions.md](docs/decisions.md), P-01).

## Instalación

El proyecto todavía no está inicializado. Los comandos siguientes son **indicativos** y se verificarán/ajustarán en la Fase 1 ([TASKS.md](TASKS.md)); los scripts `db:*` se declaran entonces en `package.json`:

```bash
pnpm create next-app .                          # Next.js + TypeScript + Tailwind
pnpm add drizzle-orm zod next-auth @auth/drizzle-adapter
pnpm add -D drizzle-kit
pnpm add @neondatabase/serverless               # driver Postgres (Neon)
pnpm db:generate && pnpm db:migrate             # migraciones Drizzle
pnpm dev
```

Nota: Auth.js se instalará desde el paquete `next-auth` (v5); confirmar canal/versión en Fase 1.

## Variables de entorno (previstas — checklist en `.env.example`, Fase 1)

| Variable | Uso |
| --- | --- |
| `DATABASE_URL` | Conexión a Neon/PostgreSQL |
| `AUTH_SECRET` | Firma de cookies de Auth.js |
| `AUTH_URL` | Opcional: Auth.js v5 deduce el host de la request (en Vercel es automático). Usar solo con proxy propio o base path custom |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | OAuth de Google (T2.7, D-24) — los crea el usuario en Google Cloud Console |
| `EMAIL_API_KEY` / credenciales SMTP | Envío de recuperación de contraseña (P-01) |

## Documentación

- [Visión de producto](docs/product/product-overview.md) — problema, objetivos y público.
- [Source brief](docs/product/source-brief.md) — documento de origen del producto (archivo).
- [Requisitos funcionales](docs/product/functional-requirements.md) — historias y RF-xx.
- [Requisitos no funcionales](docs/product/non-functional-requirements.md) — RNF-xx.
- [Reglas de negocio](docs/product/business-rules.md) — RN-01 a RN-15 y derivadas.
- [Alcance del MVP](docs/product/mvp-scope.md) — incluido, excluido y post-MVP.
- [Arquitectura](docs/architecture/architecture-overview.md) — stack, componentes e integraciones.
- [Modelo de dominio](docs/architecture/domain-model.md) — entidades, invariantes y estados.
- [Plan de implementación](docs/development/implementation-plan.md) — estrategia por fases.
- [Estrategia de pruebas](docs/development/testing-strategy.md) — niveles, riesgos y herramientas.
- [Configuración de servicios](docs/development/service-setup.md) — Resend y Google OAuth paso a paso.
- [Mapa de integraciones](docs/development/integrations-tooling.md) — cómo operar GitHub/Vercel/Neon por CLI y API.
- [Registro de decisiones](docs/decisions.md) — ADRs y pendientes.
- [Plan de tareas](TASKS.md) — checklist ejecutable y estado.

## Roadmap

Fases 0 (documentación) y 1 (bootstrap: Next 16 + Drizzle/Neon + Auth.js + CI + deploy) completadas. Las fases 2–7 —autenticación, actividades, dashboard, temporizador/sesiones, detalle/historial y endurecimiento con deploy— se detallan en [docs/development/implementation-plan.md](docs/development/implementation-plan.md).

## Licencia

MIT — ver [LICENSE](LICENSE) (D-26).
