# Modelo de dominio — Activity Tracker

> Última actualización: 2026-12-08
> Estado: Aprobado
> Nivel: conceptual. No es el esquema de base de datos (eso se define en Fase 1 con Drizzle), pero lo condiciona.

## Diagrama de entidades

```mermaid
erDiagram
  USER ||--o{ ACTIVITY : posee
  USER ||--o{ SESSION : registra
  USER ||--o{ ACCOUNT : tiene
  ACTIVITY }o--|| CATEGORY : clasifica_en
  ACTIVITY ||--o{ SESSION : acumula
  SESSION ||--o{ FOCUS_INTERVAL : contiene

  USER {
    uuid id PK
    string email UK
    string password_hash "nullable — cuentas Google puras (D-24)"
    datetime email_verified "nullable"
    string name "opcional"
    string image "opcional (avatar)"
    int session_version "revocación D-22"
    datetime created_at
  }
  ACCOUNT {
    uuid id PK
    uuid user_id FK
    string provider "google (Auth.js adapter)"
    string provider_account_id
  }
  CATEGORY {
    uuid id PK
    string slug UK "proyecto|curso|aprendizaje|lectura|personal|otro"
    string name
  }
  ACTIVITY {
    uuid id PK
    uuid user_id FK
    string name
    string description "opcional"
    uuid category_id FK
    string status "active|paused|completed|archived"
    datetime created_at
    datetime updated_at
  }
  SESSION {
    uuid id PK "generado en cliente (idempotencia D-11)"
    uuid user_id FK
    uuid activity_id FK
    string mode "pomodoro|custom"
    string status "running|interrupted|completed"
    datetime started_at
    datetime ended_at "nulo si abierta"
    string comment "opcional"
    json pomodoro_config "snapshot de duraciones usadas"
  }
  FOCUS_INTERVAL {
    uuid id PK
    uuid session_id FK
    datetime started_at
    datetime ended_at "nulo = concentracion en curso"
  }
```

## Responsabilidades por entidad

### User
Identidad y aislamiento (RN-01, RN-15). No contiene preferencias de producto en el MVP (config del Pomodoro vive en la sesión/usuario después; ver Pendientes). Reglas: el email es único; la credencial se almacena hasheada con argon2id (RNF-01/D-16) y es **nullable** para cuentas creadas solo por Google (D-24); `session_version` soporta la revocación de sesiones JWE (D-22); `accounts` persiste los enlaces OAuth del adapter.

### Category
Clasificación predefinida, compartida entre usuarios (tabla seed, D-12). Sin lógica de negocio; un `slug` estable permite referencias sin acoplarse al id numérico.

### Activity
Unidad de seguimiento. Representa aquello que el usuario quiere retomar. Conoce su estado (ciclo de vida organizativo) pero **no** conoce tiempos: ni última sesión, ni totales (RNF-12). Transiciones de estado válidas:

```
active ⇄ paused
active → completed ⇄ active (reactivación, RN-14)
active → archived → active
completed → archived ; paused → archived
```

`archived` es el destino recomendado en lugar de eliminar (D-08).

### Session
Registro de una corrida de temporizador sobre una actividad (RN-D4). Es la única entidad con ciclo de vida de negocio complejo:

| Estado | Significado | Transiciones |
| --- | --- | --- |
| `running` | Corrida abierta con al menos un intervalo posible | → `completed` (fin normal) / → `interrupted` (brecha > tolerancia RN-D7) |
| `interrupted` | Corrida sobrevivió a un corte pero requiere confirmación del usuario sobre el tiempo real | → `completed` (usuario confirma/ajusta) / descartada = se elimina el registro sin dejar historial (D-17) |
| `completed` | Corrida cerrada con tiempo efectivo > 0, participa de derivados | terminal |

Invariante clave (RN-11): por `user_id` a lo sumo una sesión con estado `running` o `interrupted` (apoyado en índice único parcial).

`user_id` redundante con `activity.user_id` es deliberado: permite el índice de sesión única y auditoría barata; la consistencia se garantiza al crear (el servicio valida que la actividad pertenece al usuario).

### FocusInterval
Único portador de tiempo trabajado. `Σ(ended_at − started_at)` sobre intervalos cerrados de sesiones `completed` **es** el tiempo efectivo (RN-D5). Pausas y descansos del Pomodoro se representan como huecos entre intervalos: no existe una entidad "break" ni "pause" porque no aportan información deducible (evita derivaciones).

## Cálculos derivados (nunca almacenados)

| Dato | Fórmula | Reglas |
| --- | --- | --- |
| Última actividad de A | `MAX(ended_at)` de intervalos de sesiones `completed` de A; si no hay → `A.created_at` | RN-03, RN-09, RN-D2 |
| Días sin actividad de A | `now − última actividad`, redondeo hacia abajo | RN-04 |
| Tiempo total de A | `Σ(intervalos)` de sus sesiones `completed` | RN-13 |
| Indicador visual | Umbral sobre días sin actividad (RF-17) | — |
| Sesiones sin tiempo efectivo | No existen como registro (descartadas en el servicio) | RN-10, D-07 |

## Eventos del temporizador vs estado de dominio

Distinción exigida por el source-brief (§5):

- **Estado del temporizador** (transitorio, cliente): fase actual (focus/short break/long break), ciclo n, tiempo restante del tick, `setInterval` de display. No se persiste.
- **Estado de la sesión** (dominio, servidor): `Session.status` e intervalos. Es la fuente de verdad. La UI puede reconstruirse: al montar, se pide al servidor la sesión abierta y se reanuda la fase lógica a partir de timestamps.

Operaciones del servicio de sesiones y su efecto sobre las entidades:

| Operación | Efecto |
| --- | --- |
| `startSession(activityId, mode, config)` | Crea Session `running` + primer FocusInterval (con `ended_at` nulo). Rechaza si ya existe sesión abierta (RF-24). Rechaza si actividad no `active` (RF-26). |
| `pause()` | Cierra el intervalo abierto (`ended_at` = server now). |
| `resume()` | Abre nuevo intervalo (`started_at` = server now). |
| `breakStart()` | Como `pause()` (no se registra que es descanso; es un hueco). |
| `finish(comment?)` | Cierra intervalo abierto; suma tiempo efectivo; si es 0 → descarta y avisa (RF-27); si > 0 → `completed` + comentario. |
| `reconcile()` | Al autenticar/montar: si sesión `running` con intervalo abierto cuya brecha > tolerancia → `interrupted`; si ≤ tolerancia → cierra el intervalo con el now del servidor y deja `running`. |
| `resolveInterrupted(confirmedMinutes, comment)` | Cierra con el tiempo que el usuario confirma → `completed`, o descarta eliminando el registro (D-17). |

## Integridad y aislamiento

- FK `ON DELETE CASCADE` de Session→Activity y FocusInterval→Session (semántica de borrado de D-08).
- Índices: `(activity_id, started_at)` en sesiones, `(session_id)` en intervalos, índice único parcial "una sesión abierta por usuario".
- Toda operación pasa por servicios que filtran por `user_id` autenticado antes de tocar datos (RNF-02, RN-15).

## Pendientes del modelo

| ID | Tema | Estado |
| --- | --- | --- |
| M-01 | Dónde vive la configuración personal del Pomodoro (per-usuario vs por-sesión) — el MVP usa defaults + snapshot en la sesión. | Propuesto (validar en Fase 5) |
| M-02 | ~~¿Descartar o registrar como borrador una sesión `interrupted`?~~ **Cerrado**: descartar sin dejar registro. | Cerrado 2026-12-08 → D-17 |
| M-03 | Registro de preferencia de "comenzar en pausa" tras reconexión. | Pendiente (bajo impacto) |
