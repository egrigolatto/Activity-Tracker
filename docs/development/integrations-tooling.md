# Mapa de integraciones: GitHub, Vercel y Neon desde la terminal — y por qué

> Última actualización: 2026-12-12
> Estado: Aprobado (a pedido del usuario, para aprender a operar estas APIs por su cuenta)
> Este doc describe cómo el asistente se comunicó con cada servicio durante las
> Fases 1–2: qué credencial usa, dónde está guardada, qué endpoints llamó y con
> qué objetivo. Todo es replicable desde tu terminal.

## Regla de oro antes de nada

Tres planos distintos, no mezclarlos:

| Plano | Qué es | Ejemplo en este proyecto |
| --- | --- | --- |
| **Control** (API REST/CLI) | administrar recursos (repos, proyectos, ramas, envs, deploys) | `gh api`, Vercel `api.vercel.com`, `neon project list` |
| **Datos** (conexión al runtime) | leer/escribir lo que vive DENTRO del recurso | `psql`/drizzle contra la URL de Neon; `git push` contra GitHub |
| **Aplicación** | lo que hace tu app en producción | tu login consultando Neon con `DATABASE_URL` |

---

## GitHub

### Credenciales (dos, conviviendo)

1. **SSH** — lo usa `git push/pull`. Clave en `~/.ssh/`, el remoto es `git@github.com:egrigolatto/Activity-Tracker.git`. No participa en API.
2. **`gh` CLI** (GitHub CLI) — OAuth. `gh auth login -p ssh -h github.com -w` abre el navegador; el token (`gho_…`) queda en el **keyring** del sistema. Scopes actuales: `repo`, `read:org`, `gist`, `admin:public_key`.

### Cómo se consulta/actúa

```bash
gh auth status                                  # ¿qué sesión hay?
gh pr create --base main --head develop --title "..." --body "..."
gh pr checks 1 --watch                          # CI de un PR
gh pr merge 1 --merge
gh run list --branch develop --json status,conclusion
gh run watch <runId> --exit-status              # espera verde/rojo
gh run view <runId> --log-failed                # logs del fallo
```

### REST API cruda (sin `gh`, para aprender)

```bash
TOKEN=$(gh auth token)                          # saca el gho_... del keyring
curl -s https://api.github.com/repos/egrigolatto/Activity-Tracker \
  -H "Authorization: Bearer $TOKEN" -H "Accept: application/vnd.github+json"
```

Repos **públicos**: alcanza `curl` sin token (rate limit 60/h por IP). De uso en este proyecto:

- `GET /repos/{owner}/{repo}/commits/{sha}/statuses` → fue lo que reveló el status "Vercel success" del merge (diagnóstico del deploy).
- `GET /repos/.../commits/{sha}/check-runs` → checks de GitHub Actions.
- `POST /repos/.../pulls` + `/merge` → lo que `gh pr create/merge` hace por debajo.

### Lo que se usó para qué (histórico real)

- **PR #1 y merge de cierre de fases** → `gh pr create`, `gh pr checks`, `gh pr merge`.
- **Verificación de CI** → `gh run list/watch --exit-status` (exit code 0 = verde).
- **Diagnóstico Vercel↔GitHub** → `GET .../commits/{sha}/statuses` vía `gh api`.

---

## Vercel

### Credenciales

- **CLI**: `vercel login` → flujo de dispositivo (código de 8 chars + navegador; el mismo patrón que GitHub/Nebolt). El token (`vca_…`, OAuth con `refreshToken`/`expiresAt`) queda en `~/.local/share/com.vercel.cli/auth.json`. **Ojo**: expira; si la API responde `invalidToken`, el CLI lo refresca solo con cualquier comando (ej. `vercel whoami`) y reescribe ese archivo — así lo recuperamos ese día.
- Alternativa para scripts: **API Key personal** (dashboard → Account → Settings → API Tokens) con `Bearer`; revocable. El MCP de Neon mintió una de cuenta completa (`napi_…`) por ese camino; una de Vercel sería igual.

### API REST cruda (la usamos enterita)

```bash
TOKEN=$(node -e "console.log(JSON.parse(require('fs').readFileSync(process.env.HOME+'/.local/share/com.vercel.cli/auth.json','utf8')).token)")
TEAM="teamId=emanuels-projects-6e227b0d"
curl -s "https://api.vercel.com/v9/projects/activity-tracker?$TEAM" -H "Authorization: Bearer $TOKEN"
```

| Operación | Endpoint | Cuándo la usamos |
| --- | --- | --- |
| Ver proyecto (framework, vcs, `ssoProtection`) | `GET /v9/projects/{name}` | detectar `framework: null` del proyecto corrupto |
| Crear/borrar proyecto | `POST /v9/projects` / `DELETE /v9/projects/{name}?confirmation={name}` | re-creación tras el 404 perpetuo |
| Cambiar config | `PATCH /v9/projects/{name}` (`{"framework":"nextjs"}`, `{"ssoProtection":null,"productionBranch":"main"}`) | fijar protección y rama de producción |
| Listar/crear/borrar envs | `GET/POST /v9|v10/projects/{id}/env` + `DELETE .../env/{id}` | migrar `DATABASE_URL`/`AUTH_SECRET`/Google/Resend sin pasar valores por chat (se leían de `.env.local` con node) |
| Deploy nuevo | `vercel deploy --prod --yes` (alias automático) | cada cierre de fase |
| Listar deploys / estado | `GET /v6/deployments`, `vercel ls` | descubrir que el alias apuntaba a un deploy viejo |
| Alias por deploy | `GET /v9/projects/{id}/alias` | (intentado; la fuente confiable fue `project.productionDeployment`) |
| Logs runtime | `vercel logs --project X --since 15m` (JSON; **solo** warnings/errores; `--follow` está deprecado) | cazar el `invalid_client` de Google y ver que el 307 del proxy NO se loguea |

Comandos CLI usados: `vercel whoami / ls / inspect --logs / project ls / deploy --prod / redeploy / logs`.

### Conceptos clave que dolieron (y su API)

- **Deploy ≠ dominio**: cada deploy tiene URL con hash; el dominio de producción es un **alias** apuntando a uno. `vercel deploy` re-aliasa.
- **Envs cambian recién en el próximo deploy** (por eso el secreto correcto tardó en "entrar").
- **Deployments pueden salir de Git integration o de CLI** (`source`); los dos generan producción.

---

## Neon

### Dos planos bien distintos

1. **Control plano** (administrar proyectos/ramas):
   - `neon login` (OAuth navegador, credenciales en `~/.config/neon/credentials.json`).
   - CLI usado: `neon --version`, `login`, `project list/update` (con `--org-id`, `--name` → renombró `activity-tracker`), `branch list` (reveló que solo existía `production`), `link` (escribe `.neon` con orgId/projectId/branch — por eso está en `.gitignore`).
   - MCP (`mcp.neon.tech`): 143 tools para el agente (listar proyectos, ramificar, etc.) con API key `napi_…` **de cuenta completa** — se agregó en la sesión de setup; revocable con `neon api-keys revoke <id>`.
2. **Data plano** (SQL de verdad): **no es una API REST** — es PostgreSQL sobre WebSockets con `@neondatabase/serverless` y la **pooled** `DATABASE_URL`. Es lo que usa la app, Drizzle y nuestros scripts:

```bash
node -e "process.loadEnvFile('.env.local');
const { Pool } = require('@neondatabase/serverless');
(async () => { const p = new Pool({ connectionString: process.env.DATABASE_URL });
  console.table((await p.query('SELECT email, session_version FROM users')).rows);
  await p.end(); })();"
```

Con esto verificamos: migraciones aplicadas, `users/accounts` creados por Google, `access_token` fresco (que probó que el OAuth de producción andaba aunque el navegador rebotara), y los `session_version`.

- **Pooled vs directo**: pooler (`ep-…-pooler`) para tráfico de app; directa (`ep-…`) para diagnóstico/sesiones largas (D-27).
- **Ramificación**: `neon checkout dev-x --create` (escribe `.neon` + trae envs de ESA rama). Todavía no lo usamos (D-25: una sola rama hasta datos reales).

---

## Patrón reutilizable que se formó

Cuando la app "no anda pero no hay errores", el método que funcionó tres veces seguidas:

1. **Probar el plano de datos** desde afuera (SQL: ¿se creó el usuario? → el callback anduvo).
2. **Fabricar la credencial legítima** (JWE firmado con el `AUTH_SECRET` de producción) y golpear endpoints uno por uno (`/api/auth/session` → 200; `/account` → 307 → el bug era del proxy, no de Google).
3. **Buscar huellas con reloj**: `expires_at` del token de Google = minuto exacto del intento; timestamps de logs vs `createdAt` de deploys.

## Seguridad: reglas que sostuvieron todo esto

- Ningún secreto transitó por el chat: envs se migraron `.env.local` → API → Vercel, y las salidas siempre se enmascararon (`***`).
- Credenciales CLI en el home del usuario (`~/.config`, keyring), nunca en el repo; `.neon` y `.env*` gitignored.
- Tokens con alcance: preferir API keys de "Sending access" (Resend) y scopes de proyecto (MCP) sobre llaves de cuenta; `neon api-keys revoke` existe para el del MCP si molesta.
