import type { BlockDraft, ImportPlan, PageDraft } from "./types";

// El texto de una página como texto simple (para el mapa de la IA y para pasarle la ficha a la IA).

type Node = { type?: string; text?: string; content?: Node[]; attrs?: Record<string, unknown> };

function inline(node: Node | undefined, titles: Map<string, string>): string {
  if (!node) return "";
  if (node.type === "text") return node.text ?? "";
  if (node.type === "hardBreak") return "\n";
  if (node.type === "mention") {
    const key = node.attrs?.page_key as string | undefined;
    return `[[${(key && titles.get(key)) || "página"}]]`;
  }
  return (node.content ?? []).map((child) => inline(child, titles)).join("");
}

const PREFIX: Record<string, string> = {
  heading_1: "# ",
  heading_2: "## ",
  heading_3: "### ",
  bulleted_item: "- ",
  numbered_item: "1. ",
  quote: "> ",
};

/** Una línea por bloque; los hijos van con sangría. */
export function blocksText(blocks: BlockDraft[], titles: Map<string, string>): string {
  const depth = new Map<number, number>();
  const lines: string[] = [];
  for (const block of blocks) {
    const level = block.parentTempId === null ? 0 : (depth.get(block.parentTempId) ?? 0) + 1;
    depth.set(block.tempId, level);
    let line: string;
    if (block.type === "code") line = String(block.content.code ?? "");
    else if (block.type === "divider") line = "---";
    else if (block.type === "image")
      line = `[imagen${block.content.caption ? `: ${String(block.content.caption)}` : ""}]`;
    else {
      const body = inline(block.content.rich as Node | undefined, titles);
      const mark = block.type === "todo_item" ? (block.content.checked ? "[x] " : "[ ] ") : "";
      line = (PREFIX[block.type] ?? "") + mark + body;
    }
    lines.push("  ".repeat(level) + line);
  }
  return lines.join("\n");
}

export const titlesOf = (pages: PageDraft[]) => new Map(pages.map((p) => [p.key, p.title]));

/** Los hijos de una página, a cualquier profundidad (sin ella). */
export function descendants(plan: Pick<ImportPlan, "pages">, key: string): PageDraft[] {
  const out: PageDraft[] = [];
  const walk = (parent: string) => {
    for (const page of plan.pages) {
      if (page.parentKey === parent) {
        out.push(page);
        walk(page.key);
      }
    }
  };
  walk(key);
  return out;
}

export const FICHA_TEXT_LIMIT = 150_000;

/** El texto de la página de la ficha y de sus subpáginas, con un título por página. Corta en el tope y avisa si cortó. */
export function fichaText(plan: ImportPlan, key: string): { text: string; cut: boolean } | null {
  const root = plan.pages.find((p) => p.key === key);
  if (!root) return null;
  const titles = titlesOf(plan.pages);
  const parts = [root, ...descendants(plan, key)].map(
    (page) => `=== ${page.title} ===\n${blocksText(page.blocks, titles)}`,
  );
  const text = parts.join("\n\n");
  return text.length > FICHA_TEXT_LIMIT
    ? { text: text.slice(0, FICHA_TEXT_LIMIT), cut: true }
    : { text, cut: false };
}
