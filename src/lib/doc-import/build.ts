import { armarFicha, seccionesDe } from "@/lib/obsidian-import/ficha.mjs";
import { claveCampo, normalizar } from "@/lib/obsidian-import/texto.mjs";

// De un texto de ficha (Word, Google Docs, .txt o .md) al archivo `wikirol-ficha/1` que ya sabe
// mostrar la pantalla de importar: datos reconocibles → campos; cada título → una nota; nada se pierde.

export type DocSheet = {
  file: Record<string, unknown>;
  summary: { values: number; created: number; notes: number };
};

const MAX_NOTE = 20_000;

/** ¿Lo que se pegó es la respuesta de una IA (el archivo `wikirol-ficha`) y no el texto de una ficha? */
export function looksLikeSheetFile(text: string): boolean {
  return /"formato"\s*:\s*"wikirol-ficha\//.test(text);
}

/** Un texto plano o Markdown: se le quitan los saltos raros y las líneas vacías de más. */
export function plainToMarkdown(text: string): string {
  return text
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Abreviaturas que se usan en las fichas escritas a mano → la etiqueta que lee el armador. */
const ALIAS: Record<string, string> = {
  frz: "fuerza",
  vel: "velocidad",
  dn: "dano",
  "dn magico": "dano magico",
  prec: "precision",
  pv: "vida",
  hp: "vida",
  "hp actual": "vida actual",
  "pv actual": "vida actual",
  "hp max": "vida max",
  "mana actual": "mana actual",
};

/**
 * Solo para el armador: «Hp: 70» → «Vida max: 70», «Mana: 500/500» → «Mana actual: 500/500», y los miles
 * con punto («100.000») pierden el punto. El texto original de cada sección no se toca.
 */
export function withAliases(text: string): string {
  return text
    .split("\n")
    .map((line) => {
      const m = /^(\s*[*_]*)([^:*|\n]{1,30}?)([*_]*\s*[:：]\s*)(.*)$/.exec(line);
      if (!m) return line;
      const key = normalizar(m[2]!);
      const value = m[4]!.replace(/(\d)\.(\d{3})(?!\d)/g, "$1$2");
      const bar = /\d\s*\/\s*\d/.test(value);
      let label = ALIAS[key];
      if (key === "vida" || key === "hp" || key === "pv") label = bar ? "vida actual" : "vida max";
      if (key === "mana") label = bar ? "mana actual" : "mana max";
      return `${m[1]}${label ?? m[2]}${m[3]}${value}`;
    })
    .join("\n");
}

export function buildDocSheet(markdown: string, sheetId: string): DocSheet {
  const text = plainToMarkdown(markdown);
  const built = armarFicha({ principal: withAliases(text) }, { fichaId: sheetId }) as unknown as {
    archivo: {
      formato: string;
      valores: Record<string, unknown>;
      nuevos: Record<string, unknown>[];
      notas: { titulo: string; texto: string }[];
    };
  };
  const notes = [...built.archivo.notas];
  const taken = new Set(notes.map((n) => normalizar(n.titulo)));
  // Texto antes del primer título: la presentación de la ficha
  const lead = /^(?!#)([\s\S]*?)(?=^#{1,6}\s|(?![\s\S]))/m.exec(text)?.[1]?.trim();
  if (lead) notes.push({ titulo: "Inicio", texto: lead.slice(0, MAX_NOTE) });
  for (const section of seccionesDe(text)) {
    if (section.titulo === "") continue;
    if (taken.has(normalizar(section.titulo))) continue;
    notes.push({ titulo: section.titulo.slice(0, 120), texto: section.texto.slice(0, MAX_NOTE) });
  }
  const file = {
    formato: built.archivo.formato,
    ficha_id: sheetId,
    valores: built.archivo.valores,
    nuevos: built.archivo.nuevos.map((field) => {
      const rest = { ...field };
      delete rest.modulo;
      return { ref: `doc_${claveCampo(String(field.nombre ?? ""))}`, ...rest };
    }),
    notas: notes.slice(0, 190),
  };
  return {
    file,
    summary: {
      values: Object.keys(file.valores).length,
      created: file.nuevos.length,
      notes: file.notas.length,
    },
  };
}
