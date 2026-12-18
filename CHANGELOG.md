# Changelog

Todos los cambios relevantes de Activity Tracker se documentan en este archivo.

El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/)
y el versionado usa [Semantic Versioning](https://semver.org/lang/es/).

## [0.1.0] — 2026-12-18

Primera versión pública del MVP completo de Activity Tracker.

### Agregado

- Autenticación con email/contraseña (argon2id) y Google OAuth; sesiones JWE con revocación server-side (`sessionVersion`), recuperación de contraseña por email (Resend) y rate limiting en login/registro/reset.
- Gestión de actividades con categorías predefinidas y estados (`active`, `paused`, `completed`, `archived`), incluyendo borrado en cascada con confirmación.
- Dashboard de inactividad con orden automático por días sin actividad, indicadores por umbral y métricas derivadas en consulta.
- Temporizador Pomodoro y personalizado con sesiones tolerantes a cortes: servidor autoritativo por timestamps, estado de fase persistido (`timer_state`), reconciliación con tolerancia configurable (default 5 min), idempotencia por UUID de cliente y aviso sonoro opcional de fin de fase (Web Audio API).
- Detalle de actividad e historial cronológico de sesiones con comentarios, edición de comentarios y eliminación de sesiones con recálculo automático de derivados.
- Servidor MCP remoto en `/api/mcp` con tokens personales revocables (`atmcp_…`, scopes `read`/`write`, hash SHA-256 en BD, rate limit) y tools `list_activities`, `list_sessions`, `get_open_session` y `update_session_comment`.
- Gestión de cuenta en `/account`: edición del nombre visible y eliminación definitiva de la cuenta con confirmación por email/contraseña y borrado en cascada de todos los datos.
- Identidad visual propia (logo, header/footer, tema claro/oscuro, landing con CTAs condicionados por sesión), favicon/íconos de marca y metadatos Open Graph/Twitter con imagen de portada.
- Suite de pruebas con Vitest (unitarias + integración contra Neon) y Playwright (escritorio + Pixel 7), CI en GitHub Actions y despliegue en Vercel.

### Seguridad

- Aislamiento estricto por `userId` en cada query y server action; recursos ajenos responden 404.
- Headers de seguridad (`nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`), sin `x-powered-by`.
- Sin secretos en el repositorio; configuración vía `.env.local` y variables de entorno de Vercel/GitHub Actions.

[0.1.0]: https://github.com/egrigolatto/Activity-Tracker/releases/tag/v0.1.0
