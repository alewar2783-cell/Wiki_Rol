import { HIDDEN_LABEL } from "@/lib/blocks/rich-text";

// Lógica pura del selector de menciones (NAV-01) y de los alias (NAV-04).

/** Un tramo de la ruta de una página: visible (id y título) u oculto ("???"). */
export type Crumb = { id: string; title: string } | { hidden: true };

/** Una página que se puede mencionar, tal como la devuelve find_pages. */
export type PageOption = {
  id: string;
  title: string;
  icon: string | null;
  pageKind: "page" | "folder";
  /** El alias que coincidió con lo escrito (si fue por alias y no por el título). */
  matchedAlias: string | null;
  crumbs: Crumb[];
};

/** Un bloque de una página que se puede mencionar (NAV-09): "@Aldric › Trasfondo". */
export type BlockOption = {
  pageId: string;
  pageTitle: string;
  pageIcon: string | null;
  blockId: string;
  label: string;
};

/** Una opción del selector: mencionar una página, un bloque de una página o crear una nueva. */
export type MentionItem =
  | ({ kind: "page" } & PageOption)
  | ({ kind: "block" } & BlockOption)
  | { kind: "create"; title: string };

/**
 * "Aldric › Trasf" o "Aldric>Trasf": se busca la página "Aldric" y, en ella, los bloques que
 * coinciden con "Trasf" (F6.5). Sin "›" ni ">", null (se buscan páginas).
 */
export function splitBlockQuery(raw: string): { page: string; block: string } | null {
  const query = mentionQuery(raw);
  const at = query.search(/[›>]/);
  if (at < 0) return null;
  const page = query.slice(0, at).trim();
  return page ? { page, block: query.slice(at + 1).trim() } : null;
}

const MAX_TITLE = 200;
/** El tope de un alias, igual que en la base. */
const MAX_ALIAS = 120;

/** Igual que normalize_text en la base: sin tildes ni mayúsculas ni espacios de más. */
export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Lo escrito después de "@" o "[[" como texto de búsqueda: sin espacios de más y sin los "]]"
 * de cierre (en "[[Aldric]]" se busca "Aldric"). Lo que va después de "|" es el alias: no se busca.
 */
export function mentionQuery(raw: string): string {
  return raw
    .replace(/\|[\s\S]*$/, "")
    .replace(/\]+$/, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_TITLE);
}

/** El alias escrito después de "|" ("[[Mímicos|Mímico" → "Mímico"), o null. */
export function mentionAlias(raw: string): string | null {
  const at = raw.indexOf("|");
  if (at < 0) return null;
  const alias = raw
    .slice(at + 1)
    .replace(/\]+$/, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_ALIAS);
  return alias || null;
}

/**
 * Las opciones del selector: las páginas encontradas y, si hay texto y ninguna se llama
 * exactamente así, "Crear página «texto»" al final.
 */
export function mentionItems(pages: PageOption[], query: string): MentionItem[] {
  const items: MentionItem[] = pages.map((page) => ({ kind: "page", ...page }));
  const title = mentionQuery(query);
  if (title && !pages.some((page) => normalize(page.title) === normalize(title))) {
    items.push({ kind: "create", title });
  }
  return items;
}

/** La ruta de una página para mostrarla en una línea: "Lugares › ??? › Norte". */
export function crumbsLabel(crumbs: Crumb[]): string {
  return crumbs.map((crumb) => ("hidden" in crumb ? HIDDEN_LABEL : crumb.title)).join(" › ");
}

/** Alias escritos separados por comas o renglones → lista limpia (la base los vuelve a limpiar). */
export function parseAliases(text: string): string[] {
  const seen = new Set<string>();
  const aliases: string[] = [];
  for (const raw of text.split(/[,\n]/)) {
    const alias = raw.replace(/\s+/g, " ").trim();
    if (!alias || seen.has(normalize(alias))) continue;
    seen.add(normalize(alias));
    aliases.push(alias);
  }
  return aliases;
}
