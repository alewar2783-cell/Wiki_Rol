# Guía F0 — Fundaciones

> Objetivo de la fase: el proyecto real de la wiki funcionando en tu PC y publicado en internet,
> con login con Google, base de datos, respaldo cifrado y un robot que revisa cada cambio.
> **DoD (cuándo está terminada):** entras con tu cuenta de Google en la web publicada y ves un panel vacío; el robot de GitHub (CI) da ✅.

## Progreso

| Paso | Qué | Quién | Estado |
|---|---|---|---|
| 1 | Proyecto Next.js + TypeScript, calidad, base de datos local, diseño base, CI | Claude | ✅ |
| 2 | **Login con Google** | Tú creas las credenciales en Google Cloud · Claude escribe el código | ⏳ siguiente |
| 3 | **Supabase en la nube** (base de datos de verdad) | Tú creas la cuenta y el proyecto · Claude conecta | ⏳ |
| 4 | **Publicar en Vercel** | Tú conectas tu GitHub con Vercel · Claude prepara la configuración | ⏳ |
| 5 | **Respaldo diario cifrado** + anti-pausa | Tú generas y guardas la llave · Claude escribe el robot | ⏳ |
| 6 | **Subir una imagen de prueba** (Storage + WebP) | Claude | ⏳ |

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

## Paso 2 — Login con Google (te toca crear las credenciales)

Google necesita saber que nuestra web puede pedirle "¿quién es esta persona?". Para eso se crea un **cliente OAuth** (un permiso con nombre y dirección de vuelta).
Lo hacemos juntos cuando llegues aquí; resumen:

1. Entra en `console.cloud.google.com` con tu cuenta de Google y crea un proyecto llamado `wiki-rol`.
2. *APIs y servicios → Pantalla de consentimiento de OAuth*: tipo **Externo**, nombre "Wiki Rol", tu email.
3. *Credenciales → Crear credenciales → ID de cliente OAuth* → tipo **Aplicación web**.
4. En **URI de redireccionamiento autorizados** añade la dirección que te daré (la de Supabase).
5. Google te mostrará un **ID de cliente** y un **secreto de cliente**. **No me los pegues en el chat**: los guardas tú en el archivo `.env.local` (y más adelante en Supabase), siguiendo las instrucciones del paso.

## Paso 3 — Supabase en la nube

1. Crea una cuenta en `supabase.com` (puedes entrar con GitHub).
2. *New project* → nombre `wiki-rol`, región **São Paulo** (la más cercana a Sudamérica), plan **Free**.
3. Te pedirá una **contraseña de la base de datos**: usa una generada por tu gestor de contraseñas y guárdala ahí.

## Paso 4 — Publicar en Vercel

1. Crea una cuenta en `vercel.com` entrando **con tu GitHub**.
2. *Add New → Project* → importa el repositorio `Wiki_Rol`.
3. Antes de publicar, añadimos juntos las variables de entorno (direcciones y llaves públicas de Supabase).

## Paso 5 — Respaldo cifrado (candado y llave)

1. Instalaremos `age` y generaremos el par de llaves.
2. La **llave privada** va a tu gestor de contraseñas y a una copia en papel. Nunca a GitHub ni al chat.
3. La **llave pública** (el candado) va como secreto del repositorio en GitHub.
