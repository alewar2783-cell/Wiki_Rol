import type { AbilityDraft } from "@/lib/import-tree/abilities";
import { claveCampo, normalizar } from "@/lib/obsidian-import/texto.mjs";
import { IMPORT_LIMITS, type ImportObject } from "@/lib/sheets/import/format";

// De una ficha escrita a mano (Word, Docs o texto) a tarjetas: las secciones «Habilidades», «Rasgos»…
// dan habilidades; «Reliquias», «Armas», «Objetos»… dan objetos. Dónde empieza cada una se adivina por
// cómo está escrito («Nombre:», «Nombre(LVL 5)», «Mítica», «Sin equipar»). Lo que no se reconoce no se
// pierde: vuelve en `rest`, que sigue el camino de siempre (campos y notas).

const MAX_ABILITY = 2000;
/** Hasta acá el texto de un objeto va a la vista (efectos); si es más largo, a su página. */
const MAX_EFFECTS = 400;
const MAX_TITLE = 60;

type Kind = "ability" | "object";
type Section = { level: number; title: string; heading: string; lines: string[] };
type Entry = { name: string; level: number | null; lines: string[] };

const ABILITIES =
  /^(habilidad(es)?|rasgos?|hechizos?|tecnicas?|conjuros?|poderes|pasivas?|auras?)( |$)/;
const OBJECTS =
  /^(reliquias?|objetos?|items?|inventario|equipo|equipamiento|armas?|armaduras?|accesorios|pociones|consumibles)( |$)/;
const WEAPON =
  /^(espadas?|katanas?|lanzas?|guantes?|guanteletes?|martillos?|escudos?|arcos?|armas?|armaduras?|nunchakus?|dagas?|hachas?|bastones?|baston|baculos?|grimorios?)( |$)/;
/** Rótulos que van dentro de una habilidad o un objeto: nunca son el nombre de uno. */
const LABEL =
  /^(puntos?|usos?|max|cooldown|frase|acumulado|habilidades( aprendidas)?|magia|hechizos|pasiv[ao]s?|en (mano|general|forma humana)|normales|personales|notas?( del creador)?|costo|coste|calidad|categoria|color(es|e)?|nivel|\d.*)$/;
const RARITY: [RegExp, string][] = [
  [/^mitic[ao]$/, "Mítico"],
  [/^legendari[ao]$/, "Legendario"],
  [/^heroic[ao]$/, "Heroico"],
  [/^epic[ao]$/, "Épico"],
  [/^muy rar[ao]$/, "Muy Raro"],
  [/^rar[ao]$/, "Raro"],
  [/^comun$/, "Común"],
  [/^especial$/, "Especial"],
];
const STATE = /^(sin equip|desequip|equipad|usad[oa]$|bloquead)/;
const INSIDE = /^(en forma humana|en mano|pasiv[ao])$/;
const GENERIC = /^(poli ?)?(arma|armadura|objeto)( mitica| legendaria| epica| heroica)?$/;

const clean = (text: string) => text.replace(/[*_`]/g, "").replace(/\s+/g, " ").trim();

function rarityOf(line: string): string | null {
  const text = normalizar(line).replace(/^(calidad|categoria|rareza) /, "");
  return RARITY.find(([pattern]) => pattern.test(text))?.[1] ?? null;
}

function sectionsOf(text: string): Section[] {
  const out: Section[] = [{ level: 0, title: "", heading: "", lines: [] }];
  for (const line of text.split("\n")) {
    const head = /^(#{1,6})\s+(.*?)\s*:?\s*$/.exec(line);
    if (head)
      out.push({ level: head[1]!.length, title: clean(head[2]!), heading: line, lines: [] });
    else out.at(-1)!.lines.push(line);
  }
  return out;
}

/** Los párrafos de una sección. Si no hay renglones en blanco, cada «Nombre: texto» abre uno. */
function blocksOf(lines: string[]): string[][] {
  const body = lines.join("\n").trim().split("\n");
  if (body.every((line) => line.trim() !== "")) {
    const out: string[][] = [];
    for (const line of body) {
      if (out.length === 0 || /^[^\s:-][^:]{0,59}:/.test(line)) out.push([line]);
      else out.at(-1)!.push(line);
    }
    return out;
  }
  return body
    .join("\n")
    .split(/\n\s*\n/)
    .map((block) => block.split("\n").filter((line) => line.trim() !== ""))
    .filter((block) => block.length > 0);
}

/** «Talismán(LVL 3): texto» → nombre, nivel y lo que sigue. `null` si ese renglón no puede ser un nombre. */
function headOf(
  line: string,
): { name: string; level: number | null; rest: string; mark: boolean } | null {
  const text = clean(line);
  const level = /\(\s*(?:lvl|nivel|lv)\.?\s*(\d+)\s*\)/i.exec(text);
  // Con el nivel a la vista, el nombre es lo de antes, aunque sea largo
  if (level && level.index > 0) {
    const name = text.slice(0, level.index).replace(/[:\s]+$/, "");
    const rest = text.slice(level.index + level[0].length).replace(/^[:\s]+/, "");
    if (/^[\p{L}¿¡]/u.test(name) && name.length <= 120)
      return { name, level: Number(level[1]), rest, mark: true };
  }
  const colon = text.indexOf(":");
  const name = (colon >= 0 ? text.slice(0, colon) : text).trim();
  if (!/^[\p{L}¿¡]/u.test(name) || name.length > MAX_TITLE) return null;
  if (LABEL.test(normalizar(name))) return null;
  if (colon < 0 && /[.,;…]$/.test(name)) return null;
  return {
    name,
    level: null,
    rest: colon >= 0 ? text.slice(colon + 1).trim() : "",
    mark: colon >= 0,
  };
}

function abilityEntries(section: Section): { lead: string[]; entries: Entry[] } {
  const blocks = blocksOf(section.lines);
  const lead: string[] = [];
  const entries: Entry[] = [];
  blocks.forEach((block, i) => {
    const bullet = /^\s*[-•]\s+/.test(block[0]!) && entries.length === 0;
    if (bullet) {
      // Una lista de habilidades: cada punto es una
      for (const line of block) {
        const head = headOf(line.replace(/^\s*[-•]\s+/, ""));
        if (head)
          entries.push({ name: head.name, level: head.level, lines: head.rest ? [head.rest] : [] });
        else (entries.at(-1)?.lines ?? lead).push(line);
      }
      return;
    }
    const head = headOf(block[0]!);
    const next = blocks[i + 1]?.[0];
    const starts =
      head &&
      (head.mark ||
        // Sin «:», un renglón corto es un nombre si lo sigue su texto
        (head.name.length <= 40 &&
          (block.length > 1 ||
            (next !== undefined && /^\p{L}/u.test(next) && !headOf(next)?.mark))));
    if (starts)
      entries.push({
        name: head.name,
        level: head.level,
        lines: [head.rest, ...block.slice(1)].filter(Boolean),
      });
    else (entries.at(-1)?.lines ?? lead).push(...(entries.length ? [""] : []), ...block);
  });
  return { lead, entries };
}

/** Un renglón con solo un emoji (un candado, por ejemplo). */
const isMark = (line: string) => /^[^\p{L}\p{N}…-]+$/u.test(line.trim());

function objectEntries(section: Section): { lead: string[]; entries: Entry[] } {
  const blocks = blocksOf(section.lines);
  const lead: string[] = [];
  const entries: Entry[] = [];
  const list = /^(objetos?|items?|inventario|equipo|equipamiento|pociones|consumibles)/.test(
    normalizar(section.title),
  );
  // «Guantes de prueba» y abajo «Heroico.»: el título mismo es el objeto
  if (WEAPON.test(normalizar(section.title)) && blocks[0] && rarityOf(blocks[0][0]!))
    entries.push({ name: section.title, level: null, lines: [] });

  blocks.forEach((original, i) => {
    let block = original;
    const locked = block.length > 1 && isMark(block[0]!);
    const before = locked ? [block[0]!] : [];
    if (locked) block = block.slice(1);

    const first = block[0]!.replace(/^\s*[-•]\s*/, "");
    const bullets = block.every((line) => /^\s*[-•]\s*\S/.test(line));
    if (
      list &&
      entries.every((entry) => entry.lines.length === 0) &&
      bullets &&
      !/:\s*$/.test(first)
    ) {
      for (const line of block)
        entries.push({ name: clean(line.replace(/^\s*[-•]\s*/, "")), level: null, lines: [] });
      return;
    }

    const isBullet = first !== block[0]!;
    const head = headOf(first);
    const key = head ? normalizar(head.name) : "";
    const next = block[1] ?? blocks[i + 1]?.[0] ?? "";
    const generic = GENERIC.test(key);
    const evidence =
      head !== null &&
      (isBullet
        ? generic && block.length > 1
        : (head.level !== null && !ABILITIES.test(key)) ||
          locked ||
          block.slice(1, 5).some((line) => rarityOf(line) !== null) ||
          (head.mark && STATE.test(normalizar(next))) ||
          (head.mark && head.rest === "" && INSIDE.test(normalizar(next))) ||
          (WEAPON.test(key) && /^(…|\.\.\.)/.test(next)) ||
          (WEAPON.test(key) && !head.mark && block.length === 1) ||
          /^arma (mitica|sagrada|legendaria)$/.test(key));
    // «🔒 Bruma:» y abajo «Lanza de niebla»: es la misma, con su nombre primero
    const previous = entries.at(-1);
    const onlyLock = previous?.lines.length === 1 && isMark(previous.lines[0]!);
    if (!evidence || !head || onlyLock) {
      const target = entries.at(-1);
      if (target) target.lines.push("", ...original);
      else lead.push(...original, "");
      return;
    }
    // «Arma mítica:» y abajo «Mazo del trueno»: el nombre es el renglón que sigue
    let name = head.name;
    let lines = [head.rest, ...block.slice(1)].filter(Boolean);
    if (generic) {
      const at = lines.findIndex((line) => {
        const candidate = headOf(line);
        return candidate !== null && !candidate.mark && rarityOf(line) === null;
      });
      if (at >= 0) {
        name = clean(lines[at]!);
        lines = [`${head.name}`, ...lines.filter((_, n) => n !== at)];
      }
    }
    entries.push({ name, level: head.level, lines: [...before, ...lines] });
  });
  return { lead, entries };
}

function toObject(entry: Entry, section: string, taken: Map<string, number>): ImportObject {
  const text = entry.lines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const times = /^(.*\S)\s+x\s?(\d{1,6})$/i.exec(entry.name);
  const name = (times ? times[1]! : entry.name).slice(0, IMPORT_LIMITS.objectName);
  const key = claveCampo(name) || "objeto";
  const count = (taken.get(key) ?? 0) + 1;
  taken.set(key, count);
  const title = normalizar(section);
  const kinds = /^reliquia/.test(title)
    ? ["Reliquia"]
    : /^armadura/.test(title) || /armadura/.test(normalizar(`${name} ${entry.lines[0] ?? ""}`))
      ? ["Armadura"]
      : /^(armas?)( |$)/.test(title) || WEAPON.test(title)
        ? ["Arma"]
        : [];
  const rarity =
    entry.level !== null
      ? String(entry.level)
      : (entry.lines
          .slice(0, 6)
          .map(rarityOf)
          .find((found) => found !== null) ?? null);
  const uses = /^\s*usos:\s*(\d{1,6})/im.exec(text);
  return {
    ref: `doc_${key}${count > 1 ? `_${count}` : ""}`,
    nombre: name,
    cantidad: times ? Number(times[2]) : 1,
    equipado: entry.lines.some((line) => /^equipad[oa]( |$)/.test(normalizar(line))),
    ...(kinds.length ? { tipos: kinds } : {}),
    ...(rarity ? { rareza: rarity } : {}),
    ...(uses ? { usos: Number(uses[1]) } : {}),
    ...(text === ""
      ? {}
      : text.length <= MAX_EFFECTS
        ? { efectos: text }
        : { cuerpo: text.slice(0, IMPORT_LIMITS.objectBody) }),
  };
}

export type DocAbility = AbilityDraft & { level: number | null };

export type DocCards = {
  abilities: DocAbility[];
  objects: ImportObject[];
  /** El texto sin lo que ya es una tarjeta. */
  rest: string;
  /** Lo que no entra en una tarjeta por largo: va completo a una nota. */
  overflow: { titulo: string; texto: string }[];
};

export function cardsFromText(text: string): DocCards {
  const abilities: DocAbility[] = [];
  const objects: ImportObject[] = [];
  const overflow: DocCards["overflow"] = [];
  const rest: string[] = [];
  const taken = new Map<string, number>();
  let parent: { level: number; kind: Kind; title: string } | null = null;

  const addAbility = (entry: Entry, category: string) => {
    const description = entry.lines
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    abilities.push({
      name: entry.name.slice(0, 120),
      category: category.slice(0, 40).trim() || null,
      level: entry.level,
      description: description.slice(0, MAX_ABILITY),
    });
    if (description.length > MAX_ABILITY) overflow.push({ titulo: entry.name, texto: description });
  };

  for (const section of sectionsOf(text)) {
    if (parent && section.level <= parent.level) parent = null;
    const body = section.lines.join("\n").trim();
    const key = normalizar(section.title);
    // Un título adentro de «Habilidades» o de «Armas» ya es el nombre de una
    if (parent && body !== "") {
      const inner = headOf(section.title);
      const entry = {
        name: inner?.name ?? section.title,
        level: inner?.level ?? null,
        lines: section.lines,
      };
      if (parent.kind === "ability") addAbility(entry, parent.title);
      else objects.push(toObject(entry, parent.title, taken));
      continue;
    }
    const isObject = OBJECTS.test(key) || (WEAPON.test(key) && section.level > 0);
    const kind: Kind | null = ABILITIES.test(key) ? "ability" : isObject ? "object" : null;
    const table = /^\s*\|/m.test(body);
    if (!kind || section.level === 0 || table) {
      if (section.heading) rest.push(section.heading);
      rest.push(...section.lines);
      continue;
    }
    parent = { level: section.level, kind, title: section.title };
    if (body === "") continue;
    const found = kind === "ability" ? abilityEntries(section) : objectEntries(section);
    if (kind === "ability") for (const entry of found.entries) addAbility(entry, section.title);
    else for (const entry of found.entries) objects.push(toObject(entry, section.title, taken));
    if (found.lead.some((line) => line.trim() !== ""))
      rest.push(section.heading, ...found.lead, "");
  }
  // Lo que pase del tope de un archivo queda en una nota, no se pierde
  for (const extra of objects.splice(IMPORT_LIMITS.fileObjects))
    overflow.push({
      titulo: extra.nombre,
      texto: extra.cuerpo ?? extra.efectos ?? extra.nombre,
    });
  return { abilities, objects, rest: rest.join("\n"), overflow };
}
