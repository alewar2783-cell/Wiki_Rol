import { es } from "@/i18n/es";
import type { BlockType } from "./schema";

// Los bloques que se pueden insertar con el menú "/" (ED-04) y a los que se puede convertir uno
// de texto (ED-03). Los contenedores, imágenes, etc. se suman en las próximas partes de la F2.

export type CatalogItem = { type: BlockType; label: string; keywords: string[] };

export const blockCatalog: CatalogItem[] = [
  { type: "paragraph", label: es.blocks.types.paragraph!, keywords: ["texto", "parrafo", "p"] },
  {
    type: "heading_1",
    label: es.blocks.types.heading_1!,
    keywords: ["h1", "titulo", "encabezado"],
  },
  { type: "heading_2", label: es.blocks.types.heading_2!, keywords: ["h2", "titulo", "subtitulo"] },
  { type: "heading_3", label: es.blocks.types.heading_3!, keywords: ["h3", "titulo"] },
  {
    type: "bulleted_item",
    label: es.blocks.types.bulleted_item!,
    keywords: ["lista", "vinetas", "ul"],
  },
  {
    type: "numbered_item",
    label: es.blocks.types.numbered_item!,
    keywords: ["lista", "numerada", "ol"],
  },
  {
    type: "todo_item",
    label: es.blocks.types.todo_item!,
    keywords: ["tarea", "todo", "casilla", "check"],
  },
  { type: "quote", label: es.blocks.types.quote!, keywords: ["cita", "quote"] },
  {
    type: "divider",
    label: es.blocks.types.divider!,
    keywords: ["separador", "linea", "divisor", "hr"],
  },
];

/** Minúsculas y sin tildes, para que "titulo" encuentre "Título". */
const normalize = (text: string) =>
  text
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");

/** Lo que muestra el menú "/" para lo que se escribió después de la barra. */
export function filterCatalog(query: string): CatalogItem[] {
  const wanted = normalize(query.trim());
  if (!wanted) return blockCatalog;
  return blockCatalog.filter(
    (item) =>
      normalize(item.label).includes(wanted) ||
      item.keywords.some((keyword) => keyword.startsWith(wanted)),
  );
}
