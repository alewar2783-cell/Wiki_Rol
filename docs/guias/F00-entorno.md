# Guía F00 — Preparar tu PC

> **Histórica (2026-12-19):** guía de la entrega tal como se hizo. Puede no coincidir con el código actual; la fuente de verdad es el código, [STRUCTURE.md](../STRUCTURE.md) y [ROADMAP.md](../ROADMAP.md).

> Objetivo de la fase: tener todas las herramientas instaladas, guardar el proyecto en GitHub y hacer el primer ejercicio.
> Ve paso a paso. Al terminar cada paso, cuéntame qué salió (o pega el error si algo falló).

## Estado de tu PC (revisado el 2026-10-19)

| Herramienta | Para qué sirve | Estado |
|---|---|---|
| Git 2.55 | Guardar el historial de cambios del código | ✅ Instalado y configurado (Alejo Warner) |
| Node.js 24 (LTS) | Ejecutar JavaScript fuera del navegador | ✅ Instalado |
| VS Code 1.139 | Editor de código | ✅ Instalado, con extensiones ESLint, Prettier, Tailwind y español |
| Virtualización | Necesaria para Docker | ✅ Activada en la BIOS |
| pnpm 12.14 | Instalar librerías (como npm, pero más rápido y ordenado) | ✅ Instalado |
| WSL 2 | Un Linux pequeño dentro de Windows; Docker lo necesita | ✅ Instalado |
| Docker Desktop 4.95 (motor 29.8) | Corre "contenedores": aquí, la base de datos Supabase en tu PC | ✅ Instalado, `hello-world` funciona (8 GB de RAM asignados) |
| Supabase CLI | Controla Supabase desde la terminal | ⏭ Se instala dentro del proyecto en F0 (no hace falta ahora) |

---

## ¿Qué es la terminal?

Es una ventana donde le das órdenes al PC escribiendo en vez de hacer clic. Cada orden es un **comando**: escribes, pulsas Enter y el PC responde.
En Windows usaremos **PowerShell**. Para abrirla: tecla Windows → escribe `PowerShell` → Enter.
En esta app también tienes un panel de **Terminal**, y VS Code trae la suya (menú *Terminal → New Terminal*).

---

## Paso 1 — Instalar pnpm

**Qué es:** las apps modernas usan cientos de "librerías" (código que escribieron otros: el editor de texto, los mapas…). `pnpm` las descarga y las ordena. Viene a ser el intendente que trae el equipo a la aventura.

```bash
npm install -g pnpm
```

`npm` ya vino con Node.js; le pedimos que instale `pnpm` de forma global (`-g` = para todo el PC).

**Comprobar:** cierra y vuelve a abrir la terminal, y escribe:

```bash
pnpm --version
```

Debe responder un número (por ejemplo `10.x.x`).

---

## Paso 2 — Instalar WSL 2 y Docker Desktop

**Qué es Docker:** en vez de instalar la base de datos directamente en Windows, Docker la mete en una "caja" (contenedor) con todo lo que necesita. Se enciende y se apaga sin ensuciar tu PC. Supabase local son varias cajas de esas.

### 2a. WSL (requiere PowerShell **como administrador**)

Tecla Windows → escribe `PowerShell` → clic derecho → **Ejecutar como administrador**. Ahí:

```bash
wsl --install
```

Al terminar, **reinicia el PC**. Tras reiniciar puede abrirse una ventana de Ubuntu pidiendo un usuario y contraseña de Linux: elige unos simples (son solo de ese Linux, no de ninguna web).

### 2b. Docker Desktop (PowerShell normal)

```bash
winget install -e --id Docker.DockerDesktop
```

Después abre **Docker Desktop** desde el menú Inicio, acepta sus condiciones (eso lo haces tú) y puedes saltar el inicio de sesión ("Continue without signing in").

**Comprobar:**

```bash
docker run hello-world
```

Debe aparecer un texto que empieza con *"Hello from Docker!"*.

> Docker Desktop consume memoria mientras está abierto. Ciérralo cuando no estés programando.

---

## Paso 3 — Extensiones de VS Code

**Qué son:** complementos que hacen a VS Code más listo: marcan errores al escribir (ESLint), ordenan el código solo (Prettier) y autocompletan estilos (Tailwind).

```bash
code --install-extension dbaeumer.vscode-eslint
```

```bash
code --install-extension esbenp.prettier-vscode
```

```bash
code --install-extension bradlc.vscode-tailwindcss
```

Opcional, para tener VS Code en español:

```bash
code --install-extension MS-CEINTL.vscode-language-pack-es
```

---

## Paso 4 — Tu primer commit y subir el proyecto a GitHub

**Qué es Git:** un diario de campaña del código. Cada **commit** es una entrada: una "foto" de cómo estaban los archivos, con un mensaje que explica qué cambió. Si algo se rompe, puedes volver a cualquier foto anterior.
**Qué es GitHub:** la biblioteca en internet donde se guarda ese diario (copia de seguridad, y desde ahí Vercel publicará la web).

### 4a. Crear el repositorio local ✅ (hecho: primer commit `docs: add initial project documentation`)

Abre la carpeta del proyecto en la terminal:

```bash
cd D:\Ale\Wiki_Rol
```

Dile a Git que empiece a vigilar esta carpeta (se hace una sola vez):

```bash
git init -b main
```

Mira qué archivos ve Git (aparecerán en rojo: aún no están guardados):

```bash
git status
```

Prepara todos los archivos para la foto:

```bash
git add .
```

Saca la foto con un mensaje:

```bash
git commit -m "docs: add initial project documentation"
```

### 4b. Crear el repositorio en GitHub

1. Entra en github.com → botón **New** (o el **+** arriba a la derecha → *New repository*).
2. Nombre: `wiki-rol` · Visibilidad: **Private** · **No** marques "Add a README" (ya tenemos uno).
3. Pulsa **Create repository**. GitHub te mostrará una dirección como `https://github.com/TU-USUARIO/wiki-rol.git`.

### 4c. Conectar y subir

Cambia `TU-USUARIO` por tu usuario de GitHub:

```bash
git remote add origin https://github.com/TU-USUARIO/wiki-rol.git
```

```bash
git push -u origin main
```

La primera vez se abrirá una ventana para iniciar sesión en GitHub: eso lo haces tú en el navegador.

**Comprobar:** recarga la página del repositorio en GitHub: deben aparecer el `README.md` y la carpeta `docs`.

---

## Paso 5 — Ejercicio 1: la ficha de tu personaje en HTML

**Qué aprendes:** HTML es el esqueleto de toda página web (títulos, párrafos, tablas) y CSS su aspecto (colores, bordes, fuentes). Todo lo que hagamos en la wiki termina siendo HTML + CSS.

Este ejercicio va en la carpeta `practica/01-ficha-html/` del repositorio (separada del código de la app, pero guardada en Git para que quede tu progreso).
Cuando llegues a este paso, avísame y lo hacemos juntos: te explico cada etiqueta y tú escribes la ficha de un personaje inventado, con una Infobox a la derecha estilo wiki.

---

## Al terminar la F00

- [x] `pnpm --version` responde un número
- [x] `docker run hello-world` dice "Hello from Docker!"
- [x] Las 3 extensiones aparecen en VS Code (icono de cuadraditos en la barra izquierda)
- [x] El repositorio en GitHub muestra los documentos (`alewar2783-cell/Wiki_Rol`)
- [x] Ejercicio 1: ficha en HTML/CSS (`practica/01-ficha-html/`)
- [x] Ejercicio 2: tirador de dados en JavaScript, con d6, d14, modificador y ventaja (`practica/02-dado-js/`)
- [x] Ejercicio 3: el dado como componentes de React con Vite (`practica/03-dado-react/`)
- [x] Ejercicio 4: Supabase en tu PC (Docker), tabla `personajes` con RLS y página React que la lee (`practica/04-supabase/`)

### Cómo arrancar el Ejercicio 3

Es un proyecto "de verdad": tiene librerías que hay que descargar y un servidor que lo muestra mientras programas.

```bash
cd D:\Ale\Wiki_Rol\practica\03-dado-react
```

Descarga las librerías (solo la primera vez; quedan en la carpeta `node_modules`, que Git ignora):

```bash
pnpm install
```

Arranca el servidor de desarrollo:

```bash
pnpm dev
```

Abre en el navegador la dirección que aparece (`http://localhost:5173`). Si cambias un archivo y guardas, la página se actualiza sola. Para apagar el servidor: **Ctrl+C** en la terminal.

### Cómo arrancar el Ejercicio 4

Necesita **Docker Desktop abierto** (la base de datos corre dentro de Docker).

```bash
cd D:\Ale\Wiki_Rol\practica\04-supabase
```

Solo la primera vez: descargar las librerías y crear tu archivo de configuración local.

```bash
pnpm install
```

```bash
copy .env.example .env.local
```

Encender la base de datos (la primera vez descarga varias "cajas" de Docker y tarda unos minutos):

```bash
pnpm db:start
```

Ese comando muestra una lista de datos. Copia el valor de `PUBLISHABLE_KEY` dentro de `.env.local` (si no lo ves, `pnpm db:status` lo muestra otra vez). Después arranca la página:

```bash
pnpm dev
```

Y abre `http://localhost:5174`.

**Para explorar:** `http://127.0.0.1:54323` abre **Supabase Studio**, un panel para ver y editar la base de datos con el ratón. En *Table Editor → personajes* puedes añadir un personaje, recargar la página y verlo aparecer.

**Para apagar:** Ctrl+C detiene la página; la base de datos se apaga con:

```bash
pnpm db:stop
```

Con esto, **la F00 está completa**. La siguiente fase es la **F0 — Fundaciones**: el proyecto real de la wiki.
