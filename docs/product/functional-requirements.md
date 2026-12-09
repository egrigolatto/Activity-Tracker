# Requisitos funcionales — Activity Tracker

> Última actualización: 2026-12-08
> Estado: Aprobado
> Convención de orígenes: `source-brief §n` refiere al [brief original](source-brief.md);
> `D-xx`/`P-xx` a [docs/decisions.md](../decisions.md); `RN-xx`/`RN-Dxx` a
> [business-rules.md](business-rules.md); `HU-xx` a este documento.

## Historias de usuario

| ID | Historia | Prioridad |
| --- | --- | --- |
| HU-01 | Como usuario, quiero registrarme e iniciar sesión para tener mi propio espacio de actividades. | Alta |
| HU-02 | Como usuario, quiero recuperar mi contraseña si la olvido. | Alta |
| HU-03 | Como usuario, quiero crear y editar actividades con categoría y estado para centralizar lo que mantengo. | Alta |
| HU-04 | Como usuario, quiero ver en el dashboard qué actividades llevan más tiempo sin atención para decidir cuál retomar. | Alta |
| HU-05 | Como usuario, quiero usar un temporizador Pomodoro para trabajar con concentración sostenida en una actividad. | Alta |
| HU-06 | Como usuario, quiero un temporizador personalizado para sesiones sin estructura de ciclos. | Alta |
| HU-07 | Como usuario, quiero agregar un comentario al cerrar cada sesión para recordar dónde quedé. | Alta |
| HU-08 | Como usuario, quiero que mi sesión sobreviva a un cierre del navegador sin perder tiempo ni duplicarse. | Alta |
| HU-09 | Como usuario, quiero el detalle e historial de cada actividad con sus sesiones y tiempos. | Media |
| HU-10 | Como usuario, quiero eliminar actividades (con advertencia) o archivarlas para mantener el dashboard limpio. | Media |
| HU-11 | Como usuario, quiero editar o eliminar el comentario de una sesión registrada para corregir errores. | Baja |
| HU-12 | Como usuario, quiero iniciar sesión con mi cuenta de Google para no gestionar una contraseña. | Alta |

## Requisitos funcionales

### Autenticación y usuarios

| ID | Requisito | Origen | Estado |
| --- | --- | --- | --- |
| RF-01 | El sistema debe permitir registro con email y contraseña, con validación de formato y fortaleza mínima. | HU-01, source-brief §3.1 | Confirmado |
| RF-02 | El sistema debe permitir inicio de sesión con email y contraseña. | HU-01 | Confirmado |
| RF-03 | El sistema debe permitir cierre de sesión: elimina la cookie JWE y el callback de sesión valida `sessionVersion` contra la base de datos (D-22). | HU-01 | Confirmado |
| RF-04 | El sistema debe permitir restablecer la contraseña mediante token enviado por email, con expiración. Aplica solo a cuentas con contraseña; las cuentas Google gestionan su contraseña en el proveedor. | HU-02, source-brief §3.1, D-09, D-24 | Confirmado |
| RF-05 | Todo acceso a recursos debe filtrarse por el usuario autenticado; ningún usuario debe leer o modificar datos ajenos. | source-brief §3.1/§4 (RN-15) | Confirmado |
| RF-06 | Todas las rutas de la aplicación (excepto auth) deben estar protegidas y redirigir a login sin sesión. | source-brief §7 | Confirmado |
| RF-33 | El sistema debe permitir registro e inicio de sesión con cuenta de Google (OAuth), creando usuario automáticamente al primer ingreso y vinculando la cuenta existente cuando el email coincide y Google reporta `email_verified` (D-24). | HU-12, D-24 | Confirmado |

### Gestión de actividades

| ID | Requisito | Origen | Estado |
| --- | --- | --- | --- |
| RF-07 | El usuario debe poder crear una actividad con nombre (obligatorio), descripción (opcional) y categoría; estado inicial `active`. | HU-03, source-brief §3.2 | Confirmado |
| RF-08 | El usuario debe poder listar y consultar sus actividades. | HU-03 | Confirmado |
| RF-09 | El usuario debe poder editar nombre, descripción, categoría y estado de una actividad. | HU-03 | Confirmado |
| RF-10 | El usuario debe poder eliminar una actividad con borrado en cascada de sus sesiones, previa confirmación que indique cuántas sesiones se pierden. | HU-10, D-08 | Confirmado |
| RF-11 | Los estados posibles son `active`, `paused`, `completed`, `archived`; una `completed` o `archived` puede reactivarse a `active`. | source-brief §3.2, RN-14 | Confirmado |
| RF-12 | Las categorías deben ser las predefinidas en una tabla seed: proyecto, curso, aprendizaje, lectura, personal, otro. | source-brief §3.2, D-12 | Confirmado |

### Dashboard y seguimiento

| ID | Requisito | Origen | Estado |
| --- | --- | --- | --- |
| RF-13 | El dashboard debe listar las actividades `active` ordenadas por días sin actividad (mayor primero), calculados dinámicamente. | source-brief §3.3 | Confirmado |
| RF-14 | Cada tarjeta debe mostrar nombre, categoría, fecha de creación, fecha de última actividad, días transcurridos, tiempo total invertido e indicador visual. | source-brief §3.3 | Confirmado |
| RF-15 | Las actividades sin sesiones deben identificarse visualmente y ordenarse usando la fecha de creación como base. | RN-D2 | Confirmado |
| RF-16 | Las actividades `paused`, `completed` y `archived` no deben participar del seguimiento de inactividad del dashboard. | source-brief §3.3, RN-06 | Confirmado |
| RF-17 | El indicador visual debe usar umbrales configurables: verde ≤ 7 días, amarillo 8–21, rojo > 21, gris sin sesiones. | D-13 | Confirmado (umbrales calibrables, P-04) |

### Temporizador y sesiones

| ID | Requisito | Origen | Estado |
| --- | --- | --- | --- |
| RF-18 | El sistema debe ofrecer modo Pomodoro con concentración, pausa corta, pausa larga y cantidad de ciclos configurables (defaults 25/5/15/4), con transición automática entre fases. | HU-05, source-brief §3.5 | Confirmado |
| RF-19 | El temporizador debe soportar inicio, pausa, reanudación y finalización manual en cualquier momento. | source-brief §3.5 | Confirmado |
| RF-20 | El sistema debe ofrecer modo personalizado con duración definida por el usuario, sin ciclos de descanso obligatorios. | HU-06, source-brief §3.5 | Confirmado |
| RF-21 | Solo debe contabilizarse el tiempo efectivo de concentración; descansos y pausas quedan excluidos. | source-brief §3.5, RN-07/RN-08 | Confirmado |
| RF-22 | Los eventos de sesión (inicio, pausa, reanudación, cierre de intervalo) deben persistirse en el servidor con timestamp del servidor. | D-05 | Confirmado |
| RF-23 | Al reconectar, un intervalo abierto debe cerrarse con un tope de tolerancia configurable (default 5 min); brechas mayores dejan la sesión en estado `interrupted` y el usuario confirma el tiempo real antes de poder iniciar otra. | D-05 | Confirmado |
| RF-24 | No puede existir más de una sesión por usuario en estado `running` o `interrupted` a la vez; se valida en el servidor. | HU-08, RN-11, D-05 | Confirmado |
| RF-25 | El guardado de sesiones debe ser idempotente mediante uuid de sesión generado en el cliente con restricción única en BD. | D-11 | Confirmado |
| RF-26 | El temporizador solo puede iniciarse en actividades `active`; en `paused` debe ofrecer reactivar; en `completed`/`archived` requiere reactivación explícita previa. | D-10 | Confirmado |
| RF-27 | Al finalizar una corrida debe solicitarse un comentario opcional; una sesión con 0 tiempo efectivo no se guarda y se informa al usuario. | HU-07, D-07 | Confirmado |
| RF-28 | Una sesión Pomodoro completa genera un único registro de sesión con N intervalos de concentración. | RN-D4 (D-06) | Confirmado |

### Historial y detalle

| ID | Requisito | Origen | Estado |
| --- | --- | --- | --- |
| RF-29 | El detalle de actividad debe mostrar información general, descripción, estado, última sesión, días sin actividad, tiempo total e historial cronológico de sesiones con comentarios. | source-brief §3.4 | Confirmado |
| RF-30 | El historial debe mostrar por actividad: fecha de cada sesión, duración efectiva y comentario, más cantidad de sesiones y tiempo total acumulado (derivados). | source-brief §3.6 | Confirmado |
| RF-31 | El usuario debe poder editar el comentario de una sesión registrada. | HU-11, D-14 | Confirmado |
| RF-32 | El usuario debe poder eliminar una sesión con confirmación; los derivados (última actividad, tiempo total) se recalculan automáticamente. | HU-11, D-14 | Confirmado |

## Criterios de aceptación clave

### RF-13/RF-15 — Orden dinámico del dashboard
- Dado un usuario con actividad A (última sesión hace 10 días) y B (sin sesiones, creada hace 3 días), cuando abre el dashboard, entonces A aparece antes que B y B se marca como "sin sesiones".
- Dado cualquier actividad, cuando consulto el dashboard, entonces los días sin actividad se calculan en ese momento a partir de la última sesión guardada (sin campos almacenados ni procesos programados).

### RF-22/RF-23 — Recuperación de sesión en curso
- Dado un Pomodoro corriendo con concentración activa, cuando el usuario cierra el navegador y vuelve 2 horas después, entonces la sesión aparece como `interrupted` y, al retomarla, confirma el tiempo realmente trabajado antes de que se cierre.
- Dado un corte breve (≤ 5 min), cuando reconecta, entonces el intervalo abierto se cierra con el timestamp de reconexión y la sesión continúa como si no hubiera ocurrido nada.
- Dado el corte, cuando vuelve y guarda, entonces existe exactamente una sesión para esa corrida (sin duplicados).

### RF-24 — Una sola sesión activa
- Dado que el usuario tiene una sesión abierta en la pestaña 1, cuando intenta iniciar un temporizador en la pestaña 2, entonces el servidor lo rechaza e indica qué sesión está abierta y cómo resolverla.

### RF-26 — Estado de la actividad al temporizar
- Dada una actividad `paused`, cuando el usuario inicia un temporizador sobre ella, entonces se le ofrece cambiarla a `active`; si acepta, continúa; si rechaza, no se crea sesión.

### RF-27 — Sesión sin tiempo efectivo
- Dado un temporizador iniciado y finalizado sin ningún intervalo de concentración completado, cuando el usuario intenta guardar, entonces se muestra un aviso ("sin tiempo efectivo, no se registró") y no se crea ningún registro.

### RF-05 — Aislamiento
- Dado el usuario autenticado U1, cuando realiza cualquier request (páginas, server actions o API) referenciando un id de actividad o sesión de U2, entonces el sistema responde como si el recurso no existiera (404), sin filtrar su pertenencia.

### RF-33 — Google (D-24)
- Dado un email sin cuenta, cuando el usuario completa el OAuth de Google, entonces se crea `user` + `account` y queda autenticado con sesión JWE válida.
- Dado un email ya registrado con contraseña, cuando inicia sesión con Google y el provider reporta `email_verified`, entonces accede a la misma cuenta (link automático) sin crear un duplicado.
- Dada una cuenta creada solo por Google, cuando intenta usar "recuperar contraseña", entonces el sistema informa que su cuenta usa Google y no emite token.

## Fuera de alcance del MVP

Ver listado completo y justificado en [mvp-scope.md](mvp-scope.md).
