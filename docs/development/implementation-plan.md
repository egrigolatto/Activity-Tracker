# Plan de implementación — Activity Tracker

> Última actualización: 2026-12-08
> Estado: Aprobado
> Este documento es la estrategia por fases (el qué y el por qué del orden). El desglose operativo en checklist vive en [../../TASKS.md](../../TASKS.md).

## Principios del plan

1. **Incremental y verificable**: cada fase entrega algo usable y testeable; nada se implementa sin aprobación previa de su alcance.
2. **Riesgo primero donde paga**: el temporizador/sesiones (Fase 5) es el corazón y depende de auth y actividades, así que las bases (fases 1–3) se estabilizan antes.
3. **Tests con la funcionalidad**, no al final (RNF-09).
4. **Cero derivaciones prematuras**: el esquema nace sin columnas calculadas (RNF-12).

## Fases

### Fase 0 — Documentación y decisiones ✅ (completada 2026-12-08)

Análisis funcional, reglas, alcance, arquitectura conceptual y plan. Salida: este set de documentos aprobado.

### Fase 1 — Bootstrap técnico

**Objetivo**: proyecto corriendo en local y en Vercel con pipeline de calidad activo, sin funcionalidad de negocio.
**Contenido**: Next.js + TS estricto + Tailwind + pnpm; ESLint/Prettier; Drizzle conectado a Neon con primera migración vacía y checklist `.env.example`; estructura de carpetas propuesta en architecture-overview.md; Auth.js instalado pero sin flujos; CI (lint + typecheck + unit tests) en GitHub Actions; despliegue "hello" en Vercel.
**Depende de**: Fase 0. **Criterio de salida**: `pnpm dev` levanta contra Neon; CI verde; preview deploy accesible.

### Fase 2 — Autenticación y aislamiento

**Objetivo**: un usuario puede registrarse (email/contraseña o Google), entrar, salir, recuperar su contraseña y sus datos son invisibles para otros.
**Contenido**: schema `User` (adapter-compatible, D-22/D-24); registro/login/logout con sesión JWE + `sessionVersion`; sign-in Google (T2.7); páginas de auth; middleware de rutas protegidas; flujo de reset con proveedor de email (resuelve P-01); rate limiting (RNF-03); tests de aislamiento multiusuario.
**Depende de**: Fase 1. **Criterio de salida**: e2e de auth completo verde; ninguna ruta privada accesible sin sesión; prueba U1↛U2 verde.

### Fase 3 — Actividades

**Objetivo**: CRUD de actividades usable con categorías y estados.
**Contenido**: schemas `Category` (seed), `Activity`; listado, creación, edición, borrado con confirmación (RF-10); transiciones de estado (RF-11); validación Zod; tests de servicio y e2e CRUD.
**Depende de**: Fase 2. **Criterio de salida**: gestionar actividades reales end-to-end; aislamiento verificado también aquí.

### Fase 4 — Dashboard

**Objetivo**: vista principal que responde "¿qué tengo abandonado?".
**Contenido**: consulta derivada (última sesión/creación, orden dinámico); tarjetas con los campos de RF-14; indicador visual con umbrales (RF-17); marcado de actividades sin sesiones; responsive; tests de la lógica de orden (unit) y e2e.
**Depende de**: Fase 3. **Criterio de salida**: dashboard correcto con actividades sin sesiones y con los cuatro estados; la validación del orden con sesiones históricas se traslada al cierre de Fase 5 (D-18). La consulta se diseña ya para el caso con sesiones.

### Fase 5 — Temporizador y sesiones (núcleo)

**Objetivo**: capturar tiempo efectivo de forma fiable y recuperable.
**Contenido**: schemas `Session`/`FocusInterval` con índices e invariante de sesión única; `SessionService` (start/pause/resume/break/finish/reconcile/resolve); componente temporizador (Pomodoro + personalizado) con máquina de estados y snapshot local; endpoints de eventos idempotentes (RF-25); reconciliación al montar (RF-23); guardado con comentario (RF-27); unidad exhaustiva de la lógica de tiempo (zona de mayor riesgo); e2e simulando cierre de pestaña.
**Depende de**: Fases 3 y 4. **Criterio de salida**: los tres escenarios de RF-22/23/24 demostrados en e2e; cobertura de ramas 100 % en `lib/session`.

### Fase 6 — Detalle, historial y derivados

**Objetivo**: cerrar el ciclo "retomar donde lo dejé".
**Contenido**: página de detalle (RF-29/30); edición/eliminación de sesiones (RF-31/32) con recálculo derivado automático; integración dashboard↔temporizador↔historial.
**Depende de**: Fase 5. **Criterio de salida**: un comentario de ayer es visible al retomar hoy; eliminar una sesión mueve "última actividad" sin jobs ni caches.

### Fase 7 — Endurecimiento, e2e completo y despliegue

**Objetivo**: MVP publicable.
**Contenido**: suite e2e completa (Playwright, desktop + viewport móvil); revisión de seguridad (autorización, headers, secrets, rate limit); pulido UX/accesibilidad básica; documentación de uso; deploy final; smoke test en producción.
**Depende de**: 1–6. **Criterio de salida**: criterios de fin de MVP de [mvp-scope.md](../product/mvp-scope.md).

### Post-MVP (backlog tentativa — Propuesto)

Estadísticas avanzadas · categorías personalizadas · notificaciones in-app/email · sync multi-dispositivo (heartbeat, P-07) · PWA/modo offline · exportación.

## Dependencias globales

```
0 ── 1 ── 2 ── 3 ── 4 ── 5 ── 6 ── 7
```

La Fase 5 depende además directamente de la 3 (las sesiones se crean sobre actividades).

## Gestión del plan

- Al iniciar cada fase se desglosa en TASKS.md si aún está en hoja de ruta.
- Toda desviación del diseño registrada en [../decisions.md](../decisions.md).
- Si una fase revela que el alcance era incorrecto, se actualiza el documento de producto afectado antes de seguir.
