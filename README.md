# Activity Tracker

![Activity Tracker — Retomá donde lo dejaste](public/og-image.png)

[![CI](https://github.com/egrigolatto/Activity-Tracker/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/egrigolatto/Activity-Tracker/actions/workflows/ci.yml)
[![Next.js 16](https://img.shields.io/badge/Next.js-16.5-000?logo=nextdotjs)](https://nextjs.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Aplicación web full-stack para gestionar y hacer seguimiento de actividades personales (proyectos, cursos, aprendizaje), con el foco puesto en la **continuidad**: saber cuánto hace que no trabajas en cada cosa, retomar desde tu último punto y registrar sesiones de concentración con temporizador.

🌐 **Demo**: https://activity-tracker-delta-sand.vercel.app

## Características

- Cuentas propias con registro por **email/contraseña (argon2id)** o **Google OAuth**; datos totalmente aislados por usuario.
- Sesiones JWE con revocación server-side (`sessionVersion`): cambiar contraseña o cerrar sesión revoca también copias robadas del token; recuperación de contraseña por email (Resend).
- Gestión de actividades con categorías predefinidas y estados (`active` / `paused` / `completed` / `archived`).
- Dashboard con orden automático por días sin actividad e indicadores de inactividad (umbrales configurables).
- Temporizador **Pomodoro** y **personalizado**, con sesiones tolerantes a cortes del navegador: servidor autoritativo por timestamps, estado de fase/ciclo persistido (`timer_state`) reconstruible sin `localStorage` y reconciliación (los descansos y pausas nunca cuentan).
- Sonido opcional de fin de fase en el navegador (Web Audio API sintetizada, sin assets), con tonos distintos para concentración, descanso y objetivo personalizado, y preferencia persistida.
- Historial de sesiones con comentarios para retomar el contexto, y tiempo total por actividad siempre calculado (sin datos derivados almacenados).
- Rate limiting por BD en login/registro/reset, headers de seguridad y aislamiento estricto: los recursos ajenos nunca se exponen (404).
- **Acceso MCP remoto** en `/api/mcp` con tokens personales (PAT) revocables desde **Mi cuenta**: herramientas para listar actividades/sesiones, ver la sesión abierta y guardar/actualizar el comentario de una sesión completada.
- **Gestión de cuenta**: edición del nombre visible y eliminación definitiva de la cuenta con confirmación por email (y contraseña actual si la cuenta tiene credenciales locales), con borrado en cascada de todos los datos asociados.
- Interfaz responsive con header, footer y logo propios (tema claro/oscuro), retorno a la página padre en cada vista y accesibilidad básica (skip link, foco visible, formularios etiquetados).

## Stack

| Capa | Tecnología |
| --- | --- |
| Framework | Next.js 16.5 (App Router, Cache Components/PPR) + React 19 |
| Lenguaje | TypeScript estricto · pnpm |
| Base de datos | PostgreSQL en Neon (driver serverless, URL pooled) · Drizzle ORM |
| Auth | Auth.js v5 (Credentials + Google, estrategia JWT) |
| Validación / estilos / UI | Zod · Tailwind CSS 4 |
| Email | Resend vía `fetch` (adaptador propio; sin API key imprime el mail en consola) |
| MCP | `@modelcontextprotocol/sdk` (Streamable HTTP, stateless) |
| Tests | Vitest (unit/integración contra Neon) · Playwright (e2e escritorio + Pixel 7) |
| Despliegue | Vercel (producción = `main`) · CI con GitHub Actions |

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
pnpm db:seed                 # categorías predefinidas (idempotente)
pnpm dev                     # http://localhost:3000
```

## Uso rápido

1. Creá una cuenta en `/register` (email/contraseña o Google) o iniciá sesión en `/login`.
2. En **Mis actividades** creá una actividad con su categoría; podés pausarla, completarla, archivarla o reactivarla (si intentás trabajar en una no activa, el temporizador ofrece reactivarla en el acto).
3. El **Panel** muestra tus actividades activas ordenadas por antigüedad y los días sin actividad; las más abandonadas aparecen primero. Las actividades sin sesiones se muestran en gris como “Sin sesiones”.
4. Desde **▶ Trabajar ahora / Trabajar** abrís el temporizador: elegí Pomodoro (25/5/15/4 configurable) o una duración personalizada. Al terminar una fase suena un aviso (se puede apagar con el toggle). Si cerrás o recargás la pestaña, la corrida se reconcilia: ≤ 5 min continúa; más tiempo queda *interrumpida* para confirmar los minutos o descartarla.
5. Al finalizar podés dejar un comentario de dónde quedaste. El detalle de cada actividad muestra el historial; desde ahí podés editar comentarios o eliminar sesiones y los totales se recalculan.
6. En **Mi cuenta** podés editar tu nombre, gestionar tokens MCP, eliminar definitivamente la cuenta o cerrar sesión; la recuperación de contraseña está disponible desde el login.
7. Para usar el **MCP** desde OpenCode u otro cliente: entrá a **Mi cuenta → Acceso MCP**, creá un token (solo lectura o lectura y escritura) y copialo (se muestra una vez). El repo ya incluye `opencode.jsonc` con el servidor `activity-tracker` apuntando al endpoint local `http://localhost:3000/api/mcp` y leyendo `ACTIVITY_TRACKER_MCP_TOKEN`. Exportá la variable en la terminal desde la que iniciás OpenCode (no en `.env.local`, que es de Next):

```bash
export ACTIVITY_TRACKER_MCP_TOKEN="atmcp_..."
opencode service set env ACTIVITY_TRACKER_MCP_TOKEN "$ACTIVITY_TRACKER_MCP_TOKEN"
opencode service restart
opencode mcp list
```

El servicio en segundo plano de OpenCode no hereda exports hechos después de iniciado; por eso conviene persistir la variable con `opencode service set env` y reiniciarlo (o reabrir OpenCode desde una terminal con la variable exportada). Alternativa sin variable de entorno: cambiá en `opencode.jsonc` `{env:ACTIVITY_TRACKER_MCP_TOKEN}` por `{file:./.mcp-token}` y guardá el token crudo sin salto de línea con `printf '%s' 'atmcp_...' > .mcp-token` (archivo ignorado por Git).

Para probar contra producción, cambiá la `url` en `opencode.jsonc` a `https://activity-tracker-delta-sand.vercel.app/api/mcp`. La configuración equivalente es:

```jsonc
{
  "mcp": {
    "servers": {
      "activity-tracker": {
        "type": "remote",
        "url": "https://activity-tracker-delta-sand.vercel.app/api/mcp",
        "oauth": false,
        "headers": {
          "Authorization": "Bearer {env:ACTIVITY_TRACKER_MCP_TOKEN}"
        }
      }
    }
  }
}
```

Tools disponibles: `list_activities`, `list_sessions`, `get_open_session` y `update_session_comment`. El comentario solo se actualiza en sesiones `completed`; los tokens se pueden revocar en cualquier momento y un restablecimiento de contraseña revoca todos los tokens MCP del usuario.

## Decisiones de diseño destacadas

- **Temporizador server-authoritative (D-05)**: el cliente solo dispara eventos y dibuja el countdown; la verdad son los `focus_intervals` con timestamps del servidor. El estado de fase/ciclo/pausa (`timer_state`) se persiste para reconstruir la corrida, y la reconciliación tras un corte usa un keepalive con tolerancia configurable (default 5 min).
- **Idempotencia de sesiones (D-11)**: el UUID de sesión lo genera el cliente antes de enviar; reintentos y doble clic no duplican registros.
- **Sin valores derivados almacenados (RNF-12)**: “días sin actividad”, “última actividad” y “tiempo total” se calculan en consulta; el dashboard usa una única consulta agregada ordenada por `COALESCE(última sesión, creación)`.
- **Aislamiento multiusuario (RN-15 / RNF-02)**: toda query y server action filtra por el `userId` del dueño; los recursos ajenos responden 404, nunca 403. La sesión JWE se revalida contra `sessionVersion` en BD.
- **Cache Components + PPR (D-28)**: cada página protegida es un shell estático con los datos de sesión/dashboard detrás de `<Suspense>`, evitando bloquear el prerender y los errores de datos dinámicos.
- **MCP remoto con PAT (D-33)**: endpoint stateless autenticado con tokens `atmcp_…` (solo hash SHA-256 en BD, scopes `read`/`write`, revocación y rate limit), sin compartir cookies de Auth.js.

La documentación interna de producto, arquitectura, decisiones y metodología de testing se mantiene fuera del repositorio público; este README resume el estado y las decisiones principales.

## Comandos

| Comando | Qué hace |
| --- | --- |
| `pnpm dev` / `pnpm build` / `pnpm start` | Desarrollo, build, servidor de producción |
| `pnpm lint` / `pnpm typecheck` / `pnpm format` | Quality gates (también en CI: GitHub Actions) |
| `pnpm test` / `pnpm test:coverage` | Vitest (unit + integración, 164 passed + 1 skip; umbral 100 % de ramas en `session-time`) |
| `pnpm test:e2e` | Playwright (46 e2e: escritorio + specs móviles en Pixel 7; levanta build propio) |
| `pnpm db:generate` / `db:migrate` / `db:seed` / `db:studio` | Migraciones, seed de categorías y studio Drizzle |

## Modelo de datos (resumen)

```
User 1─n Activity 1─n Session 1─n FocusInterval
User 1─n Account (enlaces OAuth)   Category seed (6 valores)
```

Reglas que definen el diseño: el tiempo efectivo es la suma de intervalos de concentración (descansos y pausas son huecos); “días sin actividad”, “última actividad” y “tiempo total” se calculan en consulta, nunca se almacenan; los recursos ajenos devuelven 404 (aislamiento); una sola sesión de temporizador abierta por usuario (índice único parcial en BD), con reconciliación ante cortes (tolerancia default 5 min).

## Roadmap

- ✅ **Fase 0** Documentación y decisiones de producto
- ✅ **Fase 1** Bootstrap (Next 16 + Neon + Auth.js + CI + Vercel)
- ✅ **Fase 2** Autenticación (registro, login, Google, reset, revocación, rate limits, e2e)
- ✅ **Fase 3** Gestión de actividades (CRUD, categorías, estados, borrado en cascada)
- ✅ **Fase 4** Dashboard con orden dinámico e indicadores de inactividad
- ✅ **Fase 5** Temporizador Pomodoro/personalizado y sesiones con reconciliación
- ✅ **Fase 6** Detalle de actividad, historial y edición/borrado de sesiones
- ✅ **Fase 7** Endurecimiento (headers, aislamiento, rendimiento), accesibilidad básica y documentación
- ✅ **Extensiones post-MVP** Sonido de fin de fase, landing y rediseño visual con sesión, revisión de seguridad/UX, MCP remoto con tokens personales y gestión de cuenta (editar nombre / eliminar cuenta)
- ⏳ **Próximos pasos** Tag de versión/release (plan definido) · PWA offline-first (diseño evaluado, pospuesto) · validación con uso real

## Licencia

MIT — ver [LICENSE](LICENSE).
