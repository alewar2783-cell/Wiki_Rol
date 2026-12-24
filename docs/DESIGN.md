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
│ ⏳ Línea t.  │  └┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┘          │               │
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

| Token | Uso | Defecto (tema "Noche azul") |
|---|---|---|
| `--wiki-bg` | Fondo de página (detrás del lienzo) | `#090f1a` |
| `--wiki-bg-image` | Textura/imagen de fondo | `none` |
| `--wiki-canvas` | Fondo del lienzo | `#0f1827` |
| `--wiki-panel-bg` | Fondo de paneles e Infobox | `#162236` |
| `--wiki-panel-border` | Borde de paneles | `#34486a` |
| `--wiki-panel-header-bg` | Cabeceras de panel/tabla/Infobox | `#1b2a42` |
| `--wiki-panel-header-fg` | Texto de cabeceras | `#ebe8df` |
| `--wiki-text` | Texto principal | `#ebe8df` |
| `--wiki-text-muted` | Texto secundario | `#98a6bc` |
| `--wiki-link` | Enlaces/menciones | `#a5c8ea` |
| `--wiki-link-missing` | Mención a página inexistente | `#d99a86` |
| `--wiki-accent` | Acento: solo acción principal, elegido y pendiente | `#e2a44f` |
| `--wiki-success` / `--wiki-warning` / `--wiki-danger` | Callouts, críticos/pifias | `#86b98a` / `#d6bd78` / `#dd7f70` |
| `--wiki-selection` | Selección de bloques | acento al 25 % |
| `--wiki-hover` / `--wiki-selected` | Debajo del cursor / elegido | el texto al 8 % / 14 % (velo transparente, sirve sobre vidrio) |
| `--wiki-focus` | Anillo de foco | `#7fa8d8` |
| `--wiki-title` / `--wiki-decor` | Títulos / íconos que solo adornan (carpeta, casa, corona) | el texto / el texto secundario |

Las cuatro últimas filas no se editan ni se guardan: salen de los colores del tema (`derivedVars`, `src/lib/theme/css.ts`). Con un tema anterior al rediseño valen lo que esas partes tenían antes (velo del texto; foco, títulos e íconos de acento). Un tema guardado sin la marca `@2` en `preset` se completa con la fábrica vieja (`src/lib/theme/resolve.ts`).

Variantes de **panel** (`panel`, `callout`): `default`, `highlight`, `danger`, `note` → cada una con `-bg`, `-border`, `-header-bg`.

### 2.2 Color (chrome de la app)
Paleta neutra fija (`--app-*`), modo claro y oscuro según preferencia del sistema/usuario. No la modifica el tema de mundo,
salvo el acento opcional.

### 2.3 Tipografía

| Token | Defecto | Uso |
|---|---|---|
| `--wiki-font-display` | Alegreya | Título de página, H1, cabeceras de Infobox |
| `--wiki-font-read` | Alegreya a 17,5 px (`--wiki-read-size`) | El texto de los bloques (clase `wiki-read`) |
| `--wiki-font-body` | Source Sans 3 | Interfaz, tablas, fichas |
| `--font-mono` | "JetBrains Mono" | Código, fórmulas, notación de dados |

**Los números van siempre en Source Sans 3**, porque el 1 de Alegreya parece una I. Lo resuelve una fuente de 3 KB con solo las cifras, puesta delante de Alegreya (`fontVar`, `src/lib/theme/fonts.ts`): no hay que hacer nada en cada pantalla. Las fuentes las sirve la app; solo las de fábrica se precargan. Si un tema elige otra letra, se usa la suya, también para leer.

Escala (rem): `0.75 · 0.875 · 1 (base 16 px) · 1.125 · 1.25 · 1.5 · 1.875 · 2.25`. Interlineado de cuerpo 1.6.
Ancho de línea máximo ~75 caracteres en el lienzo.

### 2.4 Forma y espacio
- Espaciado base 4 px (`--space-1` … `--space-12`).
- `--wiki-radius` (defecto 6 px; los paneles, `--wiki-radius-panel`, 16 px), `--wiki-border-width` (1 px), `--wiki-shadow` (sutil; solo contenido, nunca paneles: §2.5).
- Marco ornamental opcional (`--wiki-panel-frame`: imagen 9-slice) — THEME-06.

### 2.5 Vidrio sobre escena (sistema v2, 2026-12)

El lenguaje que eligió el dueño (referencia: `.superpowers/orquestador/referencias/sistema-diseno/SISTEMA.md`, fuera del repo). Cinco reglas:

1. **Escena:** detrás de todo, la imagen del tema del mundo, **muy difusa** (`--wiki-scene-blur`, 28 px; 0 sin imagen), con el velo del color de fondo y una grilla de puntos (`body::after`, `--wiki-dots`). Nunca se ve nítida. El desenfoque va **una sola vez**, en `body::before`; nunca `backdrop-filter` en cada panel, por los celulares.
2. **Velo mínimo fijo:** el velo del tema nunca baja de **60 %** (`GLASS.minVeil`, `src/lib/theme/glass.ts`). No se configura por mundo (decisión del dueño, 2026-12-20). Es el menor valor redondo con el que el texto, el texto secundario y los enlaces de los diez estilos llegan a AA sobre vidrio con la peor imagen posible (blanca o negra): lo prueba `glass.test.ts`.
3. **Vidrio:** paneles translúcidos (`wiki-glass`: lienzo al 72 %, borde de 1 px `--wiki-glass-line`, radio `--wiki-radius-panel`) y **sin sombra**. Lo que flota encima (popups, menús, avisos) usa `wiki-float`: lienzo al 95 % y `--wiki-shadow-pop`, la única sombra.
4. **Letra:** serif (`font-display`) solo en títulos grandes: nombre de página, de personaje, de sección de ficha, tarjetas con imagen. Títulos de pantalla (`t-ui`), menús, botones y números en la letra del cuerpo. Rótulos de sección: `t-label`.
5. **Botones:** `btn` + variante: `btn-primary` (acento, **uno por zona**), `btn-gm` (solo GM, color de visibilidad), `btn-ghost` (punteado), `btn-danger`, `btn-quiet` (como enlace); tamaños `btn-sm` y `btn-lg`. En pantallas táctiles miden 44 px de alto.

Derivadas (capa 2, `theme-tokens.css`; se recalculan dentro de `[data-theme-scope]`, que lleva toda vista previa de un tema): `--wiki-glass(-strong)`, `--wiki-glass-line(-strong)`, `--wiki-hover`, `--wiki-selected`, `--wiki-pressed`, `--wiki-line`, `--wiki-control`, `--wiki-text-soft`, `--wiki-accent-hover`, `--wiki-accent-tint`, `--wiki-gm-tint`, `--wiki-gm-line`. En Tailwind: `bg-wiki-glass`, `border-wiki-glass-line`, `text-wiki-soft`, `bg-wiki-gm-tint`, `shadow-pop`, `rounded-wiki-panel`… Vida y Maná: `--res-hp` / `--res-mp` (`RESOURCE_COLORS`, un par por esquema claro u oscuro, como los de visibilidad).

**Costo en el celular (medido 2026-12-20):** Playwright a 375 px con la CPU 6 veces más lenta, desplazando 4 s una página con imagen de escena: 60 cuadros por segundo con y sin desenfoque, con la escena fija y también con la que se desplaza con una página de 9 000 px. La emulación frena solo el hilo principal, no la GPU. Quien pide menos transparencia al sistema (`prefers-reduced-transparency`) recibe paneles opacos y la escena sin desenfoque.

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
- **Pin:** círculo de color con un ícono Phosphor; los de página abren la vista previa al pasar el ratón; los de mapa muestran el nombre en un tooltip; el enmascarado es un «???» gris que no hace nada.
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
- **Nodos:** círculo con el **ícono de la página** (de la galería, imagen o emoji), borde con el **color de su colección** y **tamaño de 24 a 56 px** según la raíz cuadrada de sus conexiones. Los colores salen de los tokens `--wiki-*` del tema; el color de cada colección es una función pura del orden y del tema con **contraste mínimo 3:1** contra el fondo (probado). Si el ícono no carga, queda el círculo de color.
- **Aristas:** **mención** = línea fina gris, sin flecha; **relación** = línea sólida más gruesa, con flecha y el nombre de la propiedad como etiqueta. Varias menciones entre las mismas dos páginas se dibujan como una sola línea. La **conexión manual** (F10b) es una línea con color propio (los 8 de los pines de mapa, en hex fijos), etiqueta y flecha opcional; punteada si solo la ve el GM.
- **Disposición:** `fcose`, sin animación (`animate: false`, siempre: con animación, tildar dos filtros muy seguido dejaba el grafo sin terminar) y con calidad «draft» por encima de 300 nodos. Desde la F10b los nodos fijados (borde más grueso) se quedan en su lugar y el resto se acomoda alrededor; fijar, o conectar dos nodos ya dibujados, no reacomoda lo que está en pantalla. El grafo local ignora las posiciones.
- **Ratón:** pasar sobre un nodo muestra la **vista previa** de la página (la misma tarjeta de las menciones, `role="tooltip"`); el clic abre la página. **Celular:** un toque selecciona el nodo y abre una **tarjeta** (`role="dialog"`) con la vista previa y un botón **«Abrir página»**. Pan y zoom con los dedos.
- **«Ver como lista»:** una tabla (Origen · Conexión · Destino) con las mismas conexiones: la alternativa accesible (el `<canvas>` no se lee con lector de pantalla). El lienzo anuncia «Grafo de conexiones: N páginas».
- **Avisos** en la zona del lienzo: sin nada que mostrar, mundo demasiado grande (con la lista de colecciones para elegir), grafo local recortado, página no encontrada y error del servidor (`role="alert"`).
- **Panel «Conexiones»** en cada página, después de «Páginas que mencionan esto»: **nace plegado en todos los tamaños** y recién al desplegarlo se carga Cytoscape (las páginas no pagan la librería); muestra 1 salto con selector hasta 3, vuelve a pedir el grafo al reabrirse o al volver el foco, y tiene el enlace **«Ver en el grafo»**.
- **Edición (F10b, solo GM sin «Ver como…»):** en la pantalla, con puntero fino: arrastrar fija; clic derecho en un nodo fijado muestra **«Soltar»** (arriba a la izquierda del lienzo); **«Soltar todos»** pide confirmación; el modo **«Conectar»** une dos nodos con una línea fantasma punteada; clic en una línea manual abre el panel lateral (etiqueta, color, flecha, «Invertir», visibilidad, «Borrar» en dos pasos). En el panel «Conexiones» de la página (también en el celular): lista «Conexiones manuales», «Agregar conexión» y el mismo formulario. Casilla **«Manuales»** en la barra (para todos).

### 3.2g Mazmorras (etapa 1, solo GM)
- **Lista** (`/w/<mundo>/mazmorras`, entrada «Mazmorras» del menú, solo para el GM): tarjetas con el nombre y «N pisos · N salas», y el formulario «Nueva mazmorra» (nombre y tamaño del primer piso, 20 × 15 por defecto). Sin mazmorras: «Todavía no hay mazmorras.»
- **Pantalla de la mazmorra** (`/w/<mundo>/mazmorras/<id>?piso=<id>`): encabezado con el nombre y, si existe, el enlace «Página: …»; la descripción en texto atenuado; las **pestañas de pisos** (la actual marcada con `aria-current`); la **barra de herramientas**; el **plano** con los botones «Alejar» y «Acercar» y el texto «Zoom: N px por casilla»; y, al lado del plano desde `lg` (1024 px) o **debajo** en pantallas más chicas, la **ficha** en un panel de 20 rem (`bg-wiki-panel`, borde `wiki-border`, `rounded-wiki`). El plano va en una caja con desplazamiento de hasta el 70 % del alto de la ventana. Un piso sin salas dice «Este piso todavía no tiene salas.»; una mazmorra sin pisos (no se puede llegar a ella desde la interfaz, pero la pantalla la tolera) muestra un formulario de piso nuevo y sus ajustes.
- **Plano:** un único `<svg>` (vista pura, sin hooks) con la grilla de casillas tenue, el tamaño de casilla de 16 a 48 px (por defecto 28, de a 4) y `role="group"` con el nombre del piso. Todos los colores salen de los tokens del tema (`--wiki-bg`, `--wiki-panel-bg`, `--wiki-text`, `--wiki-text-muted`, `--wiki-accent`, `--wiki-success`, `--wiki-warning`, `--wiki-danger`): **nunca hay un color fijo**, así que cada tema de mundo cambia el aspecto. Todo texto del GM se dibuja como texto (React o `<text>` de SVG), nunca como HTML.
  - **Sala:** rectángulo coloreado por **nivel de peligro** (mezcla con `--wiki-panel-bg`): *Segura* = el color del panel; *Baja* = 22 % de `--wiki-success`; *Media* = 28 % de `--wiki-warning`; *Alta* = 30 % de `--wiki-danger`; *Mortal* = 50 % de `--wiki-danger`. Lleva su nombre (o «Sala» si está vacío, recortado al tamaño de la sala), un **ícono chico de su tipo** (entrada, pasillo, cámara, tesoro, jefe, descanso, otra) y una **fila de íconos de resumen** de sus pines con la cantidad total de cada tipo. La seleccionada lleva un borde de acento.
  - **Paredes y puertas:** pared en los bordes de cada sala con `--wiki-text`; entre dos salas de tipo «Pasillo» que se tocan **no se dibuja pared** (se ven unidas). La puerta se dibuja sobre el borde: **normal** en `--wiki-warning`, **con llave** en `--wiki-danger`, **secreta** punteada en `--wiki-text-muted`; cada una lleva un `<title>` con su tipo. La puerta seleccionada tiene un halo de acento.
  - **Pines:** un círculo con relleno `--wiki-bg` y borde `--wiki-text` (sin color de acento) y un ícono Phosphor por tipo (calavera, gema, triángulo de aviso, pieza de rompecabezas, persona, caja, nota, flechas arriba y abajo). Los pines **sin lugar fijo** no se dibujan: solo cuentan en el resumen y en la ficha. Las escaleras con piso destino son enlaces (`?piso=`) fuera del modo edición.
- **Modo edición** (botón «Editar» → «Listo»; **solo desde `md`, 768 px**: debajo el botón no existe y, si la ventana se achica con el modo activo, se apaga solo): la barra de herramientas pasa a mostrar seis botones con `aria-pressed` — **Seleccionar** (tocar abre el formulario de la sala; arrastrar la mueve; la manija de su esquina de abajo a la derecha la estira), **Sala** y **Pasillo** (arrastrar un rectángulo crea una sala; con Pasillo, una de tipo «Pasillo»), **Puerta** (el cursor resalta el borde válido más cercano; tocar lo convierte en puerta normal y tocar una puerta abre su menú), **Pin** (tocar una casilla de una sala abre el formulario) y **Borrar** (tocar una sala, puerta o pin lo borra; una sala con pines pide confirmar). Mientras se arrastra se ve un **rectángulo fantasma** (acento si cabe, `--wiki-danger` si no). Un gesto que no cabe (pisa otra sala o se sale de la grilla) vuelve a su lugar con el aviso «Esa sala se superpone con otra.» en la barra (con botón «Cerrar el aviso»), sin llamar al servidor; los errores del servidor usan el mismo aviso. Mientras se guarda dice «Guardando…».
- **Panel lateral en edición:** el botón «Generar piso», el formulario de la sala (se guarda al salir de cada campo; arriba lleva el botón **«Generar contenido»**, que rellena la sala al azar y pide confirmación si ya tenía pines, textos o medidas; se desactiva mientras trabaja y sus errores salen en el aviso de la barra), la lista de sus pines (con lápiz para editar y «Agregar sin lugar fijo»), el menú de la puerta o el formulario del pin cuando hay uno abierto (el panel se desplaza hasta ellos), y dos secciones plegables: **«Pisos»** (abierta: agregar, renombrar, cambiar tamaño, subir, bajar y borrar piso) y **«Ajustes de la mazmorra»** (nombre, descripción, página asociada y «Borrar mazmorra», que pide escribir el nombre). En edición los nombres de los pines son texto, no enlaces.
- **Ficha de la sala** (modo lectura, también en el móvil): título «Ficha de la sala», tipo, peligro, luz, largo, ancho y alto («—» si están vacíos), «Para leer en voz alta», descripción, notas del GM, y **«Contenido»**: los pines agrupados por tipo con «Total: N» y el nombre de cada uno, con su cantidad y su enlace a la página (con la vista previa de las menciones al pasar el ratón) o «sin posición». Sin sala elegida: «Tocá una sala del plano para ver su ficha.»
- **Formulario del pin:** tipo, etiqueta, cantidad (1 a 999), notas y, según el tipo, **página destino** (buscador, con «Quitar la página») o, para una escalera, **piso destino** (los otros pisos y «Sin piso destino»); un texto aclara que lleva a una página o a un piso, no a los dos.
- **Generar piso:** un panel en línea (no una ventana modal) con «Cantidad de salas» (3 a 30), «Semilla» (un número, con el botón «Al azar»), la casilla «Incluir contenido y descripciones de las salas» (marcada por defecto), el aviso en el color de advertencia «Esto reemplaza todo el contenido de este piso: salas, puertas y pines.» (solo si el piso no está vacío) y el resultado «Se colocaron N salas (más los pasillos que las unen). Semilla usada: N». «Cerrar» se apaga mientras genera. Después de generar se suelta la selección.
- **Bloque «Mazmorra»:** el plano del **primer piso** en solo lectura a 360 px de alto con desplazamiento, el nombre arriba y el botón «Abrir mazmorra»; las escaleras no son enlaces. En el editor, el GM elige la mazmorra en un selector («Elige qué mazmorra mostrar»). Quien no puede verla lee «Mazmorra no disponible».
- **Móvil:** se ve todo en solo lectura: el plano (que se desplaza con el dedo), el zoom con los botones, las pestañas de pisos y la ficha **debajo** del plano. No hay «Editar».

### 3.2h Mazmorras: modo «Dirigir» (etapa 2a, solo GM)
- **Entrada:** el botón **«Dirigir»** (ícono de claqueta) junto a «Editar»; pasa a «Listo» mientras está activo. Los dos modos son **excluyentes** (el borde de la pantalla lleva `data-mode="direct|edit|view"`). A diferencia de «Editar», el botón se ve también en el móvil, donde se dirige desde la ficha de la sala: no hay herramientas sobre el plano ni botones de piso.
- **Partida:** siempre la **partida en curso** de la barra de arriba. Sin ella, el panel lateral muestra el aviso «Elegí una partida en curso para dirigir» con su ayuda y no se guarda nada; con «Ver como…» las acciones se rechazan.
- **Barra de herramientas** («Herramientas de Dirigir», botones `aria-pressed`): **Mirar** (siempre al entrar), **Puertas**, **Pines** y **Grupo** (la 2b agrega **Pincel** y **Jugadores**: ver §3.2i); debajo, una frase explica la herramienta elegida. Con **Mirar**, tocar una sala solo abre su ficha.
  - **Ficha de la sala** (`data-room-play`, en cualquier pantalla, botones de 44 px): mostrarla u ocultarla, traer al grupo (con el interruptor de «Revelar al entrar» al lado), sus puertas y sus pines.
  - **Deshacer** (`data-direct-undo`): dice qué deshace («Deshacer: mostrar «Cripta»»). Recuerda los últimos 20 cambios de salas, puertas, pines, grupo, piso y movimientos de fichas; se pierden al recargar o cambiar de partida. Poner o quitar una ficha no entra, y el pincel tiene el suyo.
  - **Revelar tocando salas** (`data-tap-reveal`): plegado en «Más opciones», al final del panel. Pregunta al activarse y se apaga al cambiar de piso o salir de Dirigir.
  - **Puertas:** tocar una puerta cambia su estado. Una normal alterna cerrada ↔ abierta; una **secreta** hace oculta → revelada → abierta → oculta (al volver a «oculta» se borra la fila).
  - **Pines:** tocar un pin alterna «resuelto».
  - **Grupo:** arrastrar la **ficha del grupo** a una sala, o tocar una sala para llevarlo ahí. Soltar fuera de toda sala o en la misma sala donde ya estaba no hace nada. Sin teclado para arrastrar: con la herramienta Grupo, Enter o espacio sobre una sala lo lleva.
- **Cómo se dibuja el estado** (el plano acepta la prop opcional `play`; sin ella se ve como siempre, así el editor y el bloque no cambian): sala **revelada** = borde y tinte `--wiki-success`; sala **oculta** = trama rayada tenue (`--wiki-text-muted`, el patrón `dungeon-hidden-hatch`); sala **visitada** = una marca en la esquina; puerta **abierta** = raya fina verde (`--wiki-success`), **cerrada** = el trazo grueso de siempre, **secreta oculta** = punteada atenuada, **revelada** = punteada de acento; pin **resuelto** = atenuado (opacidad .45) y tachado; **ficha del grupo** = círculo de acento con el ícono de personas, centrado en la sala. Ningún color es fijo: todos salen de los tokens del tema.
- **Panel lateral «Dirigiendo»:** «Partida: <nombre>»; los contadores **«Reveladas 3/9 · Pines resueltos 2/7»** (solo del **piso** que se ve, con una nota que lo dice); la sección **Grupo** («El grupo está en «<sala>».» / «El grupo está en otro piso.» / «El grupo todavía no está en el plano.», el interruptor **«Revelar al entrar»** —marcado por defecto: al mover al grupo a una sala la revela y la marca visitada— y «Quitar al grupo»); y la sección **Piso** con **«Revelar piso»** y **«Ocultar piso»**. «Revelar piso» toca **solo las salas** (R2); «Ocultar piso» oculta todas las salas **y devuelve las puertas del piso a su estado de fábrica**; la nota del panel lo explica y no promete «revela las puertas». Los dos piden confirmación y se pueden deshacer.
- **Cambios optimistas:** lo tocado se ve al instante; si la base lo rechaza vuelve atrás y sale un aviso (`data-dungeon-error`). Mientras un cambio sobre algo sigue en vuelo, los toques nuevos sobre eso se ignoran y los botones de piso y de grupo se deshabilitan. Si «Revelar/Ocultar piso» falla a mitad, la pantalla se relee.
- **Formulario del pin (modo Editar):** gana el interruptor **«Visible para jugadores»** (apagado por defecto) con la ayuda «Los jugadores verán este pin (su tipo, etiqueta y cantidad; nunca las notas) cuando su casilla esté revelada.». Hasta la etapa 3 solo se guarda.
- **Avisos al generar (R1):** el panel de «Generar piso» (cuando el piso no está vacío) dice que también se pierde lo ya revelado y los pines resueltos de todas las partidas; la confirmación de «Generar contenido» en una sala con contenido dice que se pierden los pines resueltos en todas las partidas y las marcas «Visible para jugadores».
- La vista para jugadores es de la etapa 3 (§3.2j). El pincel de niebla y las fichas de jugadores son de la etapa 2b (§3.2i).

### 3.2i Mazmorras: pincel de niebla y fichas de jugadores (etapa 2b, solo GM)
Dos herramientas más en «Dirigir»; la barra pasa a **Mirar · Pincel · Puertas · Pines · Jugadores · Grupo** (`data-direct-tool="look|paint|door|pin|players|party"`). Las dos son solo de escritorio (en el móvil el plano dibuja la niebla y las fichas, sin herramientas). Pensado para que sea **sencillo**: pocas herramientas, un toque o un arrastre, deshacer siempre a mano y una ayuda de una línea.
- **Pincel:** un solo botón; al elegirlo aparece una fila (`data-paint-toolbar`) con **Mostrar / Tapar** (`data-paint-mode`), tamaño **1 · 2 · 3** (`data-paint-size`), forma **Pincel / Rectángulo** (`data-paint-shape`), **Deshacer** (`data-paint-undo`) y **Borrar pincel** (`data-paint-clear`, con confirmación). Arrastrar sobre el plano pinta: se ve al instante y se guarda **al soltar** (un trazo, un guardado). El pincel de tamaño 2 pinta 2 × 2 con la casilla apuntada arriba a la izquierda; el de 3, 3 × 3 centrado; el rectángulo rellena entre dos esquinas en cualquier dirección y deshabilita el tamaño. Con la herramienta elegida el plano no se desplaza con el dedo (`touch-action: none`) y las salas no responden al toque: el gesto es pintar. Hasta 20 pasos de deshacer, que no sobreviven a recargar.
- **Cómo se dibuja lo que ven los jugadores** (capa SVG `data-fog-layer`, sin eventos de puntero): las casillas que los jugadores **no ven** llevan un **rayado tenue** (`--wiki-text-muted`, el mismo patrón `HatchPattern` de las salas ocultas; tiras `data-fog-hidden="col,fila,largo"`, no una casilla por elemento); las casillas **mostradas con el pincel** (`data-fog-brush="show"`) llevan tinte y borde **continuo** de `--wiki-accent`; las **tapadas** (`data-fog-brush="hide"`) tinte y borde **punteado** de `--wiki-danger`, para distinguirlas también sin color. Una leyenda de una línea lo explica (`data-paint-legend`). Reemplaza el rayado «sala no revelada» de la 2a: ahora sale de `visibleGrid`, así que se rayan **también los pasillos y el exterior** (mucho más plano que antes en un piso poco revelado; el costo y cómo bajarlo están en la guía).
- **Jugadores:** al elegir la herramienta se abre el panel **«Jugadores»** (`data-token-panel`): una fila por jugador activo de la partida (el nombre del personaje, su color y «sin ficha» / «en el plano» / «en el piso X») con **Poner** (o **Traer**, si su ficha está en otro piso) y **Quitar**; **Poner a todos**; el interruptor **«Revelar al entrar»** (el mismo estado que el de la ficha del grupo, pero se ve **uno solo** según la herramienta) y la lista dice qué jugador está elegido. Elegir un jugador y **tocar una casilla** del plano pone o mueve su ficha ahí; **arrastrar** una ficha la mueve (la casilla sale de la posición del puntero sobre el plano). Soltar fuera del plano o en la misma casilla no hace nada.
- **Las fichas** (`data-token`, `data-token-id`, `data-token-participation`) son círculos con las **iniciales** del nombre y un color de los 8 tokens del tema, estable por orden; el elegido lleva un aro de acento; dos fichas en la misma casilla se reparten alrededor de la casilla para verse las dos. Las fichas se **ven** siempre que se dirige y se **arrastran** solo con la herramienta Jugadores. «Revelar al entrar» (`data-tokens-reveal-on-enter`) revela y marca visitada la sala **al mover** una ficha ya puesta, no al ponerla.
- **«Revelar piso» y «Ocultar piso»** se reutilizan como «todo visible» y «todo oculto» del piso; «Ocultar piso» además **borra el pincel** del piso; «Deshacer» lo devuelve, sin pisar lo pintado después.
- **Cambios optimistas con vuelta atrás** (como la 2a): lo pintado o movido se ve al instante; si el servidor lo rechaza vuelve atrás y sale el aviso (`data-dungeon-error`). Una ficha con algo en vuelo ignora los toques nuevos, y una recién puesta no se puede mover ni quitar hasta que llega su id.

### 3.2j Mazmorras: vista para jugadores (etapa 3)
- **Lista** (`/w/<mundo>/mazmorras` para quien no es GM; entrada «Mazmorras» del menú solo si no está vacía): tarjetas con el nombre de cada mazmorra con algo visible (`aria-label` «Abrir la mazmorra …»); vacía: «Todavía no hay mazmorras para explorar…».
- **Pantalla** (`/w/<mundo>/mazmorras/<id>`): encabezado con el nombre y el botón **«Pantalla completa»** (`aria-pressed`; no se dibuja si el navegador no la admite), pestañas de pisos solo con 2 o más pisos visibles, el **plano** y el panel **«Salas reveladas»**. En pantallas anchas el panel va a la derecha (`lg:w-80`); en el celular, debajo; el plano ocupa el 60 % del alto con desplazamiento. El lado de casilla se **ajusta al recuadro** (`fitCell`; entre 16 y 48 px, hasta 96 en pantalla completa).
- **Plano** (SVG, `role="group"`, `aria-label` «Plano de <mazmorra>, piso <piso>»): fondo `--wiki-bg` (oscuro); las casillas visibles llevan el color de suelo con la cuadrícula tenue (`data-visible-run="col,fila,largo"`); cada sala revelada, con su nombre y el ícono de su tipo (`data-room-id`; la del grupo con `data-room-party` y más acento); puertas; pines (`data-pin-id`, `data-pin-resolved`; los resueltos, atenuados y tachados); fichas con iniciales y color por `colorIndex` (`data-token`, `aria-label` «Ficha de <nombre>»). Sin herramientas, sin selección, sin nada de edición. Colores solo de los tokens del tema.
- **Panel «Salas reveladas»** (`data-panel-room`): una tarjeta por sala (la del grupo, primera y con «El grupo está acá»), con tipo, luz, el **texto para leer en voz alta** (o «Esta sala no tiene texto para leer.») y los pines visibles de la sala; «Otros hallazgos» con los pines sin lugar fijo. Los textos del GM son siempre texto, nunca HTML.
- **Pantalla completa** (`data-fullscreen="true"` en el contenedor): llena toda la pantalla (`h-screen w-screen`), el plano se ajusta a lo que queda, el panel pasa a un costado (apaisado, `w-80`) o abajo (vertical, hasta 32 vh) en versión compacta; se sale con Esc o con «Salir de pantalla completa».
- **Sigue al grupo:** cuando el grupo pasa a otro piso que los jugadores ven, la pantalla cambia sola. Un piso elegido a mano se queda hasta el próximo cambio del grupo.
- **Estados:** sin nada visible (el GM lo volvió a ocultar mientras se miraba): «Todavía no se reveló nada de esta mazmorra»; cambiando de piso: «Cargando el piso…»; sin conexión: aviso con borde de advertencia «Sin conexión, mostrando lo último que se vio» (se conserva lo último).
- **Textos:** `es.dungeons.player` (voseo).

### 3.3 Menciones y enlaces
- `[ícono inline 16px] Texto` en `--wiki-link`, sin subrayado; subrayado al hover.
- Hover (300 ms) → tarjeta de vista previa (imagen, primeras líneas, 3 propiedades).
- Página inexistente: `--wiki-link-missing` con clic → "Crear página".
- Página no visible para el jugador: **`???`** en texto plano, sin estilo de enlace ni preview (S-02). Mismo tratamiento en breadcrumbs con ancestros ocultos.

### 3.4 Botones de tirada
- Píldora con borde `--wiki-accent`: ícono de dado + «Ataque con Espada». Tooltip con la fórmula (`1d20 + @fuerza` → `1d20 + 3`).
- Clic: tira. Clic derecho / mantener pulsado (móvil, 400 ms) / ícono ⚙ al hover: **micro-panel**:
  ```
  ┌ Ataque con Espada ─────────── 1d20 + 3 ┐
  │ [+] [−] [×]  [ 3 ]  etiqueta: [ventaja táctica] │
  │ + 3  ventaja táctica             ✕             │
  │ Quién la ve: [Secreta ▾]    Repetir: [1]       │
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
Críticos/pifias resaltados con `--wiki-success`/`--wiki-danger`. **Las tiradas del GM son secretas por defecto** en todos lados (bandeja, dados rápidos y botones del texto o la ficha): los jugadores leen «El GM tiró en secreto». «Quién la ve» está siempre a la vista en la bandeja y vuelve a «Secreta» al cerrarla.

### 3.6 Bloques de ficha
- **Barra**: altura 20 px, relleno de color configurable, texto `actual / máx` centrado; clic → editar número; botones ± al hover.
- **Contador**: `[−] 12 [+]`, clic en número para escribir.
- **Estados**: chips activables (Envenenado, Aturdido…), activo = fondo de color.

---

## 4. Modo Secreto: lenguaje visual (solo GM)

| Visibilidad | Indicador en bloques/filas | Color |
|---|---|---|
| `all` | ninguno | — |
| `gm` | borde izquierdo punteado + candado + fondo tenue rayado | terracota `--vis-gm` |
| `custom` | borde izquierdo liso + fondo tenue + ojo + avatares de personajes (máx. 3 + "+N") | ámbar `--vis-custom` |
| `private` | "Privado" | violeta `--vis-private` |
| (jugador) desconocido para la participación activa | aviso "¡El personaje no sabe esto!" (§4.1) | naranja `--vis-unknown` |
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
- **Página para el GM:** el ícono de la cabecera es un botón que abre su selector. Lo demás va en la **cápsula** pegada abajo (opaca; en el celular, a la izquierda para no chocar con el dado): el ojito con quién la ve, imagen, compartir y «Herramientas del GM». Son ventanitas `HeaderPopover` (hoja inferior en el celular). «Herramientas del GM» es un **cajón** al costado, cerrado al llegar, con una fila por ajuste y «Más» al final; no se cierra al tocar la página, sí con Escape. Copiar el enlace no cambia permisos y, si no la ven todos, va sin el título.
- **Contenido de una carpeta:** galería o tabla (se recuerda en el dispositivo). Lo que no está en ninguna carpeta va en «Sin agrupar», al final de la lista, con filtros por tipo. Una carpeta con todo oculto dice lo mismo que una vacía; «Relacionado» y «Conexiones» no se dibujan si no hay nada que ver.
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
- **Líneas de tiempo:** el nombre de la línea es una pastilla que abre el menú de líneas, con la Global arriba (la que se llama «Global» o como el mundo) y «Ver todas en paralelo» (`?vista=todas`): una fila por línea, misma escala, filtros por línea, eras y (GM) campaña o partida. Solo para mirar.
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

- **UI de la app:** Phosphor 2.1.1 (MIT), grosor normal; la versión rellena (`…FillIcon`) marca lo elegido y va en los pines. **Sin emojis en la interfaz** (los que alguien ponga en su contenido se respetan).
- Cada ícono es un archivo de `src/components/icons/`, generado. Para sumar uno: agregar su nombre a `scripts/iconos/lista.json` y correr `scripts/iconos/generar.mjs`. No instalar `@phosphor-icons/react` (trae los seis grosores de cada uno).
- Sin etiqueta, el ícono es decorativo (`aria-hidden`); un botón de solo ícono lleva su `aria-label`.
- **Ícono de una página:** galería de 60 íconos de rol (Phosphor, grosor relleno) en Personajes, Lugares, Objetos, Criaturas y Lore, con buscador; o una imagen subida; o un emoji, detrás de «Más». Los de la galería toman el color del texto y salen de un solo archivo (`public/iconos-pagina.svg`). Para sumar uno: `scripts/iconos/galeria.json`, `src/lib/theme/page-icon-gallery.ts` y su nombre en `es.ts`, y correr el generador. Una clave guardada no se renombra ni se borra.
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
- Foco visible siempre (anillo `--wiki-focus`), y nunca debajo de un botón flotante (`scroll-pb` en los paneles).
- Los enlaces dentro del texto llevan una raya fina: el color solo no alcanza.
- Con el teclado: lo primero es «Saltar al contenido»; en las filas de pestañas también sirven las flechas, Inicio y Fin (`src/lib/tab-keys.ts`); y en las hojas del celular el foco entra al abrirlas, no se escapa y Escape las cierra.
- Adentro de un `role="tablist"` van solo pestañas: «agregar» o «cerrar» quedan al lado.
- Lo que se toca mide 24 px o más (44 en pantallas táctiles, donde ya estaba).
- **La cuida `e2e/accesibilidad.spec.ts`** (axe, WCAG 2.2 AA) en la ficha, los dados, el diario, la lectura y la app sin conexión, con el tema de fábrica y uno claro. Una pantalla nueva de esas se suma con una línea.
- Editor de bloques operable por teclado (mover, abrir menú, cambiar visibilidad).
- Imágenes con texto alternativo (campo `caption`/`alt`).
- Resultados de tiradas anunciados con `aria-live="polite"`.

---

## 9. Estados vacíos y de error

- Mundo nuevo: guía de 3 pasos (crear primera página, invitar jugadores, elegir tema).
- Página vacía: placeholder "Escribe `/` para insertar un bloque o elige una plantilla" + lista de plantillas.
- Error al guardar: banda roja persistente en el bloque con "Reintentar"; nunca perder el texto local.
- Página no encontrada / sin acceso: misma pantalla 404 (PERMISSIONS F-20).
