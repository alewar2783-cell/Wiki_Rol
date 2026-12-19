# Guía FP — Publicar la wiki

> **Estado (2026-12-19): hecho, salvo el paso 7 (sin comprobar).** La web está publicada en Vercel, la base está en Supabase (São Paulo) y el respaldo diario funciona desde el 2026-12-19. Esta guía queda como **referencia** para rehacerlo o para una instalación nueva. El respaldo ya se abrió con la llave real (2026-12-19). Pendiente: la prueba final del paso 7, confirmar que la app de Google no esté «En prueba» y a qué base apuntan las vistas previas de Vercel.

> Objetivo (ROADMAP FP): que tus jugadores entren desde su móvil a la web publicada y vean lo que les corresponde.
> **Costo cero:** todo es gratis (Supabase Free, Vercel Hobby, GitHub Actions, Google Auth Platform). Si en algún
> paso alguien te pide una **tarjeta**, para y avísame: significa que entraste en algo que no necesitamos.

## Las tres piezas

```
 Tus jugadores (móvil / PC)
          │
          ▼
  ┌───────────────┐   lee y guarda   ┌──────────────────────┐
  │    Vercel     │ ───────────────► │  Supabase (la nube)  │
  │  (la web)     │                  │  base de datos,      │
  └───────────────┘                  │  fotos y login       │
                                     └──────────┬───────────┘
                                                │ "¿quién eres?"
                                                ▼
                                     ┌──────────────────────┐
                                     │  Google (login)      │
                                     └──────────────────────┘
          + GitHub Actions: cada noche copia la base de datos y la cierra con candado (respaldo).
```

- **Vercel** sirve la web: cada vez que algo llega a `main` en GitHub, Vercel la vuelve a publicar sola.
- **Supabase en la nube** es la misma base de datos que usas en tu PC, pero en internet (servidor de **São Paulo**).
  Las migraciones son las mismas, así que las reglas de secretos (RLS) son las mismas.
- **Google**: en la web publicada **solo se entra con Google**. Crear cuenta con email está apagado.

## Decisiones

- **Solo Google** (2026-10-31). El formulario de email y contraseña se oculta con
  `NEXT_PUBLIC_AUTH_PASSWORD_ENABLED=false` y, sobre todo, se apaga en el panel de Supabase (paso 3), que es quien de
  verdad lo impide. Cualquiera con una cuenta de Google *puede* entrar, pero sin una invitación tuya solo ve su panel
  vacío: no ve ningún mundo.
- **Región São Paulo**: la más cercana a Argentina.
- **Las invitaciones sobreviven al login**: si un jugador abre `/unirse/CODIGO` sin haber entrado, después de pasar por
  Google vuelve a la invitación (no a su panel).
- **Sin cuentas de prueba**: `seed.sql` (gm@, ana@… y el mundo demo) solo existe en tu PC; `db push` no lo sube.

## Pasos

| Paso | Qué | Quién | Estado |
|---|---|---|---|
| 1 | Cuenta y proyecto de Supabase | Tú | ✅ |
| 2 | Subir la base de datos (migraciones) | Tú + Claude | ✅ |
| 3 | Login en Supabase: Google sí, email no | Tú | ✅ |
| 4 | Google Cloud: aceptar la nueva dirección | Tú | ✅ |
| 5 | Cuenta de Vercel y primera publicación | Tú + Claude | ✅ |
| 6 | Respaldo diario con candado | Tú + Claude | ✅ |
| 7 | Prueba final desde el móvil (DoD) | Tú + Claude | sin comprobar |

Las **claves secretas** (contraseña de la base de datos, secreto de Google, llave privada del respaldo) las escribes
**tú** directamente en cada web. Nunca en el chat ni en GitHub.

### 1. Supabase: cuenta y proyecto

1. Entra en `https://supabase.com` → **Start your project** → **Continue with GitHub**.
2. Si te pide crear una organización: nombre el que quieras, tipo **Personal**, plan **Free**.
3. **New project**:
   - Name: `wiki-rol`
   - Database Password: pulsa **Generate a password** y guárdala en tu gestor de contraseñas (la usarás en el paso 2).
   - Region: **South America (São Paulo)**
   - Plan: **Free**
4. Espera un par de minutos a que diga que el proyecto está listo.
5. Apunta la **referencia del proyecto**: son las letras raras de la dirección,
   `https://supabase.com/dashboard/project/ESTA-PARTE`. Esa referencia no es secreta: me la puedes pasar.

### 2. Subir la base de datos

En la terminal, dentro de la carpeta del proyecto:

```bash
pnpm exec supabase login
```

Se abre el navegador: acepta. (Es tu sesión; la haces tú.)

```bash
pnpm exec supabase link --project-ref TU-REFERENCIA
```

Te pide la **contraseña de la base de datos** del paso 1: pégala (no se ve mientras escribes, es normal).

```bash
pnpm exec supabase db push
```

Te muestra la lista de migraciones y pregunta si las aplica: **Y**. Al terminar, avísame y compruebo que están todas.

### 3. Login en Supabase: Google sí, email no

En el panel de Supabase, menú **Authentication**:

1. **Sign In / Providers** → **Email** → apaga **Enable Email provider** → **Save**.
   Deja encendido **Allow new users to sign up** (si no, tus jugadores no podrían entrar la primera vez con Google).
2. **Sign In / Providers** → **Google** → enciéndelo y pega el **Client ID** y el **Client Secret**. Son los mismos que
   pusiste en `supabase/.env.local` cuando configuraste Google en tu PC → **Save**.
3. En esa misma pantalla de Google aparece una **Callback URL**: `https://TU-REFERENCIA.supabase.co/auth/v1/callback`.
   Cópiala para el paso 4.
4. **URL Configuration**: lo completamos en el paso 5, cuando Vercel te dé la dirección de la web.

### 4. Google Cloud: aceptar la nueva dirección

1. `https://console.cloud.google.com` → tu proyecto → **Google Auth Platform** → **Clientes** → tu cliente web.
2. **URIs de redireccionamiento autorizados** → **Agregar URI** → pega la Callback URL del paso 3.
   Deja también la de tu PC (`http://127.0.0.1:54321/auth/v1/callback`) para seguir probando en local → **Guardar**.
3. **Público** (*Audience*): mientras la app esté **En prueba**, solo pueden entrar los emails que añadas como
   *usuarios de prueba* (hasta 100). Tienes dos opciones:
   - añadir ahí el Gmail de cada jugador, o
   - pulsar **Publicar app**: como solo pedimos nombre, foto y email, Google no exige verificación ni cobra nada.

### 5. Vercel: la web

1. Entra en `https://vercel.com` → **Sign Up** → plan **Hobby** → **Continue with GitHub**.
2. **Add New… → Project** → importa `Wiki_Rol` (si no aparece, **Adjust GitHub App Permissions** y dale acceso a
   ese repositorio).
3. Antes de pulsar **Deploy**, abre **Environment Variables** y añade:

   | Nombre | Valor |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | `https://TU-REFERENCIA.supabase.co` |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase → **Project Settings → API Keys** → la **Publishable key** (`sb_publishable_…`). Es pública, no es la secreta. |
   | `NEXT_PUBLIC_SITE_URL` | `https://wiki-rol.vercel.app` (o la dirección que te muestre Vercel; ver punto 5) |
   | `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED` | `true` |
   | `NEXT_PUBLIC_AUTH_PASSWORD_ENABLED` | `false` |

   **Nunca** pongas aquí la *secret key* de Supabase: la web no la necesita.
4. **Deploy**. Tarda unos minutos.
5. Al terminar, Vercel te muestra la dirección (algo como `https://wiki-rol.vercel.app` o `https://wiki-rol-xxxx.vercel.app`).
   Si no es la que pusiste en `NEXT_PUBLIC_SITE_URL`, corrígela en **Settings → Environment Variables** y en
   **Deployments → ⋯ → Redeploy**.
6. Vuelve a Supabase → **Authentication → URL Configuration**:
   - **Site URL**: tu dirección de Vercel.
   - **Redirect URLs** → **Add URL**: `https://TU-DIRECCION.vercel.app/auth/callback**` (con los dos asteriscos al
     final: permiten volver a la invitación).

### 6. Respaldo diario con candado

El robot `.github/workflows/respaldo.yml` ya está escrito: cada noche (03:17) copia la base de datos, la cierra con el
candado y la guarda **30 días** en GitHub. Al conectarse cada día, además evita que Supabase pause el proyecto gratuito
(lo pausa tras 7 días sin uso). Solo falta darle dos datos.

**El candado y la llave** (en PowerShell, no dentro del proyecto):

```bash
winget install FiloSottile.age
```

Cierra y vuelve a abrir la terminal. Luego:

```bash
age-keygen -o "$HOME\Documents\wiki-rol-llave-privada.txt"
```

- Muestra `Public key: age1pq1…` (larguísimo, unos 2 000 caracteres): ese es el **candado**. No es secreto. Para volver a
  verlo: `age-keygen -y "$HOME\Documents\wiki-rol-llave-privada.txt"`. Para abrir las copias hace falta `age` 1.3 o más nuevo.
- El archivo es la **llave privada**: guarda su contenido en tu gestor de contraseñas y en una copia en papel. Sin ella
  los respaldos no se pueden abrir. **Nunca** al chat ni a GitHub.

**Los dos secretos en GitHub**: el repositorio → **Settings → Secrets and variables → Actions → New repository secret**:

| Nombre | Valor |
|---|---|
| `AGE_RECIPIENT` | el candado (`age1pq1…`), entero y en una sola línea (si queda un espacio o un salto de línea invisible, el robot lo quita) |
| `SUPABASE_DB_URL` | Supabase → botón **Connect** (arriba) → **Session pooler** → la dirección `postgresql://postgres.TU-REFERENCIA:[YOUR-PASSWORD]@…pooler.supabase.com:5432/postgres`, cambiando `[YOUR-PASSWORD]` por la contraseña del paso 1 |

Usa la del **Session pooler**, no la *Direct connection*: los robots de GitHub no llegan a la directa (es IPv6).

**Probarlo:** **Actions → Respaldo diario → Run workflow**. En un par de minutos debe salir ✅ y, abajo, un archivo
`wiki-rol-AAAA-MM-DD.tar.gz.age`.

Si falta alguno de los dos secretos, el robot sale en **rojo** (❌) y GitHub te manda un email: ya no "pasa" en verde sin copiar nada.

**Abrir un respaldo** (solo si algún día lo necesitas): descárgalo, descomprime el `.zip` que da GitHub y:

```bash
age -d -i "$HOME\Documents\wiki-rol-llave-privada.txt" -o respaldo.tar.gz wiki-rol-AAAA-MM-DD.tar.gz.age
```

Dentro hay `roles.sql`, `esquema.sql` y `datos.sql`. Para restaurarlos en un proyecto nuevo, seguí la [guía F12c](F12c-restaurar.md) (BAK-03).

### 7. Prueba final (DoD)

1. Desde tu PC, abre la web publicada → **Entrar con Google** → llegas a tu panel.
2. Crea tu mundo, una campaña y una partida, y genera una invitación.
3. Un jugador abre la invitación **desde su móvil** → **Entrar con Google** → vuelve a la invitación → se une.
4. Comprueba que ve lo público y **no** ve tus secretos (el panel "Trasfondo oscuro" de un NPC, por ejemplo).

**DoD:** tus jugadores entran desde su móvil a la web publicada y ven lo que les corresponde.

## Lo que queda para más adelante

- Respaldo **al terminar cada sesión** de juego, botón **"Respaldar ahora"** (BAK-01) y panel **Respaldos** (BAK-04):
  hoy el respaldo es diario y se lanza a mano desde GitHub (Actions → Respaldo diario → Run workflow).
- Los **archivos de Storage** no entran en el respaldo diario: se bajan con el ZIP del mundo (Ajustes → Respaldo).
- Dominio propio (`wikirol.com`, por ejemplo): cuesta dinero, así que no por ahora.
