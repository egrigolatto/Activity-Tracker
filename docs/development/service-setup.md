# Configuración de servicios externos — Activity Tracker

> Última actualización: 2026-12-09
> Estado: activo (Fase 2). Cada sección deja las variables que hay que poner en
> `.env.local` (dev) y en Vercel (Settings → Environment Variables, scopes
> Production + Preview).

## Resend (email de recuperación de contraseña — D-09/P-01)

1. Entrar a [console.resend.com](https://console.resend.com) → **Sign up with GitHub** (misma cuenta).
2. Panel → **API Keys** → *Create API Key* → nombre `activity-tracker`, permiso **Sending access** (no hace falta Admin). Copiar la key (`re_...`).
3. (Opcional pero recomendado) **Domains** → *Add Domain* → subir tu dominio (ej. `emanuelgrigolatto.me`) → Resend da registros DNS (SPF `MX`, DKIM `TXT`) → agregarlos en tu proveedor de dominio → esperar estado *Verified*.
4. Variables:

```bash
RESEND_API_KEY=re_xxx...                        # del paso 2
EMAIL_FROM="Activity Tracker <remite@tudominio>" # paso 3; sin dominio propio usar "Activity Tracker <onboarding@resend.dev>"
# EMAIL_ADAPTER=console   # opcional: fuerza modo local sin enviar (se activa solo si falta la API key)
```

Notas:
- Con `RESEND_API_KEY` ausente la app **no falla**: los emails se imprimen en la consola del servidor (modo desarrollo).
- Con el remitente `onboarding@resend.dev` solo podés enviar a tu propia dirección verificada (límite del plan free/testing); con dominio verificado, a cualquiera.
- Free tier: 3.000 emails/mes, 100/día — sobra para el MVP.

## Google OAuth (login con Google — D-24)

1. [console.cloud.google.com](https://console.cloud.google.com) → crear proyecto **activity-tracker**.
2. Menú → **APIs y servicios → Pantalla de consentimiento de OAuth**:
   - Type: **External** → Create.
   - App name: `Activity Tracker`; Support email: el tuyo; scopes: marcar **Email** y **OpenID** (vienen marcadas).
   - Testers: mientras el consent screen esté en *Testing*, **solo** las emails de la lista "Test users" pueden loguearse → agregá la tuya (y las que uses en e2e). Para uso público: **Publish app** (revisa tener la privacy policy/terms URLs que pide Google al publicar).
3. Menú → **APIs y servicios → Credenciales** → *Create credentials* → **OAuth client ID**:
   - Application type: **Web application**.
   - **Authorized JavaScript origins**: `http://localhost:3000`, `https://activity-tracker-delta-sand.vercel.app`.
   - **Authorized redirect URIs**: `http://localhost:3000/api/auth/callback/google` y `https://activity-tracker-delta-sand.vercel.app/api/auth/callback/google`.
   - (Los dominios de preview de Vercel, si querés que funcionen, se agregan con su patrón `https://activity-tracker-git-...vercel.app/api/auth/callback/google` o se prueba solo en producción.)
4. Copiar **Client ID** y **Client secret**. Variables:

```bash
AUTH_GOOGLE_ID=xxxxx.apps.googleusercontent.com
AUTH_GOOGLE_SECRET=GOCSPX-...
```

Notas:
- Auth.js detecta automáticamente esos nombres de variable cuando el provider se llama `google` (convención `AUTH_<PROVIDER>_ID/SECRET`) — no hay que pasarlo a mano en `providers`.
- El flujo completo (botón + adapter + link por email verificado) se implementa en **T2.7**.

## Verificación en Vercel

Después de configurar ambas, subir las 4 variables (Production + Preview) y hacer un deploy: los emails salen por Resend y el botón "Continuar con Google" redirige al consentimiento real.
