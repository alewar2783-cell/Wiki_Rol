// De un texto con títulos a las habilidades de la ficha (lo usan Notion y Obsidian).
// Cada título con texto debajo es una habilidad; su categoría es el título de más arriba que la contiene
// («Habilidades Principales», «Hechizos»…). Un título sin texto solo agrupa: es categoría, no habilidad.

export type AbilityDraft = {
  name: string;
  category: string | null;
  description: string;
};

const MAX_NAME = 120;
const MAX_CATEGORY = 40;
const MAX_DESCRIPTION = 2000;

const clean = (value: string) =>
  value
    .replace(/[*_`]/g, "")
    .replace(/\s+/g, " ")
    .replace(/[:\s]+$/, "")
    .trim();

const normalize = (value: string) =>
  clean(value).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const LINK = /\[([^\]]*)\]\((?:[^()]|\([^()]*\))*\)/g;

/** Un recuadro que solo manda a otra página («Más habilidades en [Inventario]»): no describe nada. */
function dropPointers(text: string): string {
  return text.replace(/<aside>([\s\S]*?)<\/aside>/gi, (all, inner: string) => {
    const words = inner.replace(/<[^>]*>/g, "").trim();
    return words.replace(LINK, "") !== words && words.replace(LINK, "").trim().length <= 40
      ? ""
      : all;
  });
}

/** Sin imágenes, rayas, código HTML suelto ni marcas de Markdown: la descripción es texto. */
function bodyText(lines: string[]): string {
  return dropPointers(lines.join("\n"))
    .split("\n")
    .filter(
      (line) =>
        !/^\s*!\[[^\]]*\]\((?:(?:[^()\n]|\([^()\n]*\))*|[^)\n]*)\)\s*$/.test(line) &&
        !/^\s*<\/?[a-z][^>]*>\s*$/i.test(line) &&
        !/^\s*([-*_])\1{2,}\s*$/.test(line),
    )
    .map((line) =>
      line
        .replace(LINK, "$1")
        .replace(/\*\*|__|~~|`/g, "")
        .trimEnd(),
    )
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * @param source el texto (Markdown) de la página o nota
 * @param pageTitle el título de la página: el título de más arriba que lo repite no cuenta como categoría
 * @param fallbackCategory la categoría de lo que no tiene un título de más arriba (por ejemplo la página que lo contiene)
 */
export function abilitiesFromMarkdown(
  source: string,
  pageTitle: string,
  fallbackCategory: string | null = null,
): AbilityDraft[] {
  const own = normalize(pageTitle);
  const sections: { level: number; title: string; lines: string[] }[] = [];
  let fence = false;
  for (const line of source.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    const head = fence ? null : /^(#{1,6})\s+(.*)$/.exec(line);
    if (head) sections.push({ level: head[1]!.length, title: head[2]!, lines: [] });
    else sections.at(-1)?.lines.push(line);
  }

  const out: AbilityDraft[] = [];
  const stack: { level: number; title: string }[] = [];
  for (const section of sections) {
    while (stack.length > 0 && stack.at(-1)!.level >= section.level) stack.pop();
    const title = clean(section.title);
    const isPageTitle = title !== "" && normalize(title) === own;
    const parent = stack.at(-1);
    stack.push({ level: section.level, title });
    if (isPageTitle) {
      // El título de la propia página no es una habilidad ni una categoría
      stack.pop();
      continue;
    }
    const text = bodyText(section.lines);
    if (title === "" || text === "" || /^notas?\b/i.test(title)) continue;
    const category = parent && parent.title !== "" ? parent.title : fallbackCategory;
    out.push({
      name: title.slice(0, MAX_NAME),
      category: category ? category.slice(0, MAX_CATEGORY) : null,
      description: text.slice(0, MAX_DESCRIPTION),
    });
  }
  return out;
}
