# Mudanza de una bóveda de Obsidian

Script **de una sola vez**: pasa una bóveda de Obsidian (una partida, un personaje) a la wiki. No tiene contenido real: lee la carpeta cuando se corre. Las pruebas usan una bóveda inventada (`pruebas/boveda-falsa`).

## Cómo se usa

```powershell
# 1. Ensayo: cuenta qué haría. No se conecta a ninguna base.
node scripts/mudanza-obsidian/mudanza.mjs --boveda "<carpeta>" --ensayo

# 2. De verdad (las claves van en variables de entorno, nunca en el comando ni en el repo)
$env:WIKI_URL = "http://127.0.0.1:56321"      # por defecto solo acepta la base de pruebas
$env:WIKI_ANON_KEY = "<clave anon>"
$env:WIKI_GM_EMAIL = "<GM>"; $env:WIKI_GM_PASSWORD = "<clave>"
$env:WIKI_OWNER_EMAIL = "<dueña de la ficha>"; $env:WIKI_OWNER_PASSWORD = "<clave>"   # opcional
node scripts/mudanza-obsidian/mudanza.mjs --boveda "<carpeta>" --mundo <slug> --campana "<nombre>" --partida "<nombre>" --personaje "<nombre>"

# 3. Deshacer todo lo que hizo una corrida
node scripts/mudanza-obsidian/mudanza.mjs --deshacer "<manifiesto.json>"
```

Otra base que no sea la de pruebas exige `--permitir-destino` (lo decide el orquestador). `--crear-estructura` y `--crear-ficha` existen **solo para pruebas**.

Pruebas: `node --test scripts/mudanza-obsidian/pruebas/mudanza.test.mjs` (no necesitan base).

## Permisos

Todo se hace con la sesión de una persona (GM y, si se da, la dueña de la ficha), con las mismas funciones que usa la web: `apply_block_ops`, `create_sheet_item`, `ensure_item_page`, `import_sheet`… Nunca con la clave de servicio. Lo importado nace visible **solo para el GM y la dueña** (`--visibilidad gm` lo deja solo para el GM). `import_sheet` solo acepta a la dueña de la ficha, **o al GM mientras el personaje no tiene jugador**. Con `--sin-jugador` el GM crea el personaje sin jugador (`create_unassigned_character`) y le importa la ficha él mismo, sin sesión de la dueña; después la asigna desde su pantalla y todo pasa a ser de la jugadora (las páginas ya quedan visibles para su participación). Si el personaje ya tiene jugador y no hay sesión de ella, el script deja el archivo `ficha-*.json` (formato `wikirol-ficha/1`) para importarlo desde su pantalla.

## Qué va adónde

| En Obsidian                                                                                                                         | En la wiki                                                                                                                                                                                               |
| ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Carpetas y notas                                                                                                                    | Páginas con jerarquía, dentro de una carpeta raíz, con ámbito de la partida. Una nota que se llama como su carpeta (dentro o al lado) es el texto de esa carpeta. Carpetas sin nada adentro no se crean. |
| `aliases` del frontmatter                                                                                                           | Alias de la página                                                                                                                                                                                       |
| `[[enlaces]]`, `[[nota#título]]`, `![[nota]]`                                                                                       | Menciones (apuntan al bloque del título). Un `![[nota]]` queda como mención, no como contenido pegado.                                                                                                   |
| Títulos, listas (anidadas y de tareas), citas, `> [!callout]`, separadores, negrita, cursiva, tachado, código en línea, enlaces web | Bloques equivalentes                                                                                                                                                                                     |
| Tablas                                                                                                                              | Texto: una línea por fila («Clave: valor» si son dos columnas)                                                                                                                                           |
| Bloques de código                                                                                                                   | Texto con marca de código (el editor todavía no abre bloques de código)                                                                                                                                  |
| Columnas del complemento                                                                                                            | Una sección detrás de otra                                                                                                                                                                               |
| Nota de personaje + tablas de estadísticas                                                                                          | Valores de la ficha (molde Rolleandou), barras de vida y maná, entrenamientos, dinero; datos que el molde no tiene (armadura, edad…) como campos nuevos; «Notas» y aclaraciones como notas de la ficha   |
| Una nota por objeto (frontmatter con `Cantidad`/`Equipado`)                                                                         | Objeto de la ficha (`sheet_items`) con su página de texto                                                                                                                                                |
| `.canvas`                                                                                                                           | Tablero (tarjetas que apuntan a páginas, notas sueltas, conexiones). Solo si la base ya tiene las tablas de tableros; si no, queda pendiente.                                                            |

## Lo que NO tiene lugar (el ensayo lo cuenta)

- Imágenes: no vienen en la carpeta; se descartan (se cuentan).
- Vistas de base de datos (`.base`), plantillas de Obsidian: sin equivalente.
- Alias de un enlace (`[[Nota|texto]]`): la mención muestra el título de la página.
- `==resaltado==`, tamaños e imágenes de las tarjetas del lienzo, colores y grupos (el grupo pasa a ser una nota con su nombre), la parte `#título` de las tarjetas del lienzo.
- Enlaces a notas que no existen: quedan como texto.
- Habilidades: van como páginas de texto, no como habilidades estructuradas de la ficha (necesitan costos y categorías: revisión humana).
- Espacios de equipo y objetos equipados: los espacios ya vienen en el molde; los objetos equipados quedan equipados **sin espacio asignado**.
- Rarezas fuera del molde (por ejemplo números): se conservan tal cual.

## Qué depende de otras ramas

- **Tableros** (`claude/tableros-unidos-9d078b`): sin sus tablas, el lienzo queda pendiente y no se crea. La parte de tableros se escribió contra esa migración pero no se probó contra una base que la tenga.
- **Inventario por bases** (spec `claude/spec-bases-de-datos-ae0c05`): hoy los objetos usan el inventario que ya está publicado. Cuando cambie, solo hay que reescribir `lib/inventario.mjs` y el paso «Objetos» de `lib/ejecutar.mjs`.
