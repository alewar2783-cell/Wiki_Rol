# Guía F0 — Fundaciones

> **Histórica (2026-12-19):** guía de la entrega tal como se hizo. Puede no coincidir con el código actual; la fuente de verdad es el código, [STRUCTURE.md](../STRUCTURE.md) y [ROADMAP.md](../ROADMAP.md).

> Objetivo de la fase: el proyecto real de la wiki funcionando **en tu PC**, con login, base de datos,
> diseño base y un robot que revisa cada cambio.
> **DoD (cuándo está terminada):** entras con email y contraseña en tu PC y ves tu panel; el robot de GitHub (CI) da ✅.
>
> **Decisión (2026-10-25):** todo se desarrolla **en local** por ahora. Google Cloud pide un depósito de 50 USD (reembolsable) para activar la cuenta, así que el login con Google, Supabase en la nube, Vercel y los respaldos pasan a la fase **FP — Publicación**, más adelante (ver ROADMAP).

## Progreso

| Paso | Qué | Quién | Estado |
|---|---|---|---|
| 1 | Proyecto Next.js + TypeScript, calidad, base de datos local, diseño base, CI | Claude | ✅ |
| 2 | **Login local con email y contraseña** + cuentas de prueba | Claude | ✅ |
| 3 | **Foto de perfil**: primera subida a Storage, comprimida a WebP | Claude | ✅ |
| — | Login con Google, Supabase en la nube, Vercel, respaldos | Tú + Claude | ⏸ movido a la fase **FP — Publicación** |

---

## Paso 1 — Lo que ya está hecho

| Pieza | Qué es | Dónde |
|---|---|---|
| **Next.js 16** + **React 19** | El marco de la web (como el Ejercicio 3, pero con servidor y rutas) | `src/app/` |
| **TypeScript estricto** | JavaScript con "tipos": avisa de errores antes de ejecutar | `tsconfig.json` |
| **Tailwind 4** + tokens del tema | Estilos con los colores del tema (`bg-wiki-panel`, `text-wiki-accent`…) | `src/styles/theme-tokens.css`, `src/app/globals.css` |
| **Diseño base** | Barra superior, panel lateral, lienzo, Infobox y navegación inferior para móvil | `src/components/shell/`, página `/demo` |
| **Textos en español** | Todos los textos de la interfaz en un solo archivo | `src/i18n/es.ts` |
| **ESLint** + **Prettier** | Revisor de errores + formateador automático | `eslint.config.mjs`, `.prettierrc.json` |
| **Vitest** | Tests de la lógica pura (ya hay 10 para el dado) | `src/engines/dice/` |
| **Supabase local** | La base de datos de la wiki en Docker, con la tabla `profiles` y su seguridad (RLS) | `supabase/` |
| **Tests de seguridad (pgTAP)** | 6 pruebas: "Ana solo ve su perfil", "un anónimo no ve nada"… | `supabase/tests/` |
| **Tipos de la base de datos** | TypeScript conoce las tablas automáticamente | `src/lib/database.types.ts` |
| **CI** | Robot de GitHub que en cada subida comprueba formato, lint, tipos, tests, build y seguridad | `.github/workflows/ci.yml` |
| **Finales de línea** | Se acabaron los avisos "LF will be replaced by CRLF" | `.gitattributes` |

### Comandos del día a día

Docker Desktop tiene que estar abierto. Desde `D:\Ale\Wiki_Rol`:

```bash
pnpm db:start
```

```bash
pnpm dev
```

Abre `http://localhost:3000` (portada) y `http://localhost:3000/demo` (vista previa del diseño).

| Comando | Para qué |
|---|---|
| `pnpm check` | Revisa todo lo que revisa el robot: lint, tipos y tests |
| `pnpm db:test` | Ejecuta los tests de seguridad de la base de datos |
| `pnpm db:reset` | Borra la base de datos local y la reconstruye desde las migraciones |
| `pnpm db:types` | Regenera los tipos después de cambiar una tabla |
| `pnpm format` | Ordena el formato de todo el código |
| `pnpm db:stop` | Apaga la base de datos (libera memoria) |

> Solo puede haber **una** base de datos local encendida a la vez: si arrancas la del Ejercicio 4, apaga primero la de la wiki (y al revés).

---

## Paso 2 — Login local con email y contraseña ✅

Mientras desarrollamos en tu PC se entra con **email y contraseña**. El código de Google ya está escrito y apagado: se activará en la fase de publicación (`NEXT_PUBLIC_AUTH_GOOGLE_ENABLED=true`).

**Cuentas de prueba** (se crean solas con `pnpm db:reset`; solo existen en tu PC):

| Email | Papel previsto | Contraseña |
|---|---|---|
| `gm@wiki.local` | GM / Creador | `wiki-local-1234` |
| `ana@wiki.local` | Jugadora | `wiki-local-1234` |
| `bruno@wiki.local` | Jugador | `wiki-local-1234` |

También puedes pulsar **"¿No tienes cuenta? Crear una"** en la portada y crear otras.

**Qué hace cada pieza:**

| Archivo | Qué hace |
|---|---|
| `src/components/auth/password-auth-form.tsx` | El formulario de Entrar / Crear cuenta, con mensajes de error en español |
| `src/server/actions/auth.ts` | Entrar, crear cuenta y cerrar sesión (y Google, apagado) |
| `src/server/supabase.ts` | El cliente de Supabase del servidor, con la sesión de cada persona |
| `src/proxy.ts` | Renueva la sesión antes de que caduque |
| `src/app/panel/page.tsx` | Tu panel (solo con sesión iniciada) |
| `supabase/seed.sql` | Las cuentas de prueba |

> **Para desarrolladores:** con Cache Components, cualquier código que use la hora actual (`Date.now`) debe ir después de `await connection()`. Por eso `createSupabaseServerClient()` lo llama al principio (ADR-012).

## Paso 3 — Foto de perfil (Storage + WebP) ✅

En **Tu panel** → **Cambiar foto**. Es la primera vez que la wiki guarda archivos:

1. El navegador **reduce** la imagen a 512 px y la **convierte a WebP** (`src/lib/images/`). Una foto de 2,6 MB quedó en 3 KB.
2. La sube al bucket **privado** `avatars`, en la carpeta del usuario (`avatars/{id}/avatar.webp`).
3. Para mostrarla, el servidor pide una **URL firmada** que caduca en 1 hora.

**Seguridad comprobada:** cada usuario solo puede subir y ver su propia carpeta (6 tests pgTAP nuevos), la foto no es accesible por URL pública, y otro usuario no puede pedir una URL firmada de ella.

---

## F0 completa (en local) 🎉

Entras con email y contraseña, ves tu panel con tu foto, la base de datos tiene sus reglas de seguridad probadas (12 tests) y el robot de GitHub revisa cada cambio. Lo siguiente es la **F1 — Mundos, campañas, partidas y personajes**.

---

## Anexo — Login con Google (para la fase FP — Publicación)

Estas instrucciones quedan guardadas para cuando actives Google Cloud.

### 2.0 Costo cero: qué usamos y qué NO tocar

De Google Cloud **solo** usamos la *Plataforma de autenticación de Google* (pantalla de consentimiento + cliente OAuth). Es gratis, no cobra por usuario y **no necesita cuenta de facturación ni tarjeta**.

**No toques** (todo esto puede pedir tarjeta o cobrar):
- El botón/banner **"Prueba gratuita" / "Free trial" de 300 USD** → pide tarjeta. Ignóralo.
- **Facturación** (*Billing*) y "Vincular cuenta de facturación".
- **Identity Platform** (es otro producto de Google, de pago a partir de cierto uso; no es lo que usamos).
- Activar APIs como Maps, Gemini/Vertex AI, Compute Engine…

**Regla:** si en algún momento Google te pide una tarjeta, **para y avísame**: significa que entraste en una sección que no necesitamos. Sin un medio de pago registrado, nadie te puede cobrar nada.

### 2.1 Crear el proyecto en Google Cloud

1. Entra en `https://console.cloud.google.com` con tu cuenta de Google.
2. Arriba a la izquierda, en el selector de proyectos → **Proyecto nuevo** (*New project*).
3. Nombre: `wiki-rol` → **Crear**. Cuando termine, asegúrate de que está **seleccionado** en el selector de arriba.

### 2.2 Pantalla de consentimiento (lo que ves al elegir tu cuenta)

1. Menú ☰ → **APIs y servicios** → **Pantalla de consentimiento de OAuth** (*OAuth consent screen*). Te llevará a la **Plataforma de autenticación de Google** (*Google Auth Platform*) → **Comenzar** (*Get started*).
2. **Información de la app:** nombre `Wiki Rol` y tu email como correo de asistencia.
3. **Público** (*Audience*): **Externo** (*External*).
4. **Información de contacto:** tu email.
5. Acepta la política de datos de Google (esto lo aceptas tú) → **Crear**.

### 2.3 Usuarios de prueba

Mientras la app está "en prueba", **solo pueden entrar las cuentas que añadas aquí** (hasta 100). Para un grupo de amigos es perfecto.

1. En la Plataforma de autenticación → **Público** (*Audience*) → **Usuarios de prueba** (*Test users*) → **Agregar usuarios** (*Add users*).
2. Añade tu Gmail. Más adelante añadirás los Gmail de tus jugadores.

### 2.4 Crear el cliente OAuth

1. En la Plataforma de autenticación → **Clientes** (*Clients*) → **Crear cliente** (*Create client*).
2. Tipo de aplicación: **Aplicación web** (*Web application*). Nombre: `Wiki Rol`.
3. En **URI de redireccionamiento autorizados** (*Authorized redirect URIs*) → **Agregar URI** y pega exactamente:

   ```
   http://127.0.0.1:54321/auth/v1/callback
   ```

   (Es la dirección de tu Supabase local. En el paso 3 añadiremos aquí la de Supabase en la nube.)
4. **Crear**. Aparece una ventana con el **ID de cliente** (*Client ID*) y el **Secreto del cliente** (*Client secret*). **No cierres la ventana todavía**: puede que el secreto no se vuelva a mostrar. Si hay botón **Descargar JSON**, descárgalo como respaldo y guárdalo en tu gestor de contraseñas.

### 2.5 Poner las credenciales en tu PC

**Nunca las pegues en el chat ni en GitHub.** Van en un archivo que Git ignora.

1. Abre el archivo de credenciales locales en VS Code:

   ```bash
   code D:\Ale\Wiki_Rol\supabase\.env.local
   ```

2. Si no existe, créalo copiando `supabase/.env.example`. Pon tus valores, sin comillas ni espacios:

   ```
   SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID=lo-que-te-dio-google.apps.googleusercontent.com
   SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET=el-secreto-que-te-dio-google
   ```

3. Guarda (Ctrl+S) y reinicia la base de datos para que lea los valores nuevos (desde `D:\Ale\Wiki_Rol`):

   ```bash
   pnpm db:stop
   ```

   ```bash
   pnpm db:start
   ```

4. Activa Google: en `supabase/config.toml`, sección `[auth.external.google]`, cambia `enabled = false` por `enabled = true`; y en `.env.local` pon `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED=true`. Después `pnpm db:stop` y `pnpm db:start`.

### 2.6 Probar

1. Con `pnpm dev` corriendo, abre `http://localhost:3000` → **Entrar con Google**.
2. Elige tu cuenta. Google puede avisar "Google no verificó esta app": es normal en modo prueba → **Continuar**.
3. Debes llegar a **Tu panel** con tu nombre, tu foto y tu email. **Cerrar sesión** te devuelve a la portada.

Si algo falla: copia el texto del error (sin claves) y me lo pasas.

### Supabase en la nube (FP)

1. Crea una cuenta en `supabase.com` (puedes entrar con GitHub).
2. *New project* → nombre `wiki-rol`, región **São Paulo** (la más cercana a Sudamérica), plan **Free**.
3. Te pedirá una **contraseña de la base de datos**: usa una generada por tu gestor de contraseñas y guárdala ahí.

### Publicar en Vercel (FP)

1. Crea una cuenta en `vercel.com` entrando **con tu GitHub**.
2. *Add New → Project* → importa el repositorio `Wiki_Rol`.
3. Antes de publicar, añadimos juntos las variables de entorno (direcciones y llaves públicas de Supabase).

### Respaldo cifrado — candado y llave (FP)

1. Instalaremos `age` y generaremos el par de llaves.
2. La **llave privada** va a tu gestor de contraseñas y a una copia en papel. Nunca a GitHub ni al chat.
3. La **llave pública** (el candado) va como secreto del repositorio en GitHub.
