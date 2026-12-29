// El texto de la IA, partido para dibujarlo. A propósito entiende poco: ni imágenes ni enlaces a otros sitios. Una página de la
// wiki con órdenes escondidas podría hacer que la IA arme una dirección con datos adentro, y una imagen la abriría sola.

export type Inline =
  | { kind: "text" | "bold" | "italic" | "code"; text: string }
  | { kind: "page"; text: string; id: string };
export type Block =
  | { kind: "heading"; inline: Inline[] }
  | { kind: "paragraph"; inline: Inline[] }
  | { kind: "list"; ordered: boolean; items: Inline[][] };

const ID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const INLINE = new RegExp(
  [
    `\\[\\[([^\\]|]+)\\|(${ID})\\]\\]`, // [[Título|id]]
    `\\[\\[([^\\]|]+)\\]\\](?:\\s*\\(id (${ID})\\))?`, // [[Título]] (id …)
    "\\*\\*(.+?)\\*\\*",
    "`([^`]+)`",
    "\\*([^*\\s][^*]*)\\*",
  ].join("|"),
  "gi",
);

export function parseInline(line: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const match of line.matchAll(INLINE)) {
    if (match.index > last) out.push({ kind: "text", text: line.slice(last, match.index) });
    last = match.index + match[0].length;
    const [, title, id, loose, looseId, bold, code, italic] = match;
    if (title && id) out.push({ kind: "page", text: title, id });
    else if (loose)
      out.push(
        looseId ? { kind: "page", text: loose, id: looseId } : { kind: "text", text: loose },
      );
    else if (bold) out.push(...parseInline(bold).map((one) => strong(one)));
    else if (code) out.push({ kind: "code", text: code });
    else if (italic) out.push({ kind: "italic", text: italic });
  }
  if (last < line.length) out.push({ kind: "text", text: line.slice(last) });
  return out;
}
const strong = (one: Inline): Inline => (one.kind === "text" ? { ...one, kind: "bold" } : one);

export function parseAnswer(source: string): Block[] {
  const blocks: Block[] = [];
  let open = false; // la línea anterior era parte del mismo párrafo
  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim();
    const item = /^(?:([-*•])|(\d+)[.)])\s+(.+)$/.exec(line);
    const heading = /^#{1,6}\s+(.+)$/.exec(line);
    const last = blocks.at(-1);
    if (!line || /^(-{3,}|```\w*)$/.test(line)) open = false;
    else if (heading) {
      blocks.push({ kind: "heading", inline: parseInline(heading[1]!) });
      open = false;
    } else if (item) {
      const ordered = item[2] !== undefined;
      const inline = parseInline(item[3]!);
      if (last?.kind === "list" && last.ordered === ordered) last.items.push(inline);
      else blocks.push({ kind: "list", ordered, items: [inline] });
      open = false;
    } else if (open && last?.kind === "paragraph") {
      last.inline.push({ kind: "text", text: "\n" }, ...parseInline(line));
    } else {
      blocks.push({ kind: "paragraph", inline: parseInline(line) });
      open = true;
    }
  }
  return blocks;
}
