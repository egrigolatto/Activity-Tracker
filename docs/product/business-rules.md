# Reglas de negocio — Activity Tracker

> Última actualización: 2026-12-08
> Estado: Aprobado

## Reglas originales (brief del producto)

| ID | Regla | Estado | Aclaración derivada |
| --- | --- | --- | --- |
| RN-01 | Toda actividad pertenece a un único usuario. | Confirmado | — |
| RN-02 | Una actividad nueva no se considera trabajada hasta registrar su primera sesión. | Confirmado | Ver RN-D2 para la fecha base del indicador. |
| RN-03 | La última actividad corresponde a la última sesión de trabajo registrada. | Confirmado | Solo sesiones `completed` con tiempo efectivo > 0 (por RN-D1, esas son las únicas que existen). |
| RN-04 | Los días sin actividad se calculan dinámicamente. | Confirmado | En consulta, sin campos derivados almacenados (RNF-12). |
| RN-05 | Las actividades activas participan del seguimiento de inactividad. | Confirmado | — |
| RN-06 | Las actividades pausadas, completadas y archivadas quedan fuera de ese seguimiento. | Confirmado | Siguen conservando su historial y tiempo total. |
| RN-07 | El tiempo de descanso no se contabiliza como tiempo trabajado. | Confirmado | Los descansos se modelan como huecos entre intervalos, no como datos a filtrar (RN-D5). |
| RN-08 | El tiempo durante una pausa del temporizador tampoco se contabiliza. | Confirmado | Igual: cerrar y abrir intervalos alrededor de la pausa. |
| RN-09 | Una sesión finalizada debe actualizar la fecha de última actividad. | Confirmado | Derivado automáticamente de la consulta; no hay campo que actualizar. |
| RN-10 | Una sesión sin tiempo efectivo de concentración no debe actualizar la última actividad. | Confirmado | Resuelto de raíz: esas sesiones no se guardan (RN-D1). |
| RN-11 | El usuario no puede tener dos sesiones activas simultáneamente. | Confirmado | Ampliada por RN-D1: incluye sesiones `interrupted` sin resolver. |
| RN-12 | Las sesiones deben conservarse aunque el usuario cierre el navegador. | Confirmado | Interpretado como: sesiones guardadas persisten **y** los eventos de una sesión en curso también (servidor autoritativo, D-05). |
| RN-13 | El tiempo total de una actividad es la suma de sus sesiones efectivas. | Confirmado | Suma de intervalos de concentración, en la consulta (RN-D5). |
| RN-14 | Una actividad completada puede reactivarse. | Confirmado | Reactivación = cambio de estado explícito del usuario (D-10), no implícito al crear una sesión. |
| RN-15 | Los datos de un usuario nunca deben ser accesibles ni modificables por otro usuario. | Confirmado | Aplicado en cada query (RNF-02) y probado en la suite de aislamiento. |

## Reglas derivadas (aprobadas en la sesión de análisis 2026-12-08)

| ID | Regla | Origen |
| --- | --- | --- |
| RN-D1 | **Estados de sesión**: `running` → `completed`, o `running` → `interrupted` (por brecha mayor al tope de reconciliación) → `completed` (el usuario confirma/ajusta el tiempo real) o descartada sin dejar registro (D-17). Una sesión en `running` o `interrupted` bloquea el inicio de otra (RN-11) y debe resolverse primero. | D-05 |
| RN-D2 | **Fecha base sin sesiones**: una actividad `active` sin sesiones usa su fecha de creación como base del indicador de inactividad y se marca explícitamente como "sin sesiones". | RF-15 |
| RN-D3 | **Atribución temporal**: los timestamps se almacenan en UTC con reloj del servidor; una sesión se atribuye a la fecha de `started_at` (relevante ante cambios de día y futuras estadísticas). | RNF-11 |
| RN-D4 | **Grano de la sesión**: una corrida de temporizador (un Pomodoro completo con todos sus ciclos, o una corrida personalizada) es exactamente una `Session` con uno o más `FocusInterval`. | D-06 |
| RN-D5 | **Tiempo efectivo derivado**: la duración de una sesión es `Σ(fin − inicio)` de sus intervalos de concentración; descansos y pausas no se almacenan, se infieren de los huecos. | D-06 |
| RN-D6 | **El temporizador no define el estado**: el comentario de sesión es texto libre sin estructura; la app no impone plantillas ni campos "contexto/next step". | source-brief §3.4 |
| RN-D7 | **Tolerancia configurable**: el tope de reconciliación tras un corte (default 5 min) es una constante de configuración, no un número mágico. | D-05 |

## Mapa regla → mecanismo de aplicación

| Reglas | Dónde se garantiza |
| --- | --- |
| RN-01, RN-15 | Esquema (FK `userId`) + filtro/verificación de propiedad en cada query de servidor + tests de aislamiento. |
| RN-03, RN-04, RN-09, RN-13, RN-D5 | Consultas derivadas del módulo de datos (sin columnas almacenadas). |
| RN-05, RN-06, RN-D2 | Query del dashboard: `WHERE status = 'active'`, orden por COALESCE(última sesión, fecha de creación). |
| RN-07, RN-08, RN-D4, RN-D1 | Modelo Session/FocusInterval + servicios de sesión (crear/pausar/reanudar/terminar/reconciliar). |
| RN-11, RN-12 | Validación de sesión abierta en server action + transacciones + persistencia de eventos. |
| RN-10, RN-D1 | Capa de servicio: descarta sesiones de 0 tiempo efectivo con aviso (RF-27). |
| RN-14 | Transiciones de estado de actividad validadas en servidor. |
