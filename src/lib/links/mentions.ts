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

/** Una opción del selector: mencionar una página que existe o crear una nueva. */
export type MentionItem = ({ kind: "page" } & PageOption) | { kind: "create"; title: string };

const MAX_TITLE = 200;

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
 * de cierre (en "[[Aldric]]" se busca "Aldric").
 */
export function mentionQuery(raw: string): string {
  return raw.replace(/\]+$/, "").replace(/\s+/g, " ").trim().slice(0, MAX_TITLE);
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
