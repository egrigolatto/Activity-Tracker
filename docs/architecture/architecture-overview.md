# Arquitectura — Activity Tracker

> Última actualización: 2026-12-08
> Estado: Aprobado

## Visión general

Aplicación **full-stack monolítica en Next.js (App Router)**: una única base de código que sirve UI (React Server Components + client components donde el temporizador lo requiere) y backend (server actions y route handlers). Sin backend independiente tipo Express, sin microservicios. La complejidad real del sistema está concentrada en el ciclo de vida de las sesiones de temporizador, que se resuelve con un **servidor autoritativo basado en timestamps** y reconciliación (D-05). El modelo prioriza cálculo derivado sobre almacenamiento (RNF-12).

## Stack tecnológico

| Capa | Tecnología | Justificación | Estado |
| --- | --- | --- | --- |
| Framework | Next.js 15 (App Router) + React | Un solo deploy, server actions sin API HTTP propia, estándar de portfolio | Confirmado |
| Lenguaje | TypeScript estricto | Seguridad de tipos en dominio compartido cliente/servidor | Confirmado |
| Paquetes | pnpm | Rápido y eficiente | Confirmado |
| Base de datos | PostgreSQL (Neon) | Relacional natural para User/Activity/Session/Interval; free tier | Confirmado (Neon como proveedor propuesto y aprobado; migrable) |
| ORM | Drizzle ORM + drizzle-kit | SQL-first, tipos end-to-end, migraciones versionadas | Confirmado |
| Autenticación | Auth.js (NextAuth v5), provider Credentials, estrategia `jwt` + `sessionVersion` (D-22) | Patrón oficial para Credentials; revocación vía versión de sesión; sin adapter | Confirmado (D-04/D-22) |
| Validación | Zod | Esquemas compartidos cliente/servidor | Confirmado |
| Estilos | Tailwind CSS + componentes ligeros | Velocidad, responsive | Confirmado |
| Tests | Vitest (unit/integración) + Playwright (e2e) | Ver testing-strategy.md | Confirmado |
| Tests UI | Testing Library (componente temporizador) + axe-core (a11y básico) | Apoyan RNF-07/14; no estaban en el stack original | Propuesto |
| Email | Proveedor transaccional (Resend o SMTP) | Recuperación de contraseña (D-09) | **Pendiente P-01** |
| Despliegue | Vercel | Origen de Next.js, env vars, preview deploys | Confirmado |

## Arquitectura por componentes

```mermaid
flowchart TD
  subgraph Cliente [Navegador]
    UI[React UI: páginas y formularios]
    TC[Componente Temporizador<br/>timestamps + localStorage como caché]
  end
  subgraph NextApp [Next.js App]
    MW[Proxy src/proxy.ts: checks optimistas de ruta — Next 16 renombró middleware]
    SA[Server Actions / Route Handlers]
    AUTH[Auth.js: sesión + hash de credenciales]
    subgraph Domain [Capa de dominio pura - lib]
      SRV[SessionService:<br/>crear/pausar/reanudar/terminar/reconciliar]
      ACT[ActivityService:<br/>CRUD + transiciones de estado]
      QRY[Cálculos derivados:<br/>días inactividad, tiempo total, orden dashboard]
      VAL[Esquemas Zod compartidos]
    end
    DB[(Drizzle → PostgreSQL)]
  end
  MAIL[Proveedor de email]
  UI --> SA
  TC --> SA
  SA --> ACT
  SA --> SRV
  SA --> QRY
  ACT --> DB
  SRV --> DB
  QRY --> DB
  SA --> AUTH
  SA --> MAIL
```

Responsabilidades:

- **UI (páginas)**: presentar, delegar mutaciones a server actions. Server components por defecto; client components solo donde hay interacción (temporizador, formularios).
- **Componente Temporizador**: máquina de estados del *temporizador* (fase Pomodoro, próximo tick, display). Es transitorio; su verdad material son los eventos enviados al servidor. Persiste un snapshot local (localStorage) como respaldo para recargas instantáneas, pero al montar **siempre reconcilia contra el servidor**, que manda (RNF-15).
- **SessionService**: único punto que puede crear, cerrar, reconciliar o descartar sesiones/intervalos. Aplica RN-D1, RN-11 (una sesión abierta) y RN-D5. Valida monotonicidad de timestamps y tamaños máximos de intervalo.
- **ActivityService**: CRUD con verificación de propiedad y transiciones de estado válidas.
- **Cálculos derivados**: funciones/consultas puras para dashboard (orden e inactividad) y tiempos totales. Sin valores almacenados (RNF-12).
- **Middleware/Proxy**: `src/proxy.ts` (Next 16) hace solo redirects optimistas leyendo la cookie de sesión (nunca BD: corre en cada request/prefetch); la autorización fina (propiedad del recurso, D-22/D-28) se aplica en el DAL y en cada server action.

## Modelo de datos (conceptual)

Ver detalle en [domain-model.md](domain-model.md). Resumen:

```
User 1─n Activity 1─n Session 1─n FocusInterval
User 1─n Account (OAuth, Auth.js adapter — D-24)
Category (tabla seed) ← Activity
```

- `Session.status`: `running` / `interrupted` / `completed`. No existe estado `discarded`: descartar una sesión = eliminar el registro (D-17).
- `FocusInterval`: inicio y fin; **sin intervalos cerrados no hay tiempo contado** — eso implementa RN-07/RN-08.
- El orden del dashboard se resuelve con una única consulta agregada (`MAX(ended_at)` de intervalos de sesiones `completed`), suficiente para la escala esperada (RNF-13).

## Integraciones externas

| Servicio/API | Para qué | Estado |
| --- | --- | --- |
| Neon (PostgreSQL) | Base de datos | Confirmado (proveedor evaluable a Supabase/propio) |
| Vercel | Hosting | Confirmado |
| Resend / SMTP | Email de recuperación de contraseña | Pendiente (P-01) |

Sin otras integraciones en el MVP.

## Estructura de carpetas propuesta — **Propuesto** (se concreta en Fase 1)

```
activity-tracker/
├── docs/                    # esta documentación
├── drizzle/                 # migraciones SQL generadas
├── src/
│   ├── app/                 # rutas App Router, layouts, server actions
│   ├── components/          # UI reutilizable
│   ├── lib/                 # dominio puro: session, activity, derivados, zod schemas
│   ├── server/              # servicios con acceso a datos y autorización
│   ├── db/                  # schema Drizzle, cliente, seeds
│   └── types/               # tipos compartidos
├── tests/
│   ├── unit/                # Vitest
│   └── e2e/                 # Playwright
└── .env.example             # checklist de variables (RNF-06)
```

## Alternativas evaluadas

### Backend
- **Elegida**: Next.js monolito full-stack — menos despliegues, auth y validación integradas, alineado con source-brief §8.
- **Descartadas**: Express/Fastify aparte (complejidad operativa sin beneficio en esta escala); Remix/SvelteKit (ecosistema menos alineado con el stack pedido).

### Autenticación
- **Elegida**: Auth.js Credentials con sesión JWE + `sessionVersion` (D-22) — estándar del ecosistema, revocación en BD-verify sin tablas extra de sesión.
- **Descartadas**: sesiones en BD vía adapter (la doc de Auth.js lo prohíbe con Credentials); cookies de sesión 100% propias (más código y consultas por request); JWT firmado a mano (más superficie de error: refresh, rotación); Clerk/Auth0/Neon Auth (cuenta o coste externo, menos mérito de portfolio, reabriría D-09).

### Base de datos
- **Elegida**: Neon — Postgres puro para Drizzle, free tier, driver serverless.
- **Descartadas**: Supabase (ofrece auth/RLS que no usamos; el doble mantenimiento de políticas); SQLite/Postgres local (no sirve al objetivo de publicar).

### ORM
- **Elegida**: Drizzle — tipado excelente, control SQL, migraciones simples.
- **Descartadas**: Prisma (generador pesado, runtime mayor); Kysely (más verboso para CRUD típico).

### Fuente de verdad del temporizador
- **Elegida**: servidor autoritativo con reconciliación (D-05).
- **Descartadas**: cliente autoritativo con sync (contradice RN-12 y facilita duplicados/relojes manipulados); heartbeat (coste alto para el MVP; queda como evolución si aparece la necesidad multi-dispositivo).

## Riesgos técnicos

| Riesgo | Impacto | Probabilidad | Mitigación |
| --- | --- | --- | --- |
| Complejidad del reconciliador de sesiones (casos límite de cortes, brechas, suspensión) | Alto | Media | Concentrar toda la lógica en `lib/session` puro con tests exhaustivos de reloj; política explícita RN-D1; revisar en e2e con clock mocking. |
| Pérdida de evento entre cliente y servidor (petición fallida) | Medio | Media | Reintentos idempotentes (uuid, D-11) + snapshot local del temporizador + reconciliación al montar. |
| Deriva de reloj del cliente | Medio | Baja | Servidor usa su propio timestamp al recibir el evento; el del cliente se registra solo como referencia y se valida (acotado, sin futuro absurdo). |
| Dependencia de proveedor de email para reset | Bajo | Media | Interfaz de envío desacoplada; el resto del MVP no depende del email. |
| Rendimiento de cálculos derivados al crecer sesiones | Bajo | Baja | Índices en FK y fechas desde el esquema; desnormalizar solo si se mide (ADR futuro). |
| Duplicidad de sesión abierta por dos pestañas | Bajo | Alta | Invariante RN-11 en servidor (RF-24); la segunda pestaña muestra la sesión existente al reconciliar. |

## Calidad y pruebas

Estrategia completa en [../development/testing-strategy.md](../development/testing-strategy.md). Resumen: unitarias puras para el dominio de sesiones y derivados (la zona de mayor riesgo), integración con BD efímera para servicios y autorización, e2e Playwright para los flujos críticos (auth, CRUD, temporizador con corte de navegador), y suite de aislamiento multiusuario como prueba de regresión de seguridad.
