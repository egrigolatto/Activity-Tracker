# Activity Tracker

Aplicación web para gestionar y hacer seguimiento de actividades personales (proyectos, cursos, aprendizaje), con el foco puesto en la **continuidad**: saber cuánto hace que no trabajas en cada cosa, retomar desde tu último punto y registrar sesiones de concentración con temporizador.

🌐 **Demo**: https://activity-tracker-delta-sand.vercel.app (MVP completo)

## Características

- Cuentas propias con registro por **email/contraseña (argon2id)** o **Google OAuth**; datos totalmente aislados por usuario.
- Sesiones JWE con revocación server-side (`sessionVersion`): cambiar contraseña o cerrar sesión revoca también copias robadas del token; recuperación de contraseña por email (Resend).
- Gestión de actividades con categorías predefinidas y estados (`active` / `paused` / `completed` / `archived`).
- Dashboard con orden automático por días sin actividad e indicadores de inactividad (umbrales configurables).
- Temporizador **Pomodoro** y **personalizado**, con sesiones tolerantes a cortes del navegador: servidor autoritativo por timestamps, estado de fase/ciclo persistido (`timer_state`) reconstruible sin `localStorage` y reconciliación D-05 (los descansos y pausas nunca cuentan).
- Sonido opcional de fin de fase en el navegador (Web Audio API sintetizada, sin assets), con tonos distintos para concentración, descanso y objetivo personalizado, y preferencia persistida.
- Historial de sesiones con comentarios para retomar el contexto, y tiempo total por actividad siempre calculado (sin datos derivados almacenados).
- Rate limiting por BD en login/registro/reset y headers de seguridad básicos; los recursos ajenos nunca se exponen (404).
- Interfaz responsive con header, footer y logo propios, retorno a la página padre en cada vista y accesibilidad básica.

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
pnpm db:seed                 # categorías predefinidas (idempotente)
pnpm dev                     # http://localhost:3000
```

## Uso rápido

1. Creá una cuenta en `/register` (email/contraseña o Google) o iniciá sesión en `/login`.
2. En **Mis actividades** creá una actividad con su categoría; podés pausarla, completarla, archivarla o reactivarla (si intentás trabajar en una no activa, el temporizador ofrece reactivarla en el acto).
3. El **Panel** muestra tus actividades activas ordenadas por antigüedad y los días sin actividad; las más abandonadas aparecen primero. Las actividades sin sesiones se muestran en gris como “Sin sesiones”.
4. Desde **▶ Trabajar ahora / Trabajar** abrís el temporizador: elegí Pomodoro (25/5/15/4 configurable) o una duración personalizada. Al terminar una fase suena un aviso (se puede apagar con el toggle). Si cerrás o recargás la pestaña, la corrida se reconcilia: ≤ 5 min continúa; más tiempo queda *interrumpida* para confirmar los minutos o descartarla.
5. Al finalizar podés dejar un comentario de dónde quedaste. El detalle de cada actividad muestra el historial; desde ahí podés editar comentarios o eliminar sesiones y los totales se recalculan.
6. En **Mi cuenta** podés cerrar sesión; la recuperación de contraseña está disponible desde el login.

## Comandos

| Comando | Qué hace |
| --- | --- |
| `pnpm dev` / `pnpm build` / `pnpm start` | Desarrollo, build, servidor de producción |
| `pnpm lint` / `pnpm typecheck` / `pnpm format` | Quality gates (también en CI: GitHub Actions) |
| `pnpm test` / `pnpm test:coverage` | Vitest (unit + integración, 150 passed + 1 skip; umbral 100 % de ramas en `session-time`) |
| `pnpm test:e2e` | Playwright (42 e2e: escritorio + specs móviles en Pixel 7; levanta build propio) |
| `pnpm db:generate` / `db:migrate` / `db:seed` / `db:studio` | Migraciones, seed de categorías y studio Drizzle |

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
- ✅ **Fase 4** Dashboard con orden dinámico e indicadores de inactividad
- ✅ **Fase 5** Temporizador Pomodoro/personalizado y sesiones con reconciliación
- ✅ **Fase 6** Detalle de actividad, historial y edición/borrado de sesiones
- ✅ **Fase 7** Endurecimiento (headers, aislamiento, rendimiento), accesibilidad básica y documentación

## Licencia

MIT — ver [LICENSE](LICENSE).
