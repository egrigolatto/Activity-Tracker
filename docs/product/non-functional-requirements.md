# Requisitos no funcionales — Activity Tracker

> Última actualización: 2026-12-08
> Estado: Aprobado

## Requisitos

| ID | Requisito | Categoría | Estado |
| --- | --- | --- | --- |
| RNF-01 | Contraseñas almacenadas con hash argon2id (D-16); nunca en texto plano ni en logs. | Seguridad | Confirmado |
| RNF-02 | Autorización aplicada en toda query y server action: filtro por usuario dueño + verificación de pertenencia en cada operación sobre recursos. | Seguridad | Confirmado |
| RNF-03 | Rate limiting en endpoints de autenticación (login, registro, reset) para mitigar fuerza bruta. | Seguridad | Propuesto (derivado de "seguridad de autenticación", source-brief §7) |
| RNF-04 | Validación de toda entrada con esquemas Zod compartidos entre cliente y servidor; el servidor nunca confía en datos del cliente. | Seguridad / Calidad | Confirmado |
| RNF-05 | Persistencia relacional en PostgreSQL con transacciones donde la integridad lo exija (creación de sesión + intervalos, reconciliación). | Confiabilidad | Confirmado |
| RNF-06 | Ningún secreto en el repositorio; toda configuración sensible vía variables de entorno (`.env.local`, entorno de Vercel). | Configuración | Confirmado |
| RNF-07 | Diseño responsive: las pantallas principales (dashboard, detalle, temporizador, auth) usables de forma cómoda en móvil y escritorio. | Usabilidad | Confirmado |
| RNF-08 | TypeScript en modo estricto, ESLint + Prettier, código modular por capas (UI / acciones de servidor / dominio puro / datos). | Mantenibilidad | Confirmado |
| RNF-09 | Suite automatizada: Vitest para lógica de dominio y validaciones, Playwright para flujos e2e críticos; ejecutables en CI en cada push/PR. | Calidad | Confirmado |
| RNF-10 | Documentación técnica en español (nombres técnicos en inglés) coherente con el código; desviaciones registradas en docs/decisions.md. | Documentación | Confirmado |
| RNF-11 | Todas las fechas se almacenan en UTC; la presentación usa la zona horaria del navegador. La sesión se atribuye a la fecha de `started_at`. | Correctitud | Confirmado (RN-D3) |
| RNF-12 | Ningún valor derivado (días sin actividad, última actividad, tiempo total) se almacena en la base de datos; se calcula en consulta. | Correctitud / Simplicidad | Confirmado (source-brief §5) |
| RNF-13 | El dashboard debe renderizar con cientos de actividades y miles de sesiones sin degradación perceptible (< 1 s percibido en uso personal). | Rendimiento | Propuesto (escala esperada: decenas de usuarios) |
| RNF-14 | Accesibilidad básica: estructura semántica, navegación por teclado en formularios y etiquetado correcto. | Accesibilidad | Propuesto (derivado de "buena experiencia de usuario") |
| RNF-15 | El temporizador no puede depender exclusivamente de `setInterval` ni de estado en memoria: su fuente de verdad son timestamps persistentes. | Correctitud | Confirmado (source-brief §5) |

## Criterios de verificación

- **RNF-01/02/04**: pruebas automatizadas de autorización cruzada (U1 intenta leer/editar recursos de U2 → 404, nunca 403, según RF-05) incluidas en la suite e2e; verificación del algoritmo argon2id en la configuración de Auth.js.
- **RNF-05**: la creación de una sesión con su primer intervalo ocurre en una sola transacción (verificable en test de integración).
- **RNF-06**: `git ls-files | grep -i secret` vacío; checklist de variables documentado en README (Fase 1).
- **RNF-09**: CI falla si tests unitarios o e2e fallan; la lógica de cálculo de tiempo (dominio puro) tiene cobertura de ramas del 100 % (ver testing-strategy.md).
- **RNF-12/15**: revisión del esquema de base de datos: sin columnas `totalTime`, `lastActivityAt` ni similares.
- **RNF-07**: pruebas e2e Playwright ejecutadas también en viewport móvil para dashboard y temporizador.

## Dependencias entre requisitos no funcionales y fases

| Requisito | Se materializa en |
| --- | --- |
| RNF-01…04, RNF-06 | Fase 2 (autenticación) |
| RNF-08 | Fase 1 (bootstrap: tsconfig estricto, lint, estructura) |
| RNF-05, RNF-11, RNF-12, RNF-15 | Fases 1 (esquema) y 5 (temporizador) |
| RNF-07, RNF-14 | Fases 3–6 (UI) |
| RNF-09 | Continuo desde Fase 1; e2e completos en Fase 7 |
| RNF-13 | Verificación en Fase 7 |
