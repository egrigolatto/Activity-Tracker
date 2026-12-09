# Alcance del MVP — Activity Tracker

> Última actualización: 2026-12-08
> Estado: Aprobado

## Incluido en el MVP — Confirmado

| Área | Contenido |
| --- | --- |
| Autenticación | Registro email/contraseña **y con Google** (D-24), login, logout, recuperación de contraseña por email (solo cuentas con contraseña), aislamiento total de datos por usuario, rutas protegidas. |
| Actividades | CRUD completo. Campos: nombre, descripción opcional, categoría predefinida, estado (`active` / `paused` / `completed` / `archived`), fecha de creación. |
| Categorías | Predefinidas vía tabla seed: `proyecto`, `curso`, `aprendizaje`, `lectura`, `personal`, `otro`. — **Confirmado (D-12)** |
| Dashboard | Actividades activas ordenadas automáticamente por días sin actividad (desc). Cada tarjeta: nombre, categoría, fecha de creación, última actividad, días transcurridos, tiempo total invertido e indicador visual. Actividades sin sesiones identificadas y ordenadas por fecha de creación como base. — **Confirmado (RN-D2)** |
| Detalle de actividad | Información general, descripción, estado, última sesión, días sin actividad, tiempo total, historial cronológico de sesiones con comentarios. |
| Temporizador | Pomodoro (concentración 25 min, pausa corta 5, pausa larga 15, 4 ciclos — todos configurables) y temporizador personalizado con duración definida por el usuario. Inicio, pausa, reanudación y finalización manual. Solo se contabiliza tiempo efectivo de concentración. |
| Sesiones | Persistencia en servidor con timestamps autoritativos, reconciliación ante cortes (tope de tolerancia default 5 min), una sola sesión abierta por usuario, anti-duplicados por idempotencia (uuid), comentario opcional al guardar, sesiones de 0 tiempo efectivo no se guardan. — **Confirmado (D-05, D-07, D-11)** |
| Historial | Sesiones por actividad con fecha, duración efectiva, comentario, cantidad de sesiones y tiempo total acumulado (derivado). |

## Definición de "recuperación" en el MVP — Confirmado (D-15)

Recuperar significa:

1. **No perder tiempo trabajado**: los eventos de la sesión se persisten en el servidor durante la corrida.
2. **No duplicar registros**: guardado idempotente.
3. **No permitir dos sesiones activas**: invariante en el servidor, incluyendo sesiones en estado `interrupted` que deben resolverse antes de iniciar otra (confirmar el tiempo real o descartar sin dejar registro, D-17).

Quedan explícitamente **fuera** de la recuperación del MVP: sincronización en tiempo real entre pestañas o dispositivos, modo offline completo y notificaciones de sistema operativo.

## Excluido explícitamente — Confirmado

| Exclusión | Motivo |
| --- | --- |
| App móvil nativa | Responsive web cubre el uso móvil en MVP. |
| Notificaciones push / recordatorios por email | El propio producto debe recordar por visibilidad del dashboard, no por interrupciones. |
| Integraciones externas (GitHub, calendars…) | Fuera del problema central. |
| Tareas, subtareas, flujos de trabajo | El enfoque es continuidad de actividades, no gestión de proyectos. |
| Colaboración entre usuarios | Herramienta individual; el multiusuario existe solo para aislamiento y publicabilidad. |
| Estadísticas avanzadas | Requiere volumen de datos que el MVP aún no tiene. |
| Suscripciones y pagos | Sin modelo de negocio definido. |
| Publicidad | Contradice el propósito. |
| Categorías personalizadas | Con predefined basta; la estructura de tabla (D-12) lo habilita después sin migración compleja. |
| Sync multi-pestaña/dispositivo en vivo | Complejidad alta para el valor del MVP (ver definición de recuperación). |

## Post-MVP (hoja de ruta tentativa) — Propuesto

- Estadísticas por período y racha de días activos.
- Categorías personalizadas por usuario.
- Notificaciones de inactividad (in-app primero, email después).
- Exportación/importación de datos.
- Modo offline con cola de sincronización.
- PWA instalable.

## Criterio de fin de MVP

El MVP está terminado cuando: todas las tareas de las fases 1–7 de [TASKS.md](../../TASKS.md) están completas, los flujos críticos pasan pruebas e2e en Playwright, la aplicación está desplegada en Vercel con Neon y el usuario real la utiliza con sus actividades auténticas.
