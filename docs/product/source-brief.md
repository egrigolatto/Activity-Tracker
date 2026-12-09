# Source brief — Activity Tracker (documento de origen)

> Última actualización: 2026-12-08
> Estado: Archivo del documento de entrada original aportado por el usuario el 2026-12-08.
> Referencia en el resto de la documentación como `source-brief §n`. Las decisiones de
> producto derivadas de este texto están modeladas en [../decisions.md](../decisions.md);
> los puntos 1–7 de su §10 se materializan en este set documental.

---

# Inicialización del proyecto — Activity Tracker

Quiero comenzar el desarrollo de un proyecto denominado **Activity Tracker**.

Tu rol será actuar como **Software Architect y Product Analyst**, utilizando tus capacidades de análisis, diseño de software y planificación técnica para acompañarme durante el desarrollo.

No quiero que generes toda la aplicación de una vez. Quiero trabajar de manera incremental, comprendiendo las decisiones de arquitectura, las reglas de negocio y la responsabilidad de cada componente.

Tu objetivo inicial es comprender el producto, analizar los requisitos definidos y ayudarme a preparar una base documental sólida antes de comenzar la implementación.

## 1. Contexto y origen del proyecto

La iniciativa surge de una necesidad personal.

Actualmente mantengo diferentes proyectos de programación, cursos, actividades de aprendizaje y otros objetivos personales.

El problema es que suelo alternar entre ellos: comienzo una actividad, dedico tiempo a otra y, cuando quiero retomar la primera, pueden haber pasado varios días o semanas.

Esto provoca que pierda continuidad y, en ocasiones, también el contexto de lo que estaba haciendo.

Quiero desarrollar una aplicación que me permita centralizar estas actividades, visualizar cuánto tiempo hace que no trabajo en cada una y facilitar su continuidad mediante sesiones de concentración.

Inicialmente será una herramienta para uso personal, pero quiero construirla con una arquitectura que permita publicarla posteriormente y ofrecerla a otros usuarios mediante registro e inicio de sesión.

También quiero utilizarla como proyecto de portfolio profesional.

## 2. Visión del producto

Activity Tracker será una aplicación web orientada a la gestión y seguimiento de actividades personales.

Su propósito principal es ayudar al usuario a:

- Registrar proyectos, cursos, actividades de aprendizaje y cualquier otra actividad que desee mantener.
- Visualizar cuánto tiempo pasó desde la última sesión de trabajo.
- Identificar las actividades que llevan más tiempo sin recibir atención.
- Retomar una actividad desde su último punto de trabajo mediante notas y comentarios.
- Utilizar un temporizador de concentración.
- Registrar las sesiones realizadas y consultar su historial.
- Conocer cuánto tiempo ha invertido en cada actividad.

La aplicación no busca reemplazar herramientas de gestión de proyectos como Jira, Trello o Notion.

No pretende gestionar tareas internas, subtareas, equipos ni flujos de trabajo complejos.

Su enfoque está en la continuidad de las actividades y el seguimiento del tiempo dedicado a ellas.

## 3. Funcionalidades principales

### 3.1. Gestión de usuarios

- Registro mediante email y contraseña.
- Inicio y cierre de sesión.
- Recuperación de contraseña.
- Cada usuario tendrá sus propias actividades y sesiones.
- Los datos deben estar completamente aislados entre usuarios.

Aunque inicialmente sea de uso personal, debemos contemplar desde el diseño la posibilidad de tener múltiples usuarios.

### 3.2. Gestión de actividades

El usuario podrá crear actividades de diferentes tipos:

- Proyectos.
- Cursos.
- Aprendizaje.
- Lectura.
- Actividades personales.
- Otros.

Cada actividad tendrá inicialmente:

- Nombre.
- Descripción opcional.
- Categoría.
- Fecha de creación.
- Estado.
- Historial de sesiones.

Estados posibles:

- Active.
- Paused.
- Completed.
- Archived.

El usuario podrá crear, consultar, editar y eliminar sus actividades.

Las categorías serán inicialmente predefinidas.

### 3.3. Dashboard

El dashboard será la pantalla principal de la aplicación.

Deberá mostrar las actividades activas, ordenadas automáticamente según el tiempo transcurrido desde su última sesión.

Cada actividad deberá mostrar:

- Nombre.
- Categoría.
- Fecha de creación.
- Fecha de última actividad.
- Días transcurridos sin actividad.
- Tiempo total invertido.
- Indicador visual de inactividad.

Las actividades sin sesiones registradas también deberán identificarse.

La aplicación no debe requerir procesos programados diariamente para calcular la inactividad. Este valor debe obtenerse dinámicamente a partir de las fechas almacenadas.

Las actividades pausadas, completadas o archivadas no deben participar del seguimiento principal de inactividad.

### 3.4. Detalle de actividad

Cada actividad tendrá una pantalla de detalle con:

- Información general.
- Descripción.
- Estado actual.
- Última sesión.
- Días sin actividad.
- Tiempo total invertido.
- Historial cronológico de sesiones.
- Comentarios asociados a las sesiones.

La finalidad de los comentarios es permitir que el usuario recuerde dónde quedó trabajando.

Ejemplo:

Actividad: DocuMind.

Comentario de última sesión:
"Estuve trabajando con pgvector y probé los operadores de distancia. Me falta continuar con las pruebas de evaluación de resultados."

### 3.5. Temporizador

El temporizador será una funcionalidad central.

Debe contemplar dos modalidades:

**Pomodoro:**
- Duración de concentración configurable.
- Pausa corta configurable.
- Pausa larga configurable.
- Cantidad de ciclos antes de la pausa larga.
- Inicio, pausa y reanudación.
- Transición entre concentración y descanso.

Valores iniciales propuestos:
- Concentración: 25 minutos.
- Pausa corta: 5 minutos.
- Pausa larga: 15 minutos.
- Ciclos: 4.

**Temporizador personalizado:**
- Duración definida por el usuario.
- Inicio, pausa y reanudación.
- Finalización manual.
- Sin ciclos obligatorios de descanso.

El usuario podrá finalizar manualmente una sesión aunque no haya completado el tiempo configurado.

Solo se debe contabilizar el tiempo efectivo de concentración. Los descansos y períodos pausados no deben sumarse.

Al finalizar, el usuario podrá agregar un comentario opcional y guardar la sesión.

### 3.6. Historial y estadísticas

El usuario podrá consultar:

- Sesiones realizadas por actividad.
- Fecha de cada sesión.
- Duración efectiva.
- Comentarios.
- Cantidad de sesiones.
- Tiempo total acumulado.

Las estadísticas avanzadas quedan fuera del MVP.

## 4. Reglas de negocio importantes

1. Toda actividad pertenece a un único usuario.
2. Una actividad nueva no se considera trabajada hasta que registre su primera sesión.
3. La última actividad corresponde a la última sesión de trabajo registrada.
4. Los días sin actividad se calculan dinámicamente.
5. Las actividades activas participan del seguimiento de inactividad.
6. Las actividades pausadas, completadas y archivadas quedan fuera de ese seguimiento.
7. El tiempo de descanso no se contabiliza como tiempo trabajado.
8. El tiempo durante una pausa del temporizador tampoco se contabiliza.
9. Una sesión finalizada debe actualizar la fecha de última actividad.
10. Una sesión sin tiempo efectivo de concentración no debe actualizar la última actividad.
11. El usuario no puede tener dos sesiones activas simultáneamente en el MVP.
12. Las sesiones deben conservarse aunque el usuario cierre el navegador.
13. El tiempo total de una actividad es la suma de sus sesiones efectivas.
14. Una actividad completada puede reactivarse.
15. Los datos de un usuario nunca deben ser accesibles ni modificables por otro usuario.

## 5. Consideraciones técnicas importantes

El temporizador no debe depender exclusivamente de setInterval ni del estado en memoria del navegador.

Debemos diseñar una solución que utilice timestamps para calcular el tiempo efectivo, contemplando:

- Inicio de sesión.
- Pausas.
- Reanudaciones.
- Descansos.
- Finalización.
- Recuperación después de actualizar o cerrar accidentalmente el navegador.

El estado del temporizador y el estado de la sesión deben tratarse como conceptos diferentes.

También debemos analizar qué ocurre cuando una sesión queda interrumpida, cómo recuperarla y cómo evitar registros duplicados.

No debemos almacenar valores derivados innecesariamente, como los días sin actividad o el tiempo total acumulado, si pueden calcularse de manera confiable.

## 6. Alcance del MVP

El MVP debe incluir:

- Autenticación.
- Gestión de actividades.
- Categorías predefinidas.
- Estados de actividades.
- Dashboard con ordenamiento automático.
- Indicadores de inactividad.
- Detalle de actividad.
- Temporizador Pomodoro.
- Temporizador personalizado.
- Registro de sesiones.
- Comentarios por sesión.
- Historial.
- Tiempo total invertido.

Quedan fuera inicialmente:

- Aplicación móvil nativa.
- Notificaciones push.
- Recordatorios por email.
- Integraciones con herramientas externas.
- Gestión de tareas y subtareas.
- Colaboración entre usuarios.
- Estadísticas avanzadas.
- Suscripciones y pagos.
- Publicidad.
- Categorías personalizadas.

## 7. Requisitos no funcionales

- Seguridad de autenticación y autorización.
- Aislamiento de datos entre usuarios.
- Protección de rutas y recursos.
- Validación de datos.
- Persistencia confiable.
- Diseño responsive.
- Buena experiencia de usuario.
- Código mantenible y modular.
- Pruebas automatizadas.
- Documentación técnica.
- Configuración mediante variables de entorno.

## 8. Stack tecnológico

- Next.js.
- React.
- TypeScript.
- pnpm.
- PostgreSQL.
- Drizzle ORM.
- Zod.
- Tailwind CSS.
- Vitest.
- Playwright.
- Vercel para despliegue.

Para PostgreSQL podemos evaluar Neon o Supabase como proveedor inicial.

No asumas que todas estas tecnologías deben utilizarse obligatoriamente. Analiza si son apropiadas para el proyecto y presenta cualquier alternativa que consideres técnicamente justificada.

No agregues tecnologías, dependencias o servicios innecesarios.

La intención es mantener una aplicación full-stack sencilla, sin separar inicialmente el backend en un servicio Express independiente.

## 9. Metodología de trabajo

- Explicar el propósito de cada decisión.
- Avanzar paso a paso.
- Analizar alternativas antes de elegir tecnologías o patrones.
- Evitar complejidad innecesaria.
- No generar grandes cantidades de código sin planificación.
- No implementar funcionalidades que todavía no fueron aprobadas.
- Mantener documentación actualizada.
- Identificar dependencias entre tareas.
- Definir criterios de aceptación.
- Incorporar pruebas desde el desarrollo de cada funcionalidad.

La documentación debe escribirse en español, manteniendo los nombres técnicos, convenciones de código y términos habituales en inglés cuando corresponda.

Antes de modificar archivos o implementar funcionalidades, debes presentar la propuesta y esperar mi aprobación.

## 10. Primera tarea: análisis y documentación del producto

Por ahora NO inicializar Next.js, instalar dependencias, generar componentes ni escribir código de aplicación. Actividades encargadas:

1. Identificar posibles contradicciones, ambigüedades o reglas de negocio incompletas.
2. Identificar escenarios que todavía no fueron contemplados.
3. Evaluar si el alcance del MVP es coherente y realizable.
4. Proponer ajustes justificados, sin cambiar unilateralmente las decisiones del producto.
5. Identificar las entidades principales del dominio y sus responsabilidades, sin implementar todavía la base de datos.
6. Proponer la estructura inicial de documentación.
7. Presentar un plan de trabajo por fases.

**IMPORTANTE:** No avanzar automáticamente a la implementación. La primera entrega debía ser el análisis del producto, observaciones y propuesta de documentación, con aprobación explícita antes de continuar.
