# LEARNING — Aprender mientras construimos

> Empiezas sin experiencia en programación y quieres aprender (A-02). Este documento explica cómo vamos a trabajar,
> qué piezas tiene el proyecto y qué aprender en cada fase del [ROADMAP](ROADMAP.md).

---

## 1. Cómo trabajamos juntos

Para cada tarea seguimos el mismo ciclo:

1. **Qué y por qué.** Antes de tocar código te explico qué vamos a hacer, qué archivos cambian y qué concepto nuevo aparece.
2. **Código.** Según cómo te sientas, lo escribo yo y te lo explico línea a línea, o te guío para que lo escribas tú (lo ideal es ir pasando a lo segundo).
3. **Probarlo.** Lo ejecutas tú en tu PC y lo ves funcionar (o fallar, que también enseña).
4. **Preguntas.** Cualquier cosa que no entiendas se pregunta en el momento. No hay preguntas tontas.
5. **Guardar.** Un commit pequeño con un mensaje claro. Así siempre se puede volver atrás.

Reglas prácticas:
- Pasos pequeños. Nunca más de un concepto nuevo grande a la vez.
- Si algo se rompe, primero leemos el mensaje de error juntos; casi siempre dice qué pasa.
- Pide "explícamelo más simple" o "dame un ejercicio" cuando quieras.

---

## 2. Las piezas del proyecto, en palabras simples

```
 Tu navegador / móvil                  Internet                    Servicios
┌──────────────────┐            ┌───────────────────┐       ┌──────────────────────┐
│  Lo que ves:     │  pide la   │  Next.js en       │ pide  │  Supabase            │
│  botones, wiki,  │ ─────────► │  Vercel           │ ────► │  (base de datos,     │
│  dados, mapas    │ ◄───────── │  (arma la página) │ ◄──── │   login, tiempo real,│
│  (React)         │  respuesta └───────────────────┘       │   y archivos)        │
└──────────────────┘                                        └──────────────────────┘
```

| Pieza | Qué es | Analogía de mesa |
|---|---|---|
| **HTML/CSS** | Estructura y aspecto de una página | El papel y la tinta de la ficha |
| **JavaScript / TypeScript** | El lenguaje que da comportamiento (TypeScript = JavaScript con "tipos" que avisan de errores antes de ejecutar) | Las reglas del juego |
| **React** | Forma de construir la interfaz con piezas reutilizables ("componentes") | Plantillas de cartas que se rellenan |
| **Next.js** | Framework sobre React: rutas (URLs), servidor, despliegue | El libro de reglas que organiza todo |
| **Tailwind** | Forma rápida de dar estilos | El set de rotuladores |
| **PostgreSQL / SQL** | Base de datos: tablas con filas y columnas, y el lenguaje para consultarlas | El archivo del GM |
| **RLS** | Reglas dentro de la base de datos que deciden quién puede ver cada fila | La pantalla del GM |
| **Supabase** | Servicio que nos da PostgreSQL + login + tiempo real + almacén de archivos ya montados | La taberna donde se juega (con su baúl de mapas y música) |
| **Git / GitHub** | Historial de cambios del código / dónde se guarda en internet | El diario de campaña del código |
| **Vercel** | Publica la web en internet | El cartel en la puerta |

---

## 3. Ruta de aprendizaje por fase

| Fase | Conceptos nuevos | Para qué los usamos |
|---|---|---|
| F00 | Terminal, carpetas y rutas, Git (commit, push), HTML/CSS básico, JavaScript básico (variables, funciones, arrays, objetos) | Poder movernos y guardar trabajo |
| F0 | TypeScript (tipos), React (componentes, props), Next.js (rutas, layouts), variables de entorno, qué es una migración SQL | Montar el esqueleto de la app |
| F1 | Tablas y relaciones (claves foráneas), consultas SQL, RLS, triggers, formularios, Server Actions, tests | Mundos, jugadores y secretos |
| F2 | Estado en React (`useState`), árboles de datos, drag & drop, JSON, subir archivos | El editor de bloques |
| F3 | Búsqueda de texto en PostgreSQL, funciones SQL (RPC) | Menciones, backlinks, buscador |
| F4 | Tablas grandes (virtualización), esquemas flexibles | Bases de datos y plantillas |
| F5 | Parsers (leer `2d8 + 1d14 + 4`), recursión, tiempo real (Realtime) | Dados, fórmulas, roll log |
| F7+ | Variables CSS, canvas, mapas, audio en el navegador, grafos | Tema, mapas, editor de imagen, audio |

Ejercicios de F00 (en la carpeta `practica/` del repositorio, separada del código de la app):
1. Una página HTML con tu personaje favorito y su ficha con estilo.
2. Un botón en JavaScript que tire un d20 y muestre el resultado.
3. El mismo tirador de dados como componente React.
4. Una tabla `personajes` en Supabase y una página que la lea.

El ejercicio 2 es, en miniatura, el motor de dados de F5.

---

## 4. Instalación (Windows)

- [ ] **Git**: control de versiones.
- [ ] **Node.js LTS**: ejecuta JavaScript fuera del navegador.
- [ ] **pnpm**: instala librerías (`npm install -g pnpm`).
- [ ] **VS Code**: editor de código (extensiones: ESLint, Prettier, Tailwind CSS IntelliSense).
- [ ] **Docker Desktop**: para correr Supabase en tu PC (tienes 16 GB de RAM: suficiente).
- [ ] **Supabase CLI**.
- [ ] Cuentas: GitHub (ya la tienes), Supabase, Vercel, Google Cloud (para configurar el login con Google).

Lo haremos paso a paso en F00; no hace falta instalar nada antes.

---

## 5. Recursos gratuitos recomendados

| Tema | Recurso |
|---|---|
| JavaScript desde cero | javascript.info (tiene versión en español) |
| HTML/CSS/JS de referencia | MDN Web Docs (developer.mozilla.org, en español) |
| React | react.dev (documentación oficial, versión en español: es.react.dev) |
| Next.js | nextjs.org/learn (curso oficial gratuito) |
| TypeScript | typescriptlang.org/docs/handbook |
| SQL | sqlbolt.com (ejercicios interactivos) |
| Git | learngitbranching.js.org (visual, en español) |
| Supabase | supabase.com/docs |

No hace falta terminarlos antes de empezar: los usaremos como consulta cuando aparezca cada concepto.

---

## 6. Glosario rápido

| Término | Significado |
|---|---|
| Frontend / Backend | Lo que corre en el navegador / lo que corre en el servidor |
| Componente | Pieza de interfaz reutilizable (un botón de dado, una Infobox) |
| Props | Datos que se le pasan a un componente |
| Estado | Datos que cambian mientras usas la app (vida actual, pestaña abierta) |
| Ruta | Una URL de la app (`/w/mi-mundo/p/123`) |
| API / RPC | Forma en que un programa le pide algo a otro |
| Migración | Archivo SQL que cambia la estructura de la base de datos, guardado en el historial |
| Commit | Una "foto" guardada del código con un mensaje |
| Branch (rama) | Línea de trabajo paralela para probar cambios sin romper lo principal |
| Pull Request (PR) | Propuesta para unir una rama a la principal, con revisión |
| CI | Robot que ejecuta los tests automáticamente en cada cambio |
| Deploy | Publicar una versión en internet |
| Test | Código que comprueba que otro código funciona |
| Variable de entorno | Configuración secreta (claves) que no se sube a GitHub |
