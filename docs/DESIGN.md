# DESIGN — Diseño de interfaz y sistema visual

> Dos capas visuales conviven:
> 1. **Chrome de la app** (sidebar, topbar, menús, diálogos): consistente entre mundos, sobria.
> 2. **Contenido de mundo** (lienzo, paneles, Infobox, tablas, enlaces): 100 % controlado por el **tema** de cada mundo.
>
> Ambas consumen **tokens** (variables CSS). Ningún componente de contenido usa colores o fuentes literales.

---

## 1. Layout principal

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ Topbar: [☰] Mundo ▾ │ Mundo › Continente › Ciudad   [🔍 Ctrl+K] [👁 Ver como▾] [🎲] [👤] │
├──────────────┬───────────────────────────────────────────────┬───────────────┤
│ Sidebar      │  [Portada opcional]                            │  INFOBOX      │
│ ───────────  │  🗡  Título de la página                        │ ┌───────────┐ │
│ ★ Favoritos  │  ───────────────────────────────────────────    │ │[Fase1|F2] │ │
│ 📁 Mundo     │  ┌─────────────────┐ ┌─────────────────┐       │ │  imagen   │ │
│   📁 Reinos  │  │ Panel           │ │ Panel           │       │ └───────────┘ │
│   📄 Aldric  │  │ texto…          │ │ texto…          │       │ Raza   Elfo  │
│ 📚 Bestiario │  └─────────────────┘ └─────────────────┘       │ Facción  @… │
│ 🗺 Mapas     │  ┆🔒 Trasfondo oscuro (solo GM)       ┆          │ 🔒 Lealtad … │
│ ⏳ Cronología│  └┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┘          │               │
│ 🕸 Grafo     │                                                 │               │
│ 📓 Diario    │  ── Páginas que mencionan esto (5) ──           │               │
│ ⚙ Ajustes   │                                                 │               │
├──────────────┴───────────────────────────────────────────────┴───────────────┤
│                                              [♪ Tema de la taberna ▮▮ 🔁 ─●── ✕] │ ← mini-reproductor
└──────────────────────────────────────────────────────────────────────────────┘
                                                    Roll log: cajón lateral derecho
                                                    (se superpone a la Infobox) ↗
```

| Zona | Escritorio (≥ 1280) | Tablet (768–1279) | Móvil (< 768) |
|---|---|---|---|
| Sidebar | Fija, redimensionable (220–400 px), colapsable | Overlay | Drawer |
| Lienzo | Ancho máx. 900 px (o "ancho completo" por página) | Fluido | Fluido |
| Infobox | Columna derecha 300–340 px, sticky | Debajo del título, colapsable | Arriba, colapsada por defecto |
| Roll log | Cajón derecho | Cajón | Hoja inferior |
| Reproductor | Esquina inferior derecha | Igual | Barra compacta encima de la navegación inferior |

**Barra superior, elementos por rol:**
- Jugador: selector de **participación activa** `🧝 Lyra · Los Lobos ▾` (R-02), agrupado por campaña y partida; siempre visible (en móvil, junto al menú).
- GM: selector de **partida en curso** `⚔ Los Lobos ▾` (HIER-09), indicador de sesión `● Sesión 12 · 1:42 h` con botón **Iniciar / Terminar sesión** (D-07) y selector "Ver como…".

### 1.1 Móvil (A-07: los jugadores lo usan durante la sesión)

```
┌───────────────────────────┐
│ ☰  Lyra · Los Lobos ▾ 🔍 👤 │
├───────────────────────────┤
│  (contenido)              │
│                           │
│                           │
├───────────────────────────┤
│ ♪ Taberna  ▮▮  ✕          │  ← mini-reproductor (si suena algo)
├─────┬─────┬─────┬────┬────┤
│ 📖  │ 🧾  │ 🎲  │ 📜 │ 📓 │
│Wiki │Ficha│Dados│Log │Diario│
└─────┴─────┴─────┴────┴────┘
```

- **Navegación inferior** fija con lo que se usa en sesión: Wiki, Ficha (de la participación activa), Dados (bandeja como hoja inferior), Log, Diario.
- Objetivos táctiles ≥ 44 px; botones ± de contadores y barras grandes.
- Modificadores de tirada: **mantener pulsado** el botón de tirada (400 ms) abre el micro-panel como hoja inferior.
- La Infobox va arriba, colapsada (imagen + 3 propiedades), con "Ver todo".
- Edición avanzada (columnas, plantillas, tema, editor de imagen) se ofrece en escritorio; en móvil se puede leer pero no reorganizar layouts.

---

## 2. Tokens de diseño

Definidos en `src/styles/theme-tokens.css` (valores por defecto) y sobrescritos con un `<style>` en `w/[slug]/layout.tsx` en dos capas (W-09): **tema base del mundo** + **tema de la campaña del contexto** (la de la participación activa del jugador o la partida en curso del GM). Así la misma página de lore común se ve con el estilo de cada campaña.

### 2.1 Color (tema de mundo)

| Token | Uso | Defecto (tema "Fantasía oscura") |
|---|---|---|
| `--wiki-bg` | Fondo de página (detrás del lienzo) | `#14161c` |
| `--wiki-bg-image` | Textura/imagen de fondo | `none` |
| `--wiki-canvas` | Fondo del lienzo | `#1b1e26` |
| `--wiki-panel-bg` | Fondo de paneles e Infobox | `#232733` |
| `--wiki-panel-border` | Borde de paneles | `#3b4256` |
| `--wiki-panel-header-bg` | Cabeceras de panel/tabla/Infobox | `#2e3446` |
| `--wiki-panel-header-fg` | Texto de cabeceras | `#e8d9a8` |
| `--wiki-text` | Texto principal | `#e6e6eb` |
| `--wiki-text-muted` | Texto secundario | `#9aa0ae` |
| `--wiki-link` | Enlaces/menciones | `#7fb4ff` |
| `--wiki-link-missing` | Mención a página inexistente | `#ff8a7a` |
| `--wiki-accent` | Acento (botones de dados, foco) | `#d4a24c` |
| `--wiki-success` / `--wiki-warning` / `--wiki-danger` | Callouts, críticos/pifias | `#5fbf77` / `#e0b341` / `#e0605a` |
| `--wiki-selection` | Selección de bloques | acento al 25 % |

Variantes de **panel** (`panel`, `callout`): `default`, `highlight`, `danger`, `note` → cada una con `-bg`, `-border`, `-header-bg`.

### 2.2 Color (chrome de la app)
Paleta neutra fija (`--app-*`), modo claro y oscuro según preferencia del sistema/usuario. No la modifica el tema de mundo,
salvo el acento opcional.

### 2.3 Tipografía

| Token | Defecto | Uso |
|---|---|---|
| `--font-display` | "Cinzel" | Título de página, H1, cabeceras de Infobox |
| `--font-body` | "Inter" | Texto |
| `--font-mono` | "JetBrains Mono" | Código, fórmulas, notación de dados |

Escala (rem): `0.75 · 0.875 · 1 (base 16 px) · 1.125 · 1.25 · 1.5 · 1.875 · 2.25`. Interlineado de cuerpo 1.6.
Ancho de línea máximo ~75 caracteres en el lienzo.

### 2.4 Forma y espacio
- Espaciado base 4 px (`--space-1` … `--space-12`).
- `--wiki-radius` (defecto 6 px), `--wiki-border-width` (1 px), `--wiki-shadow` (sutil).
- Marco ornamental opcional (`--wiki-panel-frame`: imagen 9-slice) — THEME-06.

---

## 3. Componentes de contenido

### 3.1 Bloques
- Al pasar el cursor: handle `⋮⋮` a la izquierda (arrastrar / menú) y `+` para insertar debajo.
- Selección de bloque: fondo `--wiki-selection`. Selección múltiple con Shift/arrastre.
- Indicador de soltar: línea horizontal de acento (o vertical para crear columnas al soltar en el borde lateral).
- **Panel**: cabecera opcional con fondo `--wiki-panel-header-bg`, cuerpo `--wiki-panel-bg`, borde `--wiki-panel-border` (estilo Terraria Wiki).
- **Callout**: ícono + borde izquierdo grueso del color de la variante.

### 3.2 Infobox
- Título (nombre de la página) en `--font-display` sobre `--wiki-panel-header-bg`.
- Pestañas de imagen como "chips" sobre la imagen; imagen con ratio libre, máx. 400 px de alto, clic → lightbox.
- Tabla de propiedades: etiqueta en negrita a la izquierda (40 %), valor a la derecha; secciones con subcabecera.
- Valores de relación como menciones con ícono inline; números con botón de tirada si el tipo es `roll`.

### 3.2b Audio y mini-reproductor (F8a)
- **Bloque y propiedad de audio:** una tarjeta `bg-wiki-panel` con botón de play, título (o «Audio») y, cuando es la pista que suena, barra de progreso, tiempo y bucle conectados al reproductor global. En la Infobox va compacto (solo el botón).
- **Mini-reproductor:** tarjeta flotante abajo a la izquierda (`wiki-surface`, `wiki-shadow`, `rounded-wiki`); en móvil, ancho completo sobre la barra de navegación. Aparece solo cuando el bloque o propiedad de origen no está a la vista. Portada opcional, título, «Volver al origen», cerrar, play/pausa, progreso, volumen y bucle.
- Una sola pista a la vez; tras recargar, el mini aparece en pausa con la última pista y su minuto.

### 3.2c Mapas y pines (F8b)
- **Pantalla del mapa:** encabezado con el nombre y, si existe, el enlace «Página: …»; debajo el mapa a la altura de la ventana (`calc(100dvh - 12rem)`), con el zoom limitado entre el encaje y 3 niveles más, y un panel de **capas** con casillas arriba a la derecha (solo si hay capas). «← Volver a …» aparece cuando se llegó desde otro mapa (`?desde=`).
- **Pin:** círculo de color con un ícono Lucide; los de página abren la vista previa al pasar el ratón; los de mapa muestran el nombre en un tooltip; el enmascarado es un «???» gris que no hace nada.
- **Modo edición (solo GM, escritorio):** botón «Editar»; clic en el mapa pone un pin y abre el panel lateral (pestañas Pin, Capas, Ajustes); los pines se arrastran sin navegar.
- **Bloque «Mapa»:** el visor de solo lectura a 360 px de alto con el botón «Abrir mapa»; un mapa que no se ve dice «Mapa no disponible».

### 3.2d Editor de imágenes (F9a)
- **Entradas (solo GM):** un enlace «Editar imagen» bajo la imagen del bloque de imagen ya guardado, «Editar imagen base» en las Ajustes del mapa y uno por capa en la pestaña Capas. Si la imagen mide más de 4 096 px de lado el botón queda apagado con el aviso «demasiado grande para el editor». Si la imagen ya es una edición se suma «Volver a la original» (pide confirmar). Los jugadores no ven ninguno de los dos.
- **Pantalla** (`/w/<mundo>/imagen/<id>/editar`, solo escritorio): arriba el título y los botones **Aplicar** (apagado hasta que haya cambios), **Descargar**, **Cancelar** y, si ya está editada, **Volver a la original**; debajo, la **barra de herramientas** (pincel, línea, flecha, rectángulo, elipse, texto y borrador como botones con `aria-pressed`, paleta de 8 colores fijos más los colores del tema, grosor y deshacer/rehacer), el **lienzo** a la izquierda (la foto encajada, nunca agrandada; la altura es `calc(100dvh - 15rem)` con un mínimo de 20 rem) y el **panel de filtros** a la derecha (21 rem: deslizadores de brillo, contraste, saturación, tono, pixelado y posterizado, interruptores de sepia y blanco y negro, tinte con selector de color e intensidad, y «Restablecer»). Pixelado y posterizado dicen «Apagado» en 0.
- El texto se escribe en un campo flotante sobre el lienzo (no en un `prompt`); lo que se dibuja usa el color y el grosor elegidos. Al llegar a 400 formas aparece un aviso para borrar alguna.
- **Debajo de `md`** solo dice «El editor es para escritorio». Al aplicar, la pantalla queda ocupada («Aplicando…») hasta volver a la página de origen.

### 3.2e Niebla de guerra (F9b)
- **Jugadores:** la niebla es **negro opaco** (alfa 255) sobre las celdas ocultas: no se adivina lo que hay debajo. Los **pines** que quedan bajo una celda oculta **no se dibujan**. El borde entre lo revelado y lo oculto es suave: la grilla (≤ 512 celdas por lado) se estira con suavizado y `filter: blur(1px)`.
- **GM:** la ve **atenuada** (negro con alfa 140 de 255, ≈ 0,55) para saber qué hay debajo, y ve todos los pines. El interruptor **«Ver como jugador»** la pone opaca y oculta los pines tapados, como la ve el grupo.
- **Capa:** una imagen de Leaflet en un plano propio (`fogPane`) con `z-index` **640**: por encima de los pines (600) y por **debajo** de los tooltips (650) y popups (700), así la etiqueta de un pin visible no queda tapada. No recibe clics. Se dibuja igual en el visor de la pantalla del mapa y en el bloque «Mapa».
- **Botón «Niebla»** (solo GM, escritorio, junto a «Editar»; no aparece con «Ver como…» ni debajo de `md`): con icono de nube, cambia a **«Listo»** mientras el modo está activo. Mientras tanto el mapa **no se arrastra** (cursor de cruz; la rueda sigue haciendo zoom) y aparece una ayuda en texto pequeño.
- **Panel «Herramientas de la niebla»** (columna de 22 rem a la derecha del mapa, con los colores del tema: `bg-wiki-panel`, borde `wiki-border`, `rounded-wiki`): estado («Niebla activada para <partida>» con **«Desactivar niebla»**, que pide confirmar, o **«Activar niebla»** con una frase de ayuda); dos filas de herramientas **Revelar** y **Ocultar** (pincel, rectángulo y elipse, como botones con `aria-pressed`); deslizador **«Tamaño del pincel»**; **«Revelar todo»**, **«Ocultar todo»** y **«Deshacer»** (apagado si no hay nada que deshacer); y el interruptor **«Ver como jugador»**. Sin partida en curso solo muestra un mensaje («No hay una partida en curso…»), sin herramientas.

### 3.2f Grafo de conexiones (F10a)
- **Pantalla «Grafo»** (`/w/<slug>/grafo`, entrada en la barra lateral): barra de filtros arriba (colecciones, «Menciones» y «Relaciones», «Mostrar páginas sin conexiones», «Ver como lista» y, solo con una página enfocada, los chips de **saltos** 1–3) y el lienzo debajo. El estado vive en la dirección (`c`, `foco`, `saltos`, `huerfanas`), así que se puede compartir.
- **Nodos:** círculo con el **ícono de la página** (emoji o imagen de F7), borde con el **color de su colección** y **tamaño de 24 a 56 px** según la raíz cuadrada de sus conexiones. Los colores salen de los tokens `--wiki-*` del tema; el color de cada colección es una función pura del orden y del tema con **contraste mínimo 3:1** contra el fondo (probado). Si el ícono no carga, queda el círculo de color.
- **Aristas:** **mención** = línea fina gris, sin flecha; **relación** = línea sólida más gruesa, con flecha y el nombre de la propiedad como etiqueta. Varias menciones entre las mismas dos páginas se dibujan como una sola línea. (La conexión manual de la 10b tendrá color propio, flecha y etiqueta.)
- **Disposición:** `fcose`, sin animación (`animate: false`, siempre: con animación, tildar dos filtros muy seguido dejaba el grafo sin terminar) y con calidad «draft» por encima de 300 nodos. La 10a no guarda posiciones: cada apertura reacomoda.
- **Ratón:** pasar sobre un nodo muestra la **vista previa** de la página (la misma tarjeta de las menciones, `role="tooltip"`); el clic abre la página. **Celular:** un toque selecciona el nodo y abre una **tarjeta** (`role="dialog"`) con la vista previa y un botón **«Abrir página»**. Pan y zoom con los dedos.
- **«Ver como lista»:** una tabla (Origen · Conexión · Destino) con las mismas conexiones: la alternativa accesible (el `<canvas>` no se lee con lector de pantalla). El lienzo anuncia «Grafo de conexiones: N páginas».
- **Avisos** en la zona del lienzo: sin nada que mostrar, mundo demasiado grande (con la lista de colecciones para elegir), grafo local recortado, página no encontrada y error del servidor (`role="alert"`).
- **Panel «Conexiones»** en cada página, después de «Páginas que mencionan esto»: **nace plegado en todos los tamaños** y recién al desplegarlo se carga Cytoscape (las páginas no pagan la librería); muestra 1 salto con selector hasta 3, vuelve a pedir el grafo al reabrirse o al volver el foco, y tiene el enlace **«Ver en el grafo»**.

### 3.3 Menciones y enlaces
- `[ícono inline 16px] Texto` en `--wiki-link`, sin subrayado; subrayado al hover.
- Hover (300 ms) → tarjeta de vista previa (imagen, primeras líneas, 3 propiedades).
- Página inexistente: `--wiki-link-missing` con clic → "Crear página".
- Página no visible para el jugador: **`???`** en texto plano, sin estilo de enlace ni preview (S-02). Mismo tratamiento en breadcrumbs con ancestros ocultos.

### 3.4 Botones de tirada
- Píldora con borde `--wiki-accent`: `🎲 Ataque con Espada`. Tooltip con la fórmula (`1d20 + @fuerza` → `1d20 + 3`).
- Clic: tira. Clic derecho / mantener pulsado (móvil, 400 ms) / ícono ⚙ al hover: **micro-panel**:
  ```
  ┌ Ataque con Espada ─────────── 1d20 + 3 ┐
  │ [+] [−] [×]  [ 3 ]  etiqueta: [ventaja táctica] │
  │ + 3  ventaja táctica             ✕             │
  │ ☐ Tirada oculta (GM)    Repetir: [1]           │
  │                     [ Tirar 1d20 + 3 + 3 ]     │
  └────────────────────────────────────────────────┘
  ```
- Resultado: toast breve junto al botón + entrada en el roll log.

### 3.5 Roll log
Cada entrada:
```
🧝 Lyra (Ana) · Ataque con Espada · 21:04
1d20 [17] + 3 + 3 (ventaja táctica)            = 23
```
Críticos/pifias resaltados con `--wiki-success`/`--wiki-danger`. Tiradas ocultas del GM: fondo rayado + 🔒 (solo GM).

### 3.6 Bloques de ficha
- **Barra**: altura 20 px, relleno de color configurable, texto `actual / máx` centrado; clic → editar número; botones ± al hover.
- **Contador**: `[−] 12 [+]`, clic en número para escribir.
- **Estados**: chips activables (Envenenado, Aturdido…), activo = fondo de color.

---

## 4. Modo Secreto: lenguaje visual (solo GM)

| Visibilidad | Indicador en bloques/filas | Color |
|---|---|---|
| `all` | ninguno | — |
| `gm` | borde izquierdo punteado + 🔒 + fondo tenue rayado | rojo apagado `--vis-gm` |
| `custom` | borde punteado + 👁 + avatares de personajes (máx. 3 + "+N") | ámbar `--vis-custom` |
| `private` | 🗝 + "Privado" | violeta `--vis-private` |
| (jugador) desconocido para la participación activa | ⚠ "¡El personaje no sabe esto!" (§4.1) | naranja `--vis-unknown` |
| Heredada | el indicador aparece en el contenedor, los hijos muestran un ícono pequeño "hereda" | gris |

- El selector de visibilidad está en el menú de cada bloque, cada fila de Infobox y cabecera de columna, y en la cabecera de página:

```
┌ Visibilidad ─────────────────────────────┐
│ ○ Oculto (solo GM)                        │
│ ○ Todos                                   │
│ ● Revelar a…                              │
│   [⚔ Los Lobos ✕] [🧝 Lyra · Solo ✕] [+]  │
│   + Campaña · Partida · Personaje ·       │
│     Personaje en partida                  │
│ ─────────────────────────────────────────│
│ ⚡ Revelar a la partida en curso (Los Lobos)│
└───────────────────────────────────────────┘
```
- Las audiencias se muestran como chips con ícono: 📜 campaña, ⚔ partida, 🧝 personaje (todas sus partidas), 🧝· personaje en partida.
- **"Ver como…"**: banda superior de color fija `Viendo como Lyra (Ana) — [Salir]`; edición deshabilitada.
- Para jugadores no existe ningún indicador de que haya algo oculto (nada de "contenido oculto aquí"), salvo los `???` de menciones y breadcrumbs (S-02).

### 4.1 "¡El personaje no sabe esto!" (R-02)

Cuando el jugador ve algo gracias a otra de sus participaciones (otro personaje, o el mismo personaje en otra partida), pero **no** gracias a la participación activa:

```
┌ ⚠ ¡El personaje no sabe esto! ───────────────────┐
│  (contenido con opacidad 70 %)                   │
└───────────────────────────────────────────────────┘
```
- Bloques/paneles: borde y etiqueta superior en `--vis-unknown` (ámbar/naranja), contenido atenuado.
- Filas de Infobox y celdas: ícono ⚠ al lado con tooltip "¡El personaje no sabe esto!".
- Menciones, backlinks, resultados de búsqueda, pines: ícono ⚠ pequeño.
- Página entera desconocida para el activo: banda superior con el mensaje.
- Si el jugador tiene una sola participación, nunca aparece.

---

## 5. Theming Engine (pantalla de ajustes)

```
┌ Temas ───────────────────────────────────────────────────────────────┐
│ [Mundo (base)] [La guerra del norte] [El desierto]   ← una pestaña por campaña │
│ En una campaña, cada control muestra "heredado del mundo" o "cambiado".       │
│ Estilos listos: Fantasía oscura, Pergamino, Sci-fi, Terror, Pixel, Steampunk, Bosque, Marítimo, Cyberpunk │
│ ┌ Controles ──────────────┐  ┌ Vista previa en vivo ──────────────┐   │
│ │ Colores  ▸ Fondo  ■     │  │  página de ejemplo con panel,       │   │
│ │          ▸ Paneles ■    │  │  infobox, tabla, mención, callout,  │   │
│ │ Fondo    [subir imagen] │  │  botón de dados                     │   │
│ │ Fuentes  Títulos ▾      │  │                                     │   │
│ │          Cuerpo ▾       │  │  ⚠ Contraste texto/panel: 3.9:1     │   │
│ │ Forma    radio ─●──     │  │                                     │   │
│ └─────────────────────────┘  └─────────────────────────────────────┘   │
│                              [Restablecer] [Exportar] [Guardar]       │
└──────────────────────────────────────────────────────────────────────┘
```

---

## 5b. Expansiones, línea de tiempo y "En tu partida…"

- **Insignia de expansión:** el contenido que viene de una expansión lleva un pequeño sello con su ícono y nombre (`🧩 Magia oscura`) en el título de la página, en tarjetas de galería y en filas de tabla.
- **Panel de la partida (GM):** sección "Expansiones" con interruptores por expansión (activar/desactivar), fecha y sesión de activación, y el botón opcional "Revelar todo lo público de la expansión".
- **Línea de tiempo:**
  ```
  ───●──────●───────────┃▶ Inicio: La guerra del norte ┃──◆────◆──────●(hoy, Los Lobos)
   historia común         ┃                              eventos de Los Lobos
  ```
  - El **inicio de campaña** es una línea vertical gruesa con el color de acento del tema de esa campaña.
  - A la izquierda, eventos comunes (círculos); a la derecha, eventos de la partida (rombos) y el marcador "hoy" de esa partida.
  - El GM tiene un selector "Ver partida: Los Lobos ▾ / Todas" para comparar partidas en carriles paralelos.
- **"En tu partida…" (PG-08):** caja al final de la página, encima de los backlinks, con estilo de panel `note`:
  ```
  ┌ En tu partida (Los Lobos) ───────────────────────┐
  │ Año 1203 · Los Lobos mataron al rey en el asedio │
  │ Año 1204 · La corona pasó a @Aldric II            │
  └───────────────────────────────────────────────────┘
  ```

---

## 6. Iconografía

- **UI de la app:** Lucide.
- **Contenido de rol:** set de íconos temáticos ❓ (propuesta: game-icons.net, CC BY 3.0, con atribución en "Acerca de") + emojis + imágenes subidas.
- Íconos inline de páginas: 16 px (texto), 24 px (árbol), 64 px (tarjetas de galería, fallback si no hay imagen).

---

## 7. Interacción y atajos

| Atajo | Acción |
|---|---|
| `Ctrl/⌘ + K` | Búsqueda global / paleta de comandos |
| `/` | Slash menu (en bloque vacío o tras espacio) |
| `@` o `[[` | Insertar mención |
| `Ctrl/⌘ + D` | Duplicar bloque |
| `Ctrl/⌘ + Shift + ↑/↓` | Mover bloque |
| `Ctrl/⌘ + Shift + H` | Alternar visibilidad oculto/visible del bloque (GM) |
| `Ctrl/⌘ + Shift + R` | Abrir bandeja de dados |
| `Ctrl/⌘ + Shift + L` | Abrir/cerrar roll log |
| `Esc` | Salir de edición / seleccionar bloque actual |

Microinteracciones: transiciones ≤ 150 ms, respetar `prefers-reduced-motion`.

---

## 8. Accesibilidad

- Contraste AA garantizado en el tema por defecto; el editor de tema avisa cuando no se cumple (no bloquea).
- Foco visible siempre (anillo `--wiki-accent`).
- Editor de bloques operable por teclado (mover, abrir menú, cambiar visibilidad).
- Imágenes con texto alternativo (campo `caption`/`alt`).
- Resultados de tiradas anunciados con `aria-live="polite"`.

---

## 9. Estados vacíos y de error

- Mundo nuevo: guía de 3 pasos (crear primera página, invitar jugadores, elegir tema).
- Página vacía: placeholder "Escribe `/` para insertar un bloque o elige una plantilla" + lista de plantillas.
- Error al guardar: banda roja persistente en el bloque con "Reintentar"; nunca perder el texto local.
- Página no encontrada / sin acceso: misma pantalla 404 (PERMISSIONS F-20).
