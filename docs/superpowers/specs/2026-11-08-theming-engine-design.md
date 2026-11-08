# F7 — Theming Engine (temas de mundo y de campaña)

Fecha: 2026-11-08. Estado: aprobada e implementada (2026-11-08).

## Objetivo

Que el GM pueda darle a su mundo **su propio aspecto** (colores, fondo, tipografías, forma de los paneles) y que **cada
campaña** parta de ese aspecto y cambie solo lo que quiera, de modo que la misma página de lore común se vea distinta según
la campaña desde la que se lee. Se edita con **vista previa en vivo**, avisa cuando algo queda ilegible y trae estilos
listos para empezar. Requisitos: THEME-01, 01b, 02, 03, 04, 05, 07, y de los P2: parte de 06 (forma), 08 (estilos) y 09
(exportar/importar). No hay CSS libre en ningún punto.

## Decisiones tomadas (con el usuario, 2026-11-08)

- **Alcance:** lo del roadmap **más** la forma de los paneles (radio, grosor, sombra), nueve estilos listos y exportar /
  importar un tema como archivo. **Queda fuera** el marco ornamental de imagen (9-slice) y las fuentes subidas.
- **Qué cambia el tema:** **todo lo que se ve dentro del mundo** (menús, barras, páginas, fichas, dados). Fuera del mundo
  (portada, inicio de sesión, «Mis mundos») no cambia. Casi todo el código ya usa los tokens de color; solo cinco
  superposiciones oscuras (`bg-black/50`) tienen un color fijo y siguen así a propósito.
- **Íconos inline:** un emoji **o** una imagen pequeña subida, que acompaña a toda mención y enlace a esa página.
- **Fuentes:** una **lista curada** (unas 16) para títulos y para el cuerpo.
- **Dónde se edita:** sección **Temas** dentro de **Ajustes** (solo GM), una pestaña por campaña.
- **Cuándo se ve un cambio guardado:** al **cambiar de página o recargar**; no en vivo.
- **Interruptor personal:** cada persona puede elegir «usar siempre el aspecto estándar», en la **barra superior del mundo**;
  se guarda en su perfil y vale en todos sus dispositivos.
- **Fondo con imagen:** detrás de **toda la pantalla del mundo**, fijo, con una capa del color de fondo encima (opacidad
  regulable).
- **Un estilo listo aplicado en una campaña reemplaza todo** lo que esa campaña tenía cambiado.
- **Estilos listos (9):** Fantasía oscura (el actual), Pergamino, Sci-fi, Terror, Pixel, Steampunk, Bosque, Marítimo y
  Cyberpunk.

## Cómo se decide qué tema ve cada persona

El tema mostrado es **el del mundo con encima el diferencial de la campaña del contexto**:

| Quien mira | Campaña del contexto |
|---|---|
| Jugador | La de su **participación activa** |
| GM | La de la **partida en curso** (si no hay, solo el tema del mundo) |
| GM en «Ver como…» | La de la participación que está viendo |

Si la persona apagó los temas (interruptor personal), no se aplica ninguno y se ve el aspecto estándar.

## Modelo de datos

### `themes` (nueva)

| Columna | Qué guarda |
|---|---|
| `world_id`, `campaign_id` | `campaign_id` nulo = tema base del mundo. Única por `(world_id, coalesce(campaign_id))`. Se borra con su mundo o su campaña |
| `colors jsonb` | Hasta 14 colores `{clave: "#rrggbb"}`: `bg`, `canvas`, `panel_bg`, `panel_border`, `panel_header_bg`, `panel_header_fg`, `text`, `text_muted`, `link`, `link_missing`, `accent`, `success`, `warning`, `danger` |
| `fonts jsonb` | `{display, body}`: identificadores de la lista curada |
| `shape jsonb` | `{radius: 0–24, borderWidth: 0–4, shadow: "none" \| "soft" \| "strong"}` |
| `background jsonb` | `{assetId, fit: "cover" \| "repeat" \| "center", veil: 0–100, fixed: bool}` |
| `preset` | De qué estilo listo partió (solo informativo) |
| `updated_by`, `updated_at` | Auditoría |

La fila del mundo guarda el tema completo; la de una campaña guarda **solo las claves que cambia**, y lo demás se hereda en
vivo (si el GM cambia después el tema del mundo, las campañas siguen lo que no tocaron). Los mundos existentes no tienen
fila: se ven con los valores de fábrica, que son los de «Fantasía oscura» de hoy.

### Otros cambios

- **Ícono de imagen sin columna nueva:** `pages.icon` ya viaja por todas las funciones que devuelven páginas (menciones, búsqueda,
  backlinks, colecciones, vista previa) y ya se filtra por quien mira. Se guarda ahí como `asset:<uuid>` (el emoji sigue
  siendo el texto de siempre) y se relaja el límite de 16 letras para ese formato. Así la imagen llega a todos esos lugares
  sin tocar ninguna de esas funciones, y se oculta junto con la página.
- `profiles.use_world_themes boolean not null default true`.
- `can_read_asset` suma dos casos: la imagen de **fondo** de un tema (la puede leer cualquier miembro de ese mundo, no es
  secreta) y la imagen de **ícono** de una página que la persona **puede ver**.

## Permisos

- **Leer:** cualquier miembro del mundo lee las filas de `themes` de su mundo (un tema no es secreto).
- **Escribir:** solo con funciones `security definer`, solo el GM: `save_theme(world, campaign, colors, fonts, shape,
  background, preset)` y `delete_theme_campaign(world, campaign)` («volver a heredar todo»). La función valida que la
  campaña sea del mundo, que las claves estén en la lista permitida, que los colores sean `#rrggbb`, que los números estén en
  rango, que el fondo sea una imagen de **ese** mundo y que la fuente esté en la lista. «Ver como…» no puede guardar.
- **Auditoría:** `themes` usa el mismo disparador de auditoría que el resto.
- **Interruptor personal:** `set_use_world_themes(boolean)` cambia solo el perfil propio.
- **Íconos:** una mención a una página que la persona no puede ver sigue siendo «???» y **no lleva ícono ni imagen**; una
  imagen de ícono nunca se firma para quien no puede ver la página. Lo cubre el canario.

## Aplicación al renderizar

1. `getWorldTheme(world, campaignId)` lee las dos filas, las mezcla (campaña sobre mundo sobre fábrica) y valida el
   resultado con el mismo esquema de Zod que la base.
2. `buildThemeCss(theme)` produce un único bloque `:root { --wiki-…: …; }` **solo** con claves permitidas y valores que
   pasan una verificación estricta (colores `#rrggbb`, números acotados, fuentes por identificador). Nada del tema se
   concatena como texto libre: un valor que no valide se descarta y queda el de fábrica. Se prueba con intentos de inyección.
3. El layout del mundo escribe ese bloque en un `<style>` **antes** de enviar la página, así que no hay parpadeo. Un
   `router.refresh()` lo actualiza al guardar.
4. El esquema de color del navegador (`color-scheme`) se calcula según la luminosidad del fondo (claro u oscuro), para que
   los controles nativos y las barras de desplazamiento no desentonen en Pergamino.
5. **Fondo:** una URL estable `/w/<mundo>/tema/fondo` (ruta con sesión que comprueba el permiso y redirige a una URL firmada
   corta). Una URL firmada directa vencería a la hora con la página abierta.
6. **Forma:** el radio ya pasa por `--wiki-radius`. El grosor y la sombra se aplican a las superficies de contenido (paneles,
   infobox, tablas, tarjetas) mediante una clase común; no a todos los bordes de la app.

## Fuentes

Una lista curada en `src/lib/theme/fonts.ts` (identificador, nombre, categoría) con 19 fuentes libres de Google Fonts:
serif de lectura (Lora, EB Garamond, Cormorant Garamond, Merriweather, Playfair Display, Roboto Slab), de fantasía
(Cinzel, MedievalSharp, Uncial Antiqua, Almendra, IM Fell English), de máquina y sci-fi (Special Elite, Orbitron, Rajdhani),
manuscrita (Caveat), de terror (Creepster) y de píxeles (Press Start 2P, VT323), más Inter para el cuerpo. Se incorporan con
`next/font/google` (se descargan al construir y se sirven desde la app: **la app no le pide nada a Google mientras se
navega**) con `preload: false`, así que el navegador solo baja las que el tema realmente usa. La lista exacta se ajusta en el
plan.

## El editor (Ajustes → Temas)

Solo escritorio; en el móvil se muestra un aviso (como el resto de la edición avanzada de DESIGN §1).

- Pestañas: **Mundo** y una por campaña (sin las de la papelera).
- Controles agrupados: **Colores** (fondo y lienzo · paneles · texto y enlaces · acento y estados), **Fondo** (subir imagen,
  ajuste, capa, fijo), **Fuentes** (títulos y cuerpo), **Forma** (radio, borde, sombra) y **Estilos listos**.
- En una campaña cada control dice **«heredado del mundo»** o **«cambiado»** y se puede **volver a heredar**; además un botón
  «Volver a heredar todo».
- **Vista previa en vivo** de una página de ejemplo (panel, infobox, tabla, mención con ícono, callout y botón de dados) con
  las variables aplicadas a un contenedor, sin tocar el resto de la pantalla.
- **Validador de contraste** (WCAG AA): avisa, sin bloquear, cuando falla alguna pareja (texto sobre lienzo y panel, texto
  secundario, enlaces, texto de cabecera, acento y estados). Cada aviso muestra la proporción y qué colores intervienen.
- **Guardar** publica; **Restablecer** descarta lo no guardado; **Exportar** baja un `.json`; **Importar** lo lee, lo valida,
  muestra los errores en español y, si es válido, lo carga como borrador (la imagen de fondo no viaja en el archivo).
- Los nueve estilos están definidos en código (`src/lib/theme/presets.ts`) y una prueba comprueba que **todos cumplen AA**.

## Íconos inline

Cada página puede tener emoji **o** imagen. Hoy no hay pantalla para elegir el ícono (solo viene de plantillas y de la semilla): esta fase agrega un selector en la página (emoji, subir imagen o quitar). La imagen se sube
como las demás del mundo (se comprime y se guarda su miniatura) y se muestra pequeña (≈ 1.2 em) junto a cada mención y
enlace hacia esa página: en el texto, las infoboxes, las tablas, los resultados de búsqueda y los backlinks. La imagen se pide por una ruta estable `/w/<mundo>/imagen/<id>` que comprueba el permiso y redirige a una URL firmada corta.

## Pruebas

- **Vitest:** esquema y mezcla herencia (campaña sobre mundo); `buildThemeCss` con valores válidos y con intentos de inyección
  (`;}</style>`, `url(…)`, claves desconocidas); contraste con casos conocidos; los nueve estilos cumplen AA y validan contra el
  esquema; exportar/importar (ida y vuelta, archivo roto, versión desconocida); componentes del editor (herencia, avisos).
- **pgTAP:** lectura de miembros y no miembros; solo el GM guarda; validaciones de `save_theme` (color malo, clave desconocida,
  campaña de otro mundo, fondo de otro mundo, fuente fuera de lista); «volver a heredar»; el fondo lo lee un miembro y no uno
  de afuera; el ícono de una página oculta no se firma; `set_use_world_themes`.
- **e2e:** el GM cambia un color y Ana lo ve al recargar; una campaña cambia solo el acento y se ve solo en su partida; el
  interruptor personal devuelve el aspecto estándar; exportar e importar; **canario**: el ícono de una página que Ana no ve
  nunca le llega, ni en la mención («???»), ni en búsqueda, ni en backlinks.
- **Semilla** (todo inventado): un tema de mundo distinto del de fábrica y un tema de la campaña «La guerra del norte» que
  solo cambia el acento, una página oculta con un ícono de imagen con nombre `CANARIO-…`.

## Límites y fuera de esta fase

- Máximo una fila por mundo y una por campaña; el fondo y los íconos usan los límites de imágenes que ya existen.
- Fuera: marco ornamental 9-slice, fuentes subidas, cambio de tema en tiempo real, tema por página o por sesión, y
  presets compartidos entre mundos (el archivo exportado cubre ese caso).

## Riesgos

| Riesgo | Mitigación |
|---|---|
| Un valor del tema inyecta CSS | Validar en la base **y** al construir el CSS; solo claves y formatos permitidos; pruebas de inyección |
| Algún componente con color fijo se ve mal en un tema claro | Auditar los pocos colores fijos y probar cada estilo listo en las pantallas principales (revisión visual) |
| El grosor de borde no llega a todos los bordes | Se limita a las superficies de contenido, con una clase común; el resto mantiene 1 px |
| El ícono de una página oculta se filtra por su imagen | Permiso de lectura vía `can_see` de la página + canario |
| Fuentes pesadas | `preload: false`, solo se bajan las usadas; lista corta |
