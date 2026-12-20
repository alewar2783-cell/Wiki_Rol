// Formas compartidas del importador de Notion. Todo es dato plano: no toca la base.

export type Entry = { path: string; data: Uint8Array };

/** Un nodo del texto enriquecido del editor (TipTap), en su forma de JSON. */
export type InlineNode = {
  type: string;
  text?: string;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
  attrs?: Record<string, unknown>;
};

/** Una mención a otra página importada: se resuelve a un id real al guardar. */
export type MentionTarget = { pageKey: string };

export type BlockDraft = {
  /** Identificador temporal dentro de la página (el orden de aparición). */
  tempId: number;
  parentTempId: number | null;
  type: string;
  content: Record<string, unknown>;
  /** Solo en `image`: de dónde sale el archivo dentro de la exportación. */
  assetPath?: string;
};

export type ReviewKind =
  | "enlace_sin_destino"
  | "enlace_a_archivo"
  | "tabla"
  | "imagen_externa"
  | "imagen_faltante"
  | "base_de_datos"
  | "csv_repetido"
  | "archivo_ignorado"
  | "bloque_largo"
  | "indice_omitido"
  | "ficha"
  // Solo de Obsidian
  | "plantilla"
  | "columnas"
  | "ancla_perdida"
  | "alias_perdido"
  | "incrustado"
  | "codigo_como_texto"
  | "enlace_ambiguo"
  | "lienzo"
  | "objeto_ajustado";

export type ReviewItem = {
  kind: ReviewKind;
  /** La página afectada, si la hay (su `key`). */
  pageKey?: string;
  /** Un dato corto para mostrar (título o ruta); nunca el texto de la página. */
  detail?: string;
};

export type PageDraft = {
  /** Ruta de su `.md` (o de su carpeta, si es una carpeta sin página propia): única en la exportación. */
  key: string;
  id: string | null;
  title: string;
  kind: "page" | "folder";
  parentKey: string | null;
  /** Orden entre hermanos tal como vienen (por nombre). */
  order: number;
  blocks: BlockDraft[];
  /** Líneas «Clave: valor» al principio de la página (propiedades de una base de datos), para el mapa de la IA. */
  properties: { key: string; value: string }[];
  /** El Markdown del cuerpo, sin la línea del título (para armar la ficha). Solo páginas de texto. */
  source?: string;
};

export type TableDraft = {
  path: string;
  id: string | null;
  title: string;
  parentKey: string | null;
  columns: string[];
  rows: string[][];
};

export type AssetDraft = {
  path: string;
  bytes: number;
  mime: string;
  pageKeys: string[];
};

export type ImportPlan = {
  pages: PageDraft[];
  tables: TableDraft[];
  assets: AssetDraft[];
  review: ReviewItem[];
  /** Cuántos archivos tenía la exportación y cuántos se leyeron (la cuenta tiene que cerrar). */
  stats: { files: number; pages: number; tables: number; assets: number; ignored: number };
};
