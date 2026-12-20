// Las habilidades que llegaron como notas de la ficha. Al traer una ficha de Notion, cada título de la
// página de habilidades queda como un título «Habilidad: X» seguido de su texto en las notas. La
// pestaña Habilidades las muestra como tarjetas sin cambiar nada guardado: se leen de los bloques.

export type NoteAbility = {
  /** El bloque del título: sirve de clave estable. */
  id: string;
  name: string;
  /** El texto, renglón por renglón, sin las marcas de Markdown que quedaron como texto. */
  lines: string[];
};

type BlockLike = {
  id: string;
  type: string;
  content: Record<string, unknown>;
  children?: readonly BlockLike[];
};

const PREFIX = /^\s*habilidad\s*:\s*/i;
const HEADING = /^heading/;

/** El texto de un nodo de TipTap (o de un texto suelto), con los saltos como renglones. */
export function plainText(node: unknown): string {
  if (typeof node === "string") return node;
  if (!node || typeof node !== "object") return "";
  const record = node as { type?: unknown; text?: unknown; content?: unknown };
  if (record.type === "hardBreak") return "\n";
  if (typeof record.text === "string") return record.text;
  if (!Array.isArray(record.content)) return "";
  const blocky =
    record.type === "doc" || record.type === "bulletList" || record.type === "orderedList";
  return record.content.map(plainText).join(blocky ? "\n" : "");
}

function blockText(block: BlockLike): string {
  const content = block.content;
  return plainText(content.rich ?? content.text ?? "").trim();
}

function cleanLine(line: string): string {
  return line
    .replace(/\*\*|__/g, "")
    .replace(/^\s*[-*•]\s+/, "• ")
    .trim();
}

export function noteAbilities(blocks: readonly BlockLike[]): NoteAbility[] {
  const out: NoteAbility[] = [];
  let current: NoteAbility | null = null;
  for (const block of blocks) {
    if (HEADING.test(block.type)) {
      const title = blockText(block);
      if (PREFIX.test(title)) {
        current = { id: block.id, name: title.replace(PREFIX, "").trim(), lines: [] };
        if (current.name) out.push(current);
        else current = null;
        continue;
      }
      current = null;
      continue;
    }
    if (!current) continue;
    for (const line of blockText(block).split("\n").map(cleanLine)) {
      if (line) current.lines.push(line);
    }
  }
  return out;
}

/** Para buscar: el nombre y todo el texto, sin mayúsculas ni tildes. */
export function matchesNoteAbility(ability: NoteAbility, query: string): boolean {
  const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const wanted = fold(query.trim());
  if (!wanted) return true;
  return fold(`${ability.name} ${ability.lines.join(" ")}`).includes(wanted);
}
