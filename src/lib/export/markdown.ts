// Una página → Markdown (F12a). Funciones puras: el navegador las llama al armar el ZIP.
// El texto rico (TipTap JSON) se recorre a mano porque `plainText` pierde las marcas.

import { tableOf, tableToMarkdown } from "@/lib/blocks/table";

const HIDDEN = "???";

type RichNode = {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
  content?: RichNode[];
};

export type ExportBlock = {
  id: string;
  parent_block_id: string | null;
  type: string;
  content: Record<string, unknown>;
  position: string;
};

export type PageToMarkdownInput = {
  page: {
    id: string;
    title: string;
    icon: string | null;
    kind: "page" | "folder";
    visibility: string;
  };
  collectionTitle: string | null;
  properties: { label: string; value: unknown }[];
  blocks: ExportBlock[];
  pageTitleById: Map<string, string>;
  assetFileById: Map<string, string>;
  /** Carpetas entre `paginas/` y el .md de esta página (0 = directo en `paginas/`). */
  depth?: number;
};

type Ctx = Pick<PageToMarkdownInput, "pageTitleById" | "assetFileById"> & { up: string };

function applyMarks(text: string, marks: RichNode["marks"]): string {
  let out = text;
  for (const mark of marks ?? []) {
    if (mark.type === "code") out = `\`${out}\``;
    else if (mark.type === "bold") out = `**${out}**`;
    else if (mark.type === "italic") out = `*${out}*`;
    else if (mark.type === "strike") out = `~~${out}~~`;
    else if (mark.type === "link" && typeof mark.attrs?.href === "string")
      out = `[${out}](${mark.attrs.href})`;
  }
  return out;
}

function richToMarkdown(node: RichNode | undefined, ctx: Ctx): string {
  if (!node) return "";
  if (node.type === "text") return applyMarks(node.text ?? "", node.marks);
  if (node.type === "hardBreak") return "  \n";
  if (node.type === "mention") {
    const attrs = node.attrs ?? {};
    if (attrs.hidden) return HIDDEN;
    const known = typeof attrs.page_id === "string" ? ctx.pageTitleById.get(attrs.page_id) : null;
    const alias = typeof attrs.alias === "string" ? attrs.alias : "";
    if (known) return alias ? `[[${known}|${alias}]]` : `[[${known}]]`;
    if (alias) return alias;
    return typeof attrs.title === "string" && attrs.title !== "" ? attrs.title : HIDDEN;
  }
  if (node.type === "dice_button") {
    const attrs = node.attrs ?? {};
    return `[${String(attrs.label ?? "")}: ${String(attrs.formula ?? "")}]`;
  }
  return (node.content ?? []).map((child) => richToMarkdown(child, ctx)).join("");
}

const richOf = (block: ExportBlock, ctx: Ctx) =>
  richToMarkdown(block.content.rich as RichNode | undefined, ctx);

const str = (value: unknown) => (typeof value === "string" ? value : "");

/** Las líneas de un bloque (sin sangría) y si es de lista (no lleva línea en blanco después). */
function blockLines(block: ExportBlock, ctx: Ctx): { lines: string[]; list: boolean } {
  const c = block.content;
  const split = (text: string) => text.split("\n");
  switch (block.type) {
    case "paragraph":
      return { lines: split(richOf(block, ctx)), list: false };
    case "heading_1":
      return { lines: split(`# ${richOf(block, ctx)}`), list: false };
    case "heading_2":
      return { lines: split(`## ${richOf(block, ctx)}`), list: false };
    case "heading_3":
      return { lines: split(`### ${richOf(block, ctx)}`), list: false };
    case "bulleted_item":
      return { lines: split(`- ${richOf(block, ctx)}`), list: true };
    case "numbered_item":
      return { lines: split(`1. ${richOf(block, ctx)}`), list: true };
    case "todo_item":
      return {
        lines: split(`- [${c.checked === true ? "x" : " "}] ${richOf(block, ctx)}`),
        list: true,
      };
    case "quote":
      return { lines: split(richOf(block, ctx)).map((l) => `> ${l}`), list: false };
    case "code": {
      const longest = Math.max(0, ...(str(c.code).match(/`+/g) ?? []).map((m) => m.length));
      const fence = "`".repeat(Math.max(3, longest + 1));
      return {
        lines: [`${fence}${str(c.language)}`, ...split(str(c.code)), fence],
        list: false,
      };
    }
    case "table":
      return { lines: tableToMarkdown(tableOf(c)), list: false };
    case "divider":
      return { lines: ["---"], list: false };
    case "image": {
      const file = ctx.assetFileById.get(str(c.asset_id));
      const caption = str(c.caption);
      if (!file) return { lines: [caption || "[Imagen]"], list: false };
      return { lines: [`![${caption}](${ctx.up}archivos/${file})`], list: false };
    }
    case "audio": {
      const file = ctx.assetFileById.get(str(c.asset_id));
      const title = str(c.title) || "Audio";
      if (!file) return { lines: [`> [Audio: ${title}]`], list: false };
      return { lines: [`> [Audio: ${title}](${ctx.up}archivos/${file})`], list: false };
    }
    case "map_embed":
      return { lines: ["> [Mapa]"], list: false };
    default:
      return { lines: [`> [Bloque ${block.type}: ver datos/blocks.json]`], list: false };
  }
}

function renderLevel(
  parentId: string | null,
  byParent: Map<string | null, ExportBlock[]>,
  ctx: Ctx,
  indent: string,
): string[] {
  const out: string[] = [];
  for (const block of byParent.get(parentId) ?? []) {
    const { lines, list } = blockLines(block, ctx);
    for (const line of lines) out.push(line === "" ? "" : indent + line);
    if (list) {
      // un hijo de lista se anida por el ancho de su marcador ("- " = 2, "1. " = 3)
      const width = block.type === "numbered_item" ? 3 : 2;
      out.push(...renderLevel(block.id, byParent, ctx, indent + " ".repeat(width)));
    } else {
      // fuera de una lista los hijos van al mismo nivel, después de una línea en blanco
      out.push("", ...renderLevel(block.id, byParent, ctx, indent));
    }
  }
  return out;
}

/** Los bloques de una página → Markdown, sin encabezado. */
export function blocksToMarkdown(
  blocks: readonly ExportBlock[],
  ctx: Ctx = { pageTitleById: new Map(), assetFileById: new Map(), up: "" },
): string {
  const byParent = new Map<string | null, ExportBlock[]>();
  for (const block of blocks) {
    const list = byParent.get(block.parent_block_id) ?? [];
    list.push(block);
    byParent.set(block.parent_block_id, list);
  }
  for (const list of byParent.values())
    list.sort((a, b) => (a.position < b.position ? -1 : a.position > b.position ? 1 : 0));
  return renderLevel(null, byParent, ctx, "").join("\n").trimEnd();
}

const yamlValue = (value: unknown) => {
  if (typeof value === "string") return JSON.stringify(value);
  return JSON.stringify(value ?? null);
};

export function pageToMarkdown(input: PageToMarkdownInput): string {
  const ctx: Ctx = {
    pageTitleById: input.pageTitleById,
    assetFileById: input.assetFileById,
    up: "../".repeat((input.depth ?? 0) + 1),
  };

  const front = ["---", `title: ${JSON.stringify(input.page.title)}`];
  if (input.collectionTitle !== null)
    front.push(`collection: ${JSON.stringify(input.collectionTitle)}`);
  front.push(`visibility: ${input.page.visibility}`);
  for (const p of input.properties)
    front.push(`${p.label.replace(/[\r\n:]+/g, " ")}: ${yamlValue(p.value)}`);
  front.push("---", "");

  return `${front.join("\n")}\n${blocksToMarkdown(input.blocks, ctx)}\n`;
}
