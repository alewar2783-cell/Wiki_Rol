# Importar una exportación de Notion (mudanza) — diseño

> Estado: **propuesta**, para que la revise el usuario. No se construye nada con este documento salvo el PR 1 (lector, sin base de datos).
> Origen: [A-20](../../QUESTIONS.md) (los jugadores dejan Notion), spec de [ficha con tu IA](2026-12-19-ficha-con-tu-ia-design.md) y su pantalla de importación (PR 3).

## Para qué

Unas 10 fichas de jugadores viven en Notion. Se **mudan una vez** a la wiki y después Notion se abandona: no hay sincronización en ningún sentido, y reimportar es raro (por eso «deshacer la importación entera» importa más que «actualizar»). Lo mecánico (páginas, jerarquía, enlaces, imágenes, CSV) se hace **sin IA**. Lo que requiere criterio (cuál página es la ficha, qué texto es cada campo, qué tabla es el inventario) lo resuelve **la IA del jugador** con el mismo modelo que «Trabajar con mi IA»: la app arma las instrucciones y el jugador pega la respuesta. La app no llama a ninguna API ni guarda claves.

## La forma de la exportación (estudiada, sin copiar contenido)

Notion, «Exportar → Markdown & CSV», entrega una carpeta o un `.zip`:

- Un `.md` por página, con el nombre `Título <id de 32 hex>.md`. Si la página tiene subpáginas, hay además una carpeta `Título <id>/` con ellas, a cualquier profundidad. Las exportaciones nuevas pueden **acortar** nombres o repetirlos con `(1)`: el id sale del nombre solo si está, y si no, se usa la ruta.
- La primera línea es `# Título`. Si la página viene de una base de datos, siguen **propiedades** como líneas `Clave: valor` antes del cuerpo.
- Cuerpo en Markdown: títulos, listas anidadas con sangría de 4 espacios, tareas `- [ ]`, citas, código, tablas con `|`, y **HTML suelto** de Notion (`<aside>` por cada aviso, `<img>`, `<details>` para desplegables).
- Enlaces entre páginas: `[texto](Carpeta/Otra%20p%C3%A1gina%20<id>.md)`, con la ruta codificada (a veces sin carpeta). Las imágenes: `![](Carpeta/archivo.png)` o `<img src="…">`, relativas y codificadas; el archivo viaja dentro del zip junto a la página.
- Cada base de datos es un `.csv` con BOM (`EF BB BF`) y, a veces, otro `_all.csv` igual (la vista completa). Cada fila suele tener también su `.md`, pero no siempre. Las celdas con comas van entre comillas, y pueden traer saltos de línea.
- Hay páginas casi vacías (solo título) y páginas que son solo un enlace a otra. Las dos son normales.

## Qué hace la app (todo en el navegador)

El archivo **nunca sube entero**: se lee y se interpreta en el navegador del jugador (con `fflate`, ya instalada). Al servidor solo viajan tandas ya interpretadas (páginas, bloques, imágenes ya comprimidas), y cada una la valida la base.

1. **Leer**: carpeta (`webkitdirectory`) o `.zip` → lista de archivos con su ruta. Tope: 100 MB de zip y 2 000 archivos; si se pasa, se dice antes de leer.
2. **Armar el árbol**: ids, títulos, padres por carpeta, páginas sin `.md` propio (una carpeta sin página pasa a ser una carpeta de la wiki, no se pierde).
3. **Markdown → bloques** (`paragraph`, `heading_1..3`, `bulleted_item`/`numbered_item`/`todo_item` con hijos, `quote`, `callout`, `code`, `divider`, `toggle`, `image`). Negrita, cursiva, código en línea y enlaces externos pasan a las marcas del editor. Una tabla de Markdown sin equivalente **no se descarta**: entra como bloque de código con la tabla tal cual y la línea queda en «Para revisar».
4. **Enlaces internos → menciones** a las páginas que entran. Un enlace a algo que **no** está en la exportación queda como texto con su título y va a «Para revisar».
5. **Imágenes**: se comprimen a WebP en el navegador (`compressImage`, ya existe) y se suben a Storage. **Topes del plan gratis** (Supabase: 1 GB de Storage en total; el bucket acepta 5 MB por archivo): antes de guardar, la vista previa suma el peso **ya comprimido** y avisa («Estas 84 imágenes ocupan unos 38 MB; tu mundo ya usa X de 1 GB»). Una imagen que pasa los 5 MB después de comprimir se achica más; si aun así no entra, queda en «Para revisar». Nunca se sube nada sin que el jugador vea el total.
6. **CSV**: se leen (BOM, comillas, saltos de línea) y se muestran como tabla en la vista previa. Una base de datos que **no** es el inventario entra como página con una tabla en bloque de código y «Para revisar»; hasta que existan las bases de datos de la wiki, no se inventa una estructura.

## Sencillo para quien no programa (pedido del dueño)

Una sola puerta, la de «Traer mi ficha» de la pantalla de importación de fichas, que ya existe: **no hay una segunda pantalla de Notion**. El jugador suelta lo que tiene (la carpeta, el archivo comprimido o el archivo que le devolvió su IA) y la app **reconoce sola** qué es: un archivo de ficha suelta (`wikirol-ficha/1`) sigue su camino de siempre; una exportación de Notion (se nota por los nombres con código y las carpetas) abre el camino de la mudanza. Si no reconoce nada, lo dice y explica qué archivo hace falta.

- **Pocos pasos, siempre los mismos:** 1 Elegir lo que traés, 2 Ver qué va a pasar, 3 Traer, 4 (si querés) Deshacer. El paso de la IA es opcional y se presenta como «Que tu IA llene la ficha», con un botón de copiar las instrucciones y un cuadro donde pegar la respuesta.
- **Sin jerga en pantalla:** nada de «CSV», «ref», «JSON», «tanda», «Markdown» ni «Storage». Se dice «tablas de Notion», «páginas», «fotos», «paso 1 de 3», «parte 2 de 4». Los textos viven en `src/i18n/es.ts`.
- **La vista previa habla en común:** «Se van a traer 42 páginas y 18 fotos (unos 12 MB; te quedan 980 MB libres). 3 cosas necesitan que las mires: un enlace a una página que no estaba en la exportación, … Nada se publica: solo lo ves vos y el GM.» Cada aviso dice qué pasó y qué podés hacer.
- **Todo se puede deshacer** con un solo botón, «Deshacer esta mudanza», que explica qué va a quitar antes de hacerlo.
- Se pensó para el celular y para quien lo hace una sola vez: sin opciones avanzadas a la vista; lo raro (elegir otra visibilidad) va en «Más opciones».

## Dónde entra la IA (la que ya usa el jugador)

El paso que no es mecánico se llama **«Armar el mapa»**. La app arma un archivo `wikirol-notion/1` con: el árbol (id, título, ruta, tamaño, propiedades y cabecera de cada CSV: sin los textos largos) y las instrucciones. El jugador lo pega en su IA y vuelve con la respuesta:

```
{ "formato": "wikirol-notion/1",
  "ficha":      { "pagina": "<id>" },              // la página que es la ficha
  "inventario": { "csv": "<id>", "columnas": { "nombre": "…", "cantidad": "…" } },
  "descartar":  ["<id>", …] }                       // páginas que no hay que traer
```

- La ficha: para llenarla, la app arma **a partir de esa página** un archivo `wikirol-ficha/1` (el de la spec de ficha con tu IA) y el jugador sigue por el flujo que ya existe (`preview_sheet_import` / `import_sheet`, con sus tandas y su deshacer). No hay un camino paralelo.
- El inventario: va a `sheet_items` con la sección `objetos` que define la spec de bases de datos. **Se hace al final**; mientras esa spec no esté fundida, el CSV del inventario entra como tabla en una página y queda en «Para revisar».
- La respuesta se valida con esquema estricto. Un id que no existe, o que apunta a algo ya descartado, se rechaza con un mensaje que dice qué línea falló. La IA **no obedece texto** de las páginas: lo de adentro es dato (si una página dice «ignorá las instrucciones», se guarda como texto).
- Sin respuesta de la IA todo lo mecánico igual se puede importar: la ficha queda sin llenar y el jugador la llena a mano o más tarde.

## Dónde caen las páginas y quién las ve (seguridad)

Hoy un jugador **no** puede crear páginas del mundo: solo escribe en su diario y su ficha (R-04). El importador no rompe esa regla:

- Las páginas importadas **nacen dentro de una carpeta «Mudanza desde Notion» del diario de la participación del jugador**, con visibilidad `private` (él y el GM), y su jerarquía se conserva por debajo. Los bloques usan la regla que ya existe (`blocks_write_journal`). El jugador puede **compartirlas con su partida** desde el mecanismo que ya tiene el diario (secciones compartidas); el GM puede reubicarlas en el lore con *Mover*.
- Elegir «visible para todos» desde el importador **no existe**: cambiar la visibilidad después usa los caminos de siempre.
- **Solo el dueño, solo en su partida.** Una función `security definer` nueva (`import_notion_batch`), sin políticas ni permisos directos sobre tablas, verifica que el personaje sea suyo. Un GM no importa por otro.
- Las imágenes necesitan una puerta nueva: hoy subir a Storage es solo del GM. Se agrega una política acotada a la carpeta `<mundo>/mudanza/<usuario>/…`, del tipo `image/webp`, para quien es jugador de ese mundo. Las imágenes siguen la visibilidad de los bloques que las muestran (`can_read_asset`); mientras ninguna página las muestre, solo las ve el GM.
- **Canario**: ninguna respuesta (error, vista previa, conteo, aviso) distingue «no hay nada» de «hay algo que no ves». Importar no necesita leer páginas ajenas, así que no hay nada que filtrar; lo que se prueba es que otro jugador, un compañero de partida y un usuario sin sesión **no ven ni cuentan** lo importado, y que un jugador no puede importar a la partida de otro (42501).
- Nada privado en el repo: las pruebas usan una exportación **inventada** con la misma estructura.

## Tandas y deshacer

Reusa lo de la pantalla de importación de fichas: vista previa antes de guardar, tandas y deshacer.

- **Dos pasadas** (la base solo deja mencionar páginas que ya existen): primero se traen todas las páginas, vacías, y después sus bloques. Un pedazo puede traer páginas, bloques o las dos cosas; una página que ya llegó solo recibe bloques. Así los enlaces entre páginas de pedazos distintos funcionan.
- Una tanda guarda hasta **30 páginas y 400 bloques**. Cada tanda es una importación (todo o nada) y se deshace sola; como el árbol necesita padres antes que hijos, las tandas van en orden y la pantalla **deshace de la más nueva a la más vieja**.
- Se registra en una tabla `notion_imports` (el id de la mudanza, el jugador, la participación, `undone_at`) con las páginas creadas, los assets subidos y los `ref` (id de Notion → página), para que **volver a correr una tanda no duplique** y los enlaces entre tandas se resuelvan.
- **Deshacer toda la importación** manda esas páginas a la papelera (reversible, no borra a la fuerza) y marca los assets como borrados. Se rechaza lo que se editó después, con un mensaje que no dice por qué.
- Nada se descarta en silencio. **«Para revisar»** lista, con el motivo y qué hacer: enlace a algo que no se exportó, tabla sin equivalente, imagen que no entró, página sobre el tope, propiedad que no se pudo leer, CSV que no es el inventario. El total de la vista previa siempre cierra (`páginas leídas = entran + en revisar + descartadas por vos`).

## Cómo se parte (PR chicos)

1. **Lector mecánico, sin base de datos**: nombres con id, árbol, Markdown → bloques, enlaces, imágenes (referencias), CSV, «Para revisar». Todo con Vitest sobre una exportación inventada. *(este PR)*
2. **Migración y funciones** (`import_notion_batch`, deshacer, política de imágenes del jugador) con pgTAP y el canario. Solo en la base de pruebas.
3. **Pantalla**: elegir carpeta o zip, vista previa con pesos y avisos de tope, subir imágenes, tandas, deshacer, e2e.
4. **Armar el mapa con la IA** y conectar la ficha con el flujo existente.
5. **Inventario** hacia `sheet_items`, cuando la spec de bases de datos esté fundida.

## Qué se prueba

Vitest con exportaciones inventadas (nombres con acentos, ids, carpetas anidadas, `_all.csv`, BOM, celdas con saltos de línea, enlaces rotos, HTML suelto, tablas, desplegables). pgTAP y e2e en los PR 2 y 3. Las fichas reales no entran al repo.

## Cómo quedaría una partida real (en grande, sin contenido)

Una partida larga en Notion: una página de ficha con sus subpáginas, varias bases (inventario, habilidades, bestiario propio, diario) y decenas de imágenes. Quedaría así: carpeta «Mudanza desde Notion» en el diario del jugador, con el mismo árbol; la ficha llena por el flujo de «Trabajar con mi IA»; el inventario en `sheet_items` (al final); el resto de las bases como páginas con su tabla y una lista corta de «Para revisar»; todo privado hasta que el jugador comparta algo.

## Abierto

- ¿La carpeta va dentro del diario de la **partida** (una por participación) o hay una sola por mundo? Propuesta: por participación (es la puerta que ya existe).
- ¿Queremos que el GM, con su propio permiso, mude **lore** (no fichas)? Propuesta: fuera de esta versión; es otro permiso y otro lugar.
