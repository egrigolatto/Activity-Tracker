# Estrategia de pruebas — Activity Tracker

> Última actualización: 2026-12-08
> Estado: Aprobado

## Herramientas y principios

- **Vitest** para unitarias e integración; **Playwright** para e2e — Confirmado (source-brief §8).
- **Testing Library/React** (componente temporizador) y **axe-core** (a11y básico) — Propuesto (ver tabla de stack en architecture-overview.md).
- Las pruebas se escriben **junto a** la funcionalidad de cada fase, no al final (RNF-09).
- Prioridad de esfuerzo según riesgo: 1) lógica de tiempo/sesiones, 2) autorización/aislamiento, 3) flujos de negocio. La UI estética se valida manualmente.
- CI: lint + typecheck + unit/integración en cada push; e2e en PR y nightly. — Propuesto

## Pirámide aplicada al dominio

### 1. Unitarias (dominio puro, `src/lib`)

El núcleo de valor del proyecto es aritmética de tiempo con relojes hostiles. Se prueba con reloj inyectado/fake (`vi.setSystemTime`):

- Duración efectiva: intervalos parciales, pausas intercaladas, huecos por descanso Pomodoro (RN-07/08/13, RN-D5).
- Reconciliación: brecha ≤ tolerancia → cierra intervalo y continúa; > tolerancia → `interrupted` (RN-D1/D7).
- Invariante de sesión única: rechazo de segunda sesión abierta (RF-24).
- Derivados del dashboard: orden por días con mezcla de sesiones/sin sesiones, COALESCE a fecha de creación (RF-13/15), exclusión de estados no-active (RF-16).
- Sesión con 0 tiempo efectivo no genera registro (RF-27).
- Transiciones de estado de actividad válidas/inválidas (RF-11, RN-14).
- Idempotencia de guardado con uuid repetido (RF-25).
- **Objetivo: cobertura de ramas del 100 % en `lib/session` y cálculos derivados** (umbrales por módulo, no globales). — Propuesto

### 2. Integración (servicios + BD)

Con BD real efímera (Postgres de CI o contenedor; Neon para smoke tests):

- Transacción creación de sesión + intervalo + rollback ante fallo (RNF-05).
- Autorización: cada operación de servicio con dueño equivocado → recurso no encontrado (RN-15, RNF-02).
- Validación Zod server-side de payloads (RNF-04).
- Constraint de índice único parcial de sesión abierta a nivel de BD.

### 3. E2E (Playwright)

Flujos críticos por fase (cada uno marcado con su fase de implementación):

| Escenario | Cubre | Fase |
| --- | --- | --- |
| Registro → login → logout → acceso protegido rechazado | RF-01..03, RF-06 | 2 |
| Reset de contraseña (con casilla de email de test o mock del proveedor) | RF-04 | 2 |
| Primer ingreso Google crea cuenta; segundo login con email coincidente enlaza sin duplicar (OAuth mockeado o cuenta de test) | RF-33, D-24 | 2 |
| U2 no puede abrir URL de actividad/sesión de U1 | RF-05 | 2/3 |
| CRUD de actividad + borrado con confirmación y cascada | RF-07..11 | 3 |
| Dashboard con actividades sin sesiones y estados mixtos (validación parcial, D-18) | RF-13..17 | 4 |
| Pomodoro completo con fake timers: 2 ciclos → sesión con 2 intervalos y comentario | RF-18..21, RF-28 | 5 |
| **Cierre de pestaña a mitad de concentración y reapertura** (core del producto) | RF-22..24 | 5 |
| Doble submit de guardado → una sola sesión | RF-25 | 5 |
| Dashboard con sesiones de distintas antigüedades (completa la validación de orden, D-18) | RF-13/RF-14 | 5 |
| Temporizar sobre actividad paused → ofrece reactivar | RF-26 | 5 |
| Retomar: historial muestra sesión anterior con comentario; eliminar sesión corre los derivados | RF-29..32 | 6 |

### 4. Pruebas de seguridad / regresión

- Suite dedicada de aislamiento (todas las mutaciones × usuario no dueño). — Confirmado (RN-15 exige prueba explícita)
- Rate limiting en login/reset (RNF-03). — Propuesto
- No filtrado de pertenencia: 404 (no 403) para recursos ajenos. — Confirmado (RF-05)

### 5. Manual y de UX

Responsive (viewport móvil en e2e donde aplica), a11y básico con axe en páginas clave — Propuesto (RNF-07/14); checadores manuales al final de fases 3–6.

## Estrategia de relojes en tests

- Unitarias: reloj siempre inyectado, nunca `Date.now()` real.
- E2E: `page.clock` de Playwright para el tick del temporizador; la reconciliación se fuerza manipulando timestamps en BD (no esperando 5 minutos reales).
- Regla de diseño para que sea testeable: el dominio no lee relojes globales (RNF-15 también lo pide).

## Definiciones

- **Hecho (feature)**: unitarias + integración de la lógica tocada + e2e si es flujo crítico; CI verde; docs actualizados si hubo desviación.
- **Hecho (proyecto)**: lista de e2e de la Fase 7 completa + criterios de fin de MVP de mvp-scope.md.

## Cobertura esperada por fase

| Fase | Mínimo de tests que deja |
| --- | --- |
| 1 | Smoke (render + conexión BD) |
| 2 | e2e auth + aislamiento + unit de esquemas |
| 3 | unit/integration actividad + e2e CRUD |
| 4 | unit derivados/orden + e2e dashboard sin sesiones (D-18) |
| 5 | 100 % ramas `lib/session` + e2e corte/duplicado/estado + dashboard con sesiones |
| 6 | unit derivados-historial + e2e retomar |
| 7 | suite completa verde en prod-like |
