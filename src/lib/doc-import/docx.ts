import { unzipSync } from "fflate";

// Lee un .docx (Word o Google Docs) y lo pasa a Markdown simple, en el navegador y sin servidor.
// Un .docx es un .zip con `word/document.xml`; ahí se leen párrafos, listas y tablas. Lógica pura.

const MAX_XML = 20 * 1024 * 1024;

export class NotDocxError extends Error {
  constructor() {
    super("No es un archivo .docx");
    this.name = "NotDocxError";
  }
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decode(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, code: string) => {
    if (code[0] === "#") {
      const n =
        code[1]!.toLowerCase() === "x" ? parseInt(code.slice(2), 16) : Number(code.slice(1));
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : "";
    }
    return ENTITIES[code.toLowerCase()] ?? all;
  });
}

/** El texto de un párrafo: letras, tabulaciones y saltos de línea, en orden. */
function paragraphText(xml: string): string {
  let out = "";
  for (const m of xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab\s*\/>|<w:br\b[^>]*\/>/g)) {
    if (m[1] !== undefined) out += decode(m[1]);
    else out += m[0].startsWith("<w:tab") ? " " : "\n";
  }
  return out;
}

const headingLevel = (style: string | undefined): number | null => {
  if (!style) return null;
  if (/^(title|titulo|subtitle|subtitulo)$/i.test(style)) return 2;
  const m = /^(?:heading|titulo|encabezado)\s*(\d)$/i.exec(style);
  return m ? Math.min(6, Math.max(2, Number(m[1]) + 1)) : null;
};

function paragraphToLine(xml: string): string | null {
  const text = paragraphText(xml)
    .replace(/[ \t]+\n/g, "\n")
    .trim();
  const style = /<w:pStyle\s+w:val="([^"]+)"/.exec(xml)?.[1];
  const level = headingLevel(style);
  if (level && text !== "") return `${"#".repeat(level)} ${text.replace(/\n+/g, " ")}`;
  if (text === "") return "";
  if (/<w:numPr>/.test(xml)) {
    const depth = Number(/<w:ilvl\s+w:val="(\d+)"/.exec(xml)?.[1] ?? 0);
    return `${"  ".repeat(Math.min(depth, 4))}- ${text.replace(/\n+/g, " ")}`;
  }
  return text;
}

function tableToMarkdown(xml: string): string {
  const rows = [...xml.matchAll(/<w:tr[ >][\s\S]*?<\/w:tr>/g)].map((row) =>
    [...row[0].matchAll(/<w:tc[ >][\s\S]*?<\/w:tc>/g)].map((cell) =>
      [...cell[0].matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)]
        .map((p) => paragraphText(p[0]).replace(/\s+/g, " ").trim())
        .filter(Boolean)
        .join(" ")
        .replace(/\|/g, "/"),
    ),
  );
  const width = Math.max(0, ...rows.map((r) => r.length));
  if (rows.length === 0 || width === 0) return "";
  const line = (r: string[]) =>
    `| ${Array.from({ length: width }, (_, i) => r[i] ?? "").join(" | ")} |`;
  const [head, ...rest] = rows;
  return [line(head!), `| ${Array(width).fill("---").join(" | ")} |`, ...rest.map(line)].join("\n");
}

/** El cuerpo de `document.xml` en Markdown: títulos como «##», listas con «-», tablas con «|». */
export function documentXmlToMarkdown(xml: string): string {
  const body = /<w:body>([\s\S]*)<\/w:body>/.exec(xml)?.[1] ?? xml;
  const parts: string[] = [];
  // Las tablas primero (sus párrafos no se repiten): se recorre por bloques de primer nivel
  const re = /<w:tbl>[\s\S]*?<\/w:tbl>|<w:p[ >][\s\S]*?<\/w:p>/g;
  for (const m of body.matchAll(re)) {
    if (m[0].startsWith("<w:tbl>")) {
      const table = tableToMarkdown(m[0]);
      if (table) parts.push("", table, "");
    } else {
      const line = paragraphToLine(m[0]);
      if (line !== null) parts.push(line);
    }
  }
  return parts
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** ¿Estos bytes son un .docx? (un .zip con `word/document.xml`) */
export function isDocx(bytes: Uint8Array): boolean {
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) return false;
  try {
    return (
      "word/document.xml" in unzipSync(bytes, { filter: (f) => f.name === "word/document.xml" })
    );
  } catch {
    return false;
  }
}

export function docxToMarkdown(bytes: Uint8Array): string {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, { filter: (f) => f.name === "word/document.xml" });
  } catch {
    throw new NotDocxError();
  }
  const doc = files["word/document.xml"];
  if (!doc || doc.length > MAX_XML) throw new NotDocxError();
  return documentXmlToMarkdown(new TextDecoder("utf-8").decode(doc));
}
