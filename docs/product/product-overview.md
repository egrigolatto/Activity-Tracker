# Brief de producto — Activity Tracker

> Última actualización: 2026-12-08
> Estado: Aprobado
> Documento de origen del producto (brief aportado por el usuario): [source-brief.md](source-brief.md).

## Visión

Activity Tracker es una aplicación web personal de gestión de actividades. Permite registrar proyectos, cursos y cualquier actividad que el usuario desea sostener en el tiempo, visualizar cuánto hace que no le dedica tiempo, retomar cada una desde su último punto de trabajo mediante notas, y medir el tiempo real invertido con un temporizador de concentración. Se ve terminada como una herramienta de uso diario, desplegada y con múltiples usuarios posibles, que también funciona como pieza de portfolio profesional.

## Problema

El usuario mantiene simultáneamente varios proyectos de programación, cursos y objetivos de aprendizaje. Al alternar entre ellos, pasan días o semanas antes de retomar cada actividad y pierde el contexto de en qué estaba trabajando. Hoy lo resuelve de forma dispersa (memoria, apuntes sueltos, repositorios) sin ninguna vista central que responda: *¿qué tengo abandonado y dónde lo dejé?*

## Objetivos

1. Centralizar todas las actividades de seguimiento personal en un único lugar.
2. Hacer visible la inactividad: días transcurridos desde la última sesión de trabajo, calculados dinámicamente y ordenados automáticamente.
3. Preservar el contexto de trabajo mediante comentarios al cierre de cada sesión.
4. Medir el tiempo efectivo de concentración con temporizadores Pomodoro y personalizados, tolerantes a cortes del navegador.
5. Construir una base publicable: autenticación multiusuario con aislamiento estricto de datos y código de calidad portfolio.

## Público objetivo

- **Primario**: el propio desarrollador (uso personal diario, nivel técnico alto, navegador de escritorio y móvil).
- **Secundario (post-MVP)**: personas con la misma necesidad — múltiples proyectos de aprendizaje o personales sin gestión formal—, autocuidado de su continuidad sin curva de aprendizaje.

No es un gestor de proyectos: no compite con Jira, Trello o Notion. No gestiona tareas, subtareas, equipos ni flujos de trabajo; su unidad de seguimiento es la actividad completa.

## Alcance

Resumen del MVP (detalle en [mvp-scope.md](mvp-scope.md)):

**Incluido:** autenticación con registro, login, logout y recuperación por email; CRUD de actividades con categorías predefinidas y cuatro estados; dashboard ordenado por inactividad con indicadores; temporizador Pomodoro y personalizado con sesiones persistentes y recuperables; historial de sesiones con comentarios; tiempo total invertido por actividad. — **Confirmado**

**Fuera de alcance:** app móvil nativa, notificaciones push, recordatorios por email, integraciones externas, gestión de tareas/subtareas, colaboración, estadísticas avanzadas, suscripciones/pagos, publicidad, categorías personalizadas. — **Confirmado**

**Mejoras futuras (post-MVP):** ver lista canónica en [mvp-scope.md](mvp-scope.md). — **Propuesto**

## Criterios de éxito

El MVP se considera exitoso si:

1. El usuario registra sus actividades reales y las usa durante al menos 2 semanas de uso continuo. *(Propuesto)*
2. Desde el dashboard puede identificar, en menos de 5 segundos, cuál es su actividad más abandonada. *(Propuesto)*
3. Tras cerrar accidentalmente el navegador con un temporizador en marcha, no pierde más de 5 minutos de tiempo registrado y no genera sesiones duplicadas. *(Confirmado — política de reconciliación, D-05)*
4. Al retomar una actividad, el último comentario de sesión le recuerda dónde quedó trabajando. *(Confirmado)*
5. Dos cuentas de usuario no pueden verse ni modificarse los datos entre sí. *(Confirmado — RN-15)*

## Supuestos y restricciones

- Uso intensivo desde escritorio; móvil es secundario pero soportado (responsive). — **Confirmado**
- Escala esperada: decenas de usuarios, miles de sesiones. No se optimiza para grandes volúmenes. — **Propuesto**
- Restricción: presupuesto mínimo (free tiers de Neon, Vercel y proveedor de email). — **Propuesto**
- Restricción: trabajo incremental con aprobación de alcance antes de cada implementación. — **Confirmado**
- El usuario define métricas de éxito personales; los puntos 1–2 de arriba requieren validación con uso real. — **Pendiente (P-06 en decisions.md)**
