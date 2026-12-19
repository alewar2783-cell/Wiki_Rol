import { es } from "@/i18n/es";
import type { BlockType } from "./schema";

// Los bloques que se pueden insertar con el menú "/" (ED-04) y a los que se puede convertir uno
// de texto (ED-03). Imágenes y demás se suman en las próximas partes de la F2.

export type CatalogItem = {
  /** Identificador de la opción (hay dos de columnas: 2 y 3). */
  key: string;
  type: BlockType;
  label: string;
  keywords: string[];
  /** Solo para columnas: cuántas. */
  columns?: number;
};

export const blockCatalog: CatalogItem[] = [
  {
    key: "paragraph",
    type: "paragraph",
    label: es.blocks.types.paragraph!,
    keywords: ["texto", "parrafo", "p"],
  },
  {
    key: "heading_1",
    type: "heading_1",
    label: es.blocks.types.heading_1!,
    keywords: ["h1", "titulo", "encabezado"],
  },
  {
    key: "heading_2",
    type: "heading_2",
    label: es.blocks.types.heading_2!,
    keywords: ["h2", "titulo", "subtitulo"],
  },
  {
    key: "heading_3",
    type: "heading_3",
    label: es.blocks.types.heading_3!,
    keywords: ["h3", "titulo"],
  },
  {
    key: "bulleted_item",
    type: "bulleted_item",
    label: es.blocks.types.bulleted_item!,
    keywords: ["lista", "vinetas", "ul"],
  },
  {
    key: "numbered_item",
    type: "numbered_item",
    label: es.blocks.types.numbered_item!,
    keywords: ["lista", "numerada", "ol"],
  },
  {
    key: "todo_item",
    type: "todo_item",
    label: es.blocks.types.todo_item!,
    keywords: ["tarea", "todo", "casilla", "check"],
  },
  { key: "quote", type: "quote", label: es.blocks.types.quote!, keywords: ["cita", "quote"] },
  {
    key: "divider",
    type: "divider",
    label: es.blocks.types.divider!,
    keywords: ["separador", "linea", "divisor", "hr"],
  },
  {
    key: "code",
    type: "code",
    label: es.blocks.types.code!,
    keywords: ["codigo", "code", "programa", "fragmento"],
  },
  {
    key: "table",
    type: "table",
    label: es.blocks.types.table!,
    keywords: ["tabla", "filas", "cuadricula", "table"],
  },
  {
    key: "image",
    type: "image",
    label: es.blocks.types.image!,
    keywords: ["imagen", "foto", "dibujo"],
  },
  {
    key: "audio",
    type: "audio",
    label: es.blocks.types.audio!,
    keywords: ["audio", "musica", "sonido", "voz"],
  },
  {
    key: "map_embed",
    type: "map_embed",
    label: es.blocks.types.map_embed!,
    keywords: ["mapa", "pines", "region"],
  },
  {
    key: "dungeon_embed",
    type: "dungeon_embed",
    label: es.blocks.types.dungeon_embed!,
    keywords: ["mazmorra", "dungeon", "salas"],
  },
  {
    key: "collection_view",
    type: "collection_view",
    label: es.blocks.types.collection_view!,
    keywords: ["coleccion", "tabla", "galeria", "base de datos", "bestiario"],
  },
  // F5.2: bloques de ficha (ED-07)
  {
    key: "counter",
    type: "counter",
    label: es.blocks.types.counter!,
    keywords: ["contador", "numero", "ficha", "puntos"],
  },
  {
    key: "progress",
    type: "progress",
    label: es.blocks.types.progress!,
    keywords: ["barra", "vida", "mana", "cordura", "progreso", "ficha"],
  },
  {
    key: "status_list",
    type: "status_list",
    label: es.blocks.types.status_list!,
    keywords: ["estados", "condiciones", "casillas", "envenenado", "ficha"],
  },
  {
    key: "formula",
    type: "formula",
    label: es.blocks.types.formula!,
    keywords: ["formula", "calculo", "modificador", "ficha", "variable"],
  },
  {
    key: "callout",
    type: "callout",
    label: es.blocks.types.callout!,
    keywords: ["aviso", "callout", "alerta", "nota"],
  },
  {
    key: "toggle",
    type: "toggle",
    label: es.blocks.types.toggle!,
    keywords: ["desplegable", "toggle", "plegable"],
  },
  {
    key: "panel",
    type: "panel",
    label: es.blocks.types.panel!,
    keywords: ["panel", "caja", "recuadro"],
  },
  {
    key: "columns_2",
    type: "columns",
    label: es.blocks.types.columns_2!,
    keywords: ["columnas", "2"],
    columns: 2,
  },
  {
    key: "columns_3",
    type: "columns",
    label: es.blocks.types.columns_3!,
    keywords: ["columnas", "3"],
    columns: 3,
  },
];

/** Minúsculas y sin tildes, para que "titulo" encuentre "Título". */
const normalize = (text: string) =>
  text
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");

/**
 * Lo que muestra el menú "/" para lo que se escribió después de la barra. Primero lo que
 * empieza igual ("2" → "2 columnas"), luego por palabra clave, y al final lo que solo lo contiene.
 */
export function filterCatalog(query: string): CatalogItem[] {
  const wanted = normalize(query.trim());
  if (!wanted) return blockCatalog;
  const rank = (item: CatalogItem) => {
    const label = normalize(item.label);
    if (label.startsWith(wanted)) return 0;
    if (item.keywords.some((keyword) => keyword.startsWith(wanted))) return 1;
    if (label.includes(wanted)) return 2;
    return 3;
  };
  return blockCatalog
    .map((item) => ({ item, score: rank(item) }))
    .filter(({ score }) => score < 3)
    .sort((a, b) => a.score - b.score)
    .map(({ item }) => item);
}
