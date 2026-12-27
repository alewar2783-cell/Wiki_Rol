import type { BlockDraft, InlineNode, ReviewKind } from "./types";

// Markdown de Notion → bloques del editor. Lógica pura, sin base de datos.
// Reglas: nada se descarta en silencio. Lo que no tiene equivalente queda como texto y se avisa.

const MAX_CODE = 20_000;

/** Quién resuelve los enlaces y las imágenes: lo pone el armador del plan. */
export type LinkResolver = {
  /** Un enlace a otra página: la clave de la página destino, o null si no está en la exportación. */
  page(href: string): string | null;
  /** ¿El enlace es a un archivo de la exportación que no es página (un PDF, por ejemplo)? */
  isFile(href: string): boolean;
  /** Una imagen: la ruta del archivo dentro de la exportación, o null si no está. */
  image(src: string): string | null;
  report(kind: ReviewKind, detail?: string): void;
};

const EXTERNAL = /^(?:https?:|mailto:)/i;

// El destino puede traer paréntesis («foto_(3).jpeg»): Notion no los codifica
const HREF = String.raw`((?:[^()\s]|\([^()\s]*\))+|[^)\s]*)`;
const LINK = new RegExp(String.raw`^\[([^\]]*)\]\(${HREF}\)`);
const LINK_LINE = new RegExp(String.raw`^\s*\[[^\]]*\]\(${HREF}\)\s*$`);

/** Los destinos de los enlaces que ocupan todo su renglón: así escribe Notion una subpágina o una base. */
export function linksOnOwnLine(source: string): string[] {
  return source.split("\n").flatMap((line) => LINK_LINE.exec(line)?.[1] ?? []);
}

type Mark = NonNullable<InlineNode["marks"]>[number];

function pushText(out: InlineNode[], text: string, marks: Mark[]) {
  if (!text) return;
  const last = out[out.length - 1];
  const same = (a?: Mark[], b?: Mark[]) => JSON.stringify(a ?? []) === JSON.stringify(b ?? []);
  if (last?.type === "text" && same(last.marks, marks)) last.text += text;
  else out.push({ type: "text", text, ...(marks.length ? { marks } : {}) });
}

/** Texto en línea: **negrita**, *cursiva*, _cursiva_, ~~tachado~~, `código` y [enlaces](destino). */
export function parseInline(source: string, links: LinkResolver, marks: Mark[] = []): InlineNode[] {
  const out: InlineNode[] = [];
  let i = 0;
  let plain = "";
  const flush = () => {
    pushText(out, plain, marks);
    plain = "";
  };
  const has = (type: string) => marks.some((m) => m.type === type);
  while (i < source.length) {
    const rest = source.slice(i);
    if (rest[0] === "\\" && rest.length > 1) {
      plain += rest[1];
      i += 2;
      continue;
    }
    const code = /^`([^`]+)`/.exec(rest);
    if (code) {
      flush();
      pushText(out, code[1]!, [...marks, { type: "code" }]);
      i += code[0].length;
      continue;
    }
    const link = LINK.exec(rest);
    if (link) {
      flush();
      const [whole, label = "", href = ""] = link;
      i += whole.length;
      if (EXTERNAL.test(href)) {
        out.push(...parseInline(label, links, [...marks, { type: "link", attrs: { href } }]));
      } else {
        const target = links.page(href);
        if (target) out.push({ type: "mention", attrs: { page_key: target } });
        else {
          links.report(links.isFile(href) ? "enlace_a_archivo" : "enlace_sin_destino", label);
          out.push(...parseInline(label, links, marks));
        }
      }
      continue;
    }
    const strong = /^\*\*(.+?)\*\*/.exec(rest);
    if (strong && !has("bold")) {
      flush();
      out.push(...parseInline(strong[1]!, links, [...marks, { type: "bold" }]));
      i += strong[0].length;
      continue;
    }
    const strike = /^~~(.+?)~~/.exec(rest);
    if (strike && !has("strike")) {
      flush();
      out.push(...parseInline(strike[1]!, links, [...marks, { type: "strike" }]));
      i += strike[0].length;
      continue;
    }
    // Cursiva: «*a*» o «_a_» (el guion bajo solo al borde de una palabra, para no romper «mi_clave»)
    const italic =
      /^\*([^*\s][^*]*?)\*(?!\*)/.exec(rest) ??
      (/[\s(¿¡]$|^$/.test(source.slice(Math.max(0, i - 1), i))
        ? /^_([^_\s][^_]*?)_(?![A-Za-z0-9_])/.exec(rest)
        : null);
    if (italic && !has("italic")) {
      flush();
      out.push(...parseInline(italic[1]!, links, [...marks, { type: "italic" }]));
      i += italic[0].length;
      continue;
    }
    plain += rest[0];
    i += 1;
  }
  flush();
  return out;
}

/** Un documento de una sola línea de texto (los bloques de texto del editor tienen un solo párrafo). */
function doc(content: InlineNode[]) {
  return { type: "doc", content: [{ type: "paragraph", ...(content.length ? { content } : {}) }] };
}

function docFromLines(lines: string[], links: LinkResolver) {
  const content: InlineNode[] = [];
  lines.forEach((line, index) => {
    if (index > 0) content.push({ type: "hardBreak" });
    content.push(...parseInline(line.trim(), links));
  });
  return doc(content);
}

const FENCE = /^\s*```(\w*)\s*$/;
const LIST = /^(\s*)(?:([-*+])|(\d+)[.)])\s+(.*)$/;
const IMAGE_MD = new RegExp(String.raw`^\s*!\[([^\]]*)\]\(${HREF}\)\s*$`);
const IMAGE_HTML = /^\s*<img\b[^>]*\bsrc="([^"]+)"[^>]*>\s*$/i;
const TABLE_ROW = /^\s*\|.*\|\s*$/;
const TABLE_MAX_ROWS = 50;
const TABLE_MAX_COLS = 12;
const TABLE_MAX_CELL = 2000;
const TABLE_SEPARATOR = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

/** Una celda sin las marcas de Markdown: el editor guarda las celdas como texto plano. */
function plainCell(cell: string): string {
  return cell
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/!?\[([^\]]*)\]\((?:[^()]|\([^()]*\))*\)/g, "$1")
    .replace(/(\*\*|__|~~|`)/g, "")
    .replace(/(^|\s)\*([^*]+)\*(?=\s|$)/g, "$1$2")
    .replace(/\\([|*_`\[\]])/g, "$1")
    .trim()
    .slice(0, TABLE_MAX_CELL);
}

function splitRow(line: string): string[] {
  const body = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return body.split(/(?<!\\)\|/);
}

/** Las filas de una tabla de Markdown como celdas de texto, o null si no cabe en una tabla del editor. */
export function tableGrid(lines: string[]): { header: boolean; rows: string[][] } | null {
  const raw = lines.filter((l) => !TABLE_SEPARATOR.test(l)).map(splitRow);
  if (raw.length === 0) return null;
  const columns = Math.max(...raw.map((r) => r.length));
  if (columns > TABLE_MAX_COLS) return null;
  const rows = raw.map((r) => Array.from({ length: columns }, (_, i) => plainCell(r[i] ?? "")));
  const first = raw[0]!.map((c) => c.trim()).filter((c) => c !== "");
  const bold = first.length > 0 && first.every((c) => /^\*\*.*\*\*$/.test(c));
  const plain =
    columns >= 3 && rows.length >= 2 && !rows[0]!.some((c) => /\d/.test(c) && c.length < 12);
  return { header: bold || plain, rows };
}

const BLOCK_START = /^(#{1,6}\s|\s*>|\s*<(aside|details)\b)/;

/**
 * Convierte el cuerpo de una página (sin la línea del título) en bloques. Las listas anidadas se
 * reconocen por la sangría (4 espacios o una tabulación por nivel, como las escribe Notion).
 */
export function markdownToBlocks(body: string, links: LinkResolver): BlockDraft[] {
  return parseBlocks(body.replaceAll("\r\n", "\n").split("\n"), links);
}

function parseBlocks(lines: string[], links: LinkResolver): BlockDraft[] {
  const blocks: BlockDraft[] = [];
  const add = (
    type: string,
    content: Record<string, unknown>,
    parentTempId: number | null,
    assetPath?: string,
  ): number => {
    const tempId = blocks.length;
    blocks.push({ tempId, parentTempId, type, content, ...(assetPath ? { assetPath } : {}) });
    return tempId;
  };
  // El bloque de cada nivel de sangría de la lista abierta
  let stack: { depth: number; id: number }[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    if (line.trim() === "") {
      i++;
      continue;
    }
    const fence = FENCE.exec(line);
    if (fence) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !/^\s*```\s*$/.test(lines[i]!)) code.push(lines[i++]!);
      i++;
      const text = code.join("\n");
      for (let at = 0; at === 0 || at < text.length; at += MAX_CODE) {
        if (at > 0) links.report("bloque_largo");
        add(
          "code",
          { code: text.slice(at, at + MAX_CODE), ...(fence[1] ? { language: fence[1] } : {}) },
          null,
        );
      }
      stack = [];
      continue;
    }
    // <aside> (aviso) y <details> (desplegable): el interior se vuelve a leer como Markdown
    const html = /^\s*<(aside|details)\b[^>]*>(.*)$/i.exec(line);
    if (html) {
      const tag = html[1]!.toLowerCase();
      const close = new RegExp(`</${tag}>.*$`, "i");
      const inner: string[] = [html[2] ?? ""];
      let depth = 1;
      i++;
      while (i < lines.length) {
        const current = lines[i]!;
        depth += (current.match(new RegExp(`<${tag}\\b`, "gi")) ?? []).length;
        depth -= (current.match(new RegExp(`</${tag}>`, "gi")) ?? []).length;
        inner.push(current);
        i++;
        if (depth <= 0) break;
      }
      // La primera línea puede traer el cierre en la misma línea
      const cleaned = inner
        .map((l) => l.replace(close, ""))
        .filter((l, k, all) => !(k === all.length - 1 && l.trim() === "" && all.length > 1));
      let title = "";
      if (tag === "details") {
        const summary = /<summary>(.*?)<\/summary>/i.exec(cleaned.join("\n"));
        title = summary?.[1] ?? "";
        for (let k = 0; k < cleaned.length; k++)
          cleaned[k] = cleaned[k]!.replace(/<summary>.*?<\/summary>/i, "");
      }
      const sub = parseBlocks(cleaned, links);
      let skip = -1;
      let rich: Record<string, unknown> =
        tag === "details" ? docFromLines([title], links) : doc([]);
      // El primer párrafo de un aviso pasa a ser su propio texto
      if (tag === "aside" && sub[0]?.type === "paragraph" && sub[0].parentTempId === null) {
        rich = sub[0].content.rich as Record<string, unknown>;
        skip = 0;
      }
      const id = add(tag === "aside" ? "callout" : "toggle", { rich }, null);
      const map = new Map<number, number>();
      for (const child of sub) {
        if (child.tempId === skip) continue;
        const parent = child.parentTempId === null ? id : (map.get(child.parentTempId) ?? id);
        map.set(child.tempId, add(child.type, child.content, parent, child.assetPath));
      }
      stack = [];
      continue;
    }
    const image = IMAGE_MD.exec(line);
    const imageHtml = image ? null : IMAGE_HTML.exec(line);
    if (image || imageHtml) {
      addImage(image ? image[2]! : imageHtml![1]!, image ? image[1]! : "", links, add, null);
      i++;
      continue;
    }
    if (TABLE_ROW.test(line)) {
      const rows: string[] = [];
      while (i < lines.length && TABLE_ROW.test(lines[i]!)) rows.push(lines[i++]!);
      const grid = tableGrid(rows);
      if (grid) {
        // Una tabla de verdad (el editor las tiene); las muy largas se parten de a 50 filas
        for (let at = 0; at < grid.rows.length; at += TABLE_MAX_ROWS) {
          add(
            "table",
            {
              header: at === 0 ? grid.header : false,
              rows: grid.rows.slice(at, at + TABLE_MAX_ROWS),
            },
            null,
          );
        }
      } else {
        // Demasiadas columnas para el editor: queda como texto, y se avisa
        links.report("tabla");
        add("code", { code: rows.join("\n").slice(0, MAX_CODE), language: "markdown" }, null);
      }
      stack = [];
      continue;
    }
    if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
      add("divider", {}, null);
      i++;
      stack = [];
      continue;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      add(
        `heading_${Math.min(heading[1]!.length, 3)}`,
        { rich: docFromLines([heading[2]!], links) },
        null,
      );
      i++;
      stack = [];
      continue;
    }
    if (/^\s*>/.test(line)) {
      const quote: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i]!))
        quote.push(lines[i++]!.replace(/^\s*>\s?/, ""));
      add(
        "quote",
        {
          rich: docFromLines(
            quote.filter((q) => q.trim() !== ""),
            links,
          ),
        },
        null,
      );
      stack = [];
      continue;
    }
    const list = LIST.exec(line);
    if (list) {
      const depth = Math.floor(list[1]!.replaceAll("\t", "    ").length / 4);
      let text = list[4]!;
      let type = list[3] ? "numbered_item" : "bulleted_item";
      const todo = /^\[([ xX])\]\s+(.*)$/.exec(text);
      const content: Record<string, unknown> = {};
      if (todo) {
        type = "todo_item";
        text = todo[2]!;
        content.checked = todo[1] !== " ";
      }
      content.rich = docFromLines([text], links);
      while (stack.length && stack[stack.length - 1]!.depth >= depth) stack.pop();
      const owner = stack.length ? stack[stack.length - 1]!.id : null;
      stack.push({ depth, id: add(type, content, owner) });
      i++;
      continue;
    }
    // Párrafo: líneas seguidas hasta una en blanco o el inicio de otro bloque; con sangría dentro de una lista, es hijo
    const indented = /^(\s{4,}|\t)/.test(line) && stack.length > 0;
    const paragraph: string[] = [];
    while (
      i < lines.length &&
      lines[i]!.trim() !== "" &&
      !FENCE.test(lines[i]!) &&
      !LIST.test(lines[i]!) &&
      !BLOCK_START.test(lines[i]!) &&
      !IMAGE_MD.test(lines[i]!) &&
      !IMAGE_HTML.test(lines[i]!) &&
      !TABLE_ROW.test(lines[i]!)
    ) {
      paragraph.push(lines[i++]!);
    }
    // Una línea que ningún caso reconoció se guarda como texto, para no perderla
    if (paragraph.length === 0) paragraph.push(lines[i++]!);
    add(
      "paragraph",
      { rich: docFromLines(paragraph, links) },
      indented ? stack[stack.length - 1]!.id : null,
    );
    if (!indented) stack = [];
  }
  return blocks;
}

type Add = (
  type: string,
  content: Record<string, unknown>,
  parent: number | null,
  assetPath?: string,
) => number;

/** Los íconos de adorno que Notion pone en sus recuadros («notion.com/icons/…»): no son una foto del jugador. */
const NOTION_ICON = /^https:\/\/(?:[\w-]+\.)*notion\.(?:com|so|site)\/icons\//i;

function addImage(src: string, alt: string, links: LinkResolver, add: Add, parent: number | null) {
  if (NOTION_ICON.test(src)) return;
  if (EXTERNAL.test(src)) {
    links.report("imagen_externa", src.slice(0, 80));
    add("paragraph", { rich: docFromLines([`[${alt || "imagen"}](${src})`], links) }, parent);
    return;
  }
  const path = links.image(src);
  if (!path) {
    links.report("imagen_faltante", alt || undefined);
    add("paragraph", { rich: docFromLines([alt || "imagen"], links) }, parent);
    return;
  }
  add("image", { ...(alt ? { caption: alt.slice(0, 500) } : {}) }, parent, path);
}
