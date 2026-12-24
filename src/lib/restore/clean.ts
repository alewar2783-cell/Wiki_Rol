import { type BlockType, blockContentSchemas } from "@/lib/blocks/schema";

// Lo que trae un ZIP pasa por las mismas reglas que lo escrito a mano: el contenido de cada bloque, según su tipo, y los
// enlaces, solo a direcciones que el editor deja poner. Los temas los revisa la base (`theme_problem`).

export type Row = Record<string, unknown>;

export const isRow = (value: unknown): value is Row =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// Las mismas que acepta el editor (`isAllowedUri` de TipTap)
const SCHEMES = new Set(
  "http https ftp ftps mailto tel callto sms cid xmpp".split(" ").map((name) => `${name}:`),
);

export function safeHref(href: unknown): boolean {
  if (typeof href !== "string") return false;
  // El navegador ignora los espacios y los caracteres de control: «java\nscript:» también corre
  const clean = [...href].filter((c) => c > " " && !(c >= "\u007f" && c <= "\u00a0")).join("");
  const scheme = /^[^/?#:]*:/.exec(clean)?.[0].toLowerCase();
  return scheme === undefined || SCHEMES.has(scheme);
}

/** Saca los enlaces peligrosos de un texto con formato; el texto queda. */
function cleanLinks(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(cleanLinks);
  if (!isRow(value)) return value;
  const out: Row = {};
  for (const [key, inner] of Object.entries(value)) {
    out[key] =
      key === "marks" && Array.isArray(inner)
        ? inner
            .filter(
              (mark) =>
                !isRow(mark) ||
                mark.type !== "link" ||
                (isRow(mark.attrs) && safeHref(mark.attrs.href)),
            )
            .map(cleanLinks)
        : cleanLinks(inner);
  }
  return out;
}

const isBlockType = (type: unknown): type is BlockType =>
  typeof type === "string" && Object.hasOwn(blockContentSchemas, type);

/** Un bloque válido. Si el contenido no sirve para su tipo, queda vacío; un tipo desconocido pasa a ser un párrafo. */
function cleanBlock(block: Row): { block: Row; emptied: boolean } {
  const { type } = block;
  if (!isBlockType(type)) {
    return { block: { ...block, type: "paragraph", content: {} }, emptied: true };
  }
  const content = cleanLinks(block.content ?? {});
  return blockContentSchemas[type].safeParse(content).success
    ? { block: { ...block, content }, emptied: false }
    : { block: { ...block, content: {} }, emptied: true };
}

/** Limpia las filas de una tabla. `emptied`: cuántos bloques quedaron vacíos. */
export function cleanRows(table: string, rows: Row[]): { rows: Row[]; emptied: number } {
  let emptied = 0;
  const one = (raw: unknown): Row => {
    const { block, emptied: bad } = cleanBlock(isRow(raw) ? raw : {});
    if (bad) emptied += 1;
    return block;
  };
  if (table === "blocks") {
    const cleaned = rows.map(one);
    return { rows: cleaned, emptied };
  }
  if (table === "templates") {
    const cleaned = rows.map((row) =>
      Array.isArray(row.blocks) ? { ...row, blocks: row.blocks.map(one) } : row,
    );
    return { rows: cleaned, emptied };
  }
  return { rows, emptied };
}
