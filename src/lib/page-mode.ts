// Cuándo una página se abre para leer o para escribir, y lo que se muestra arriba de ella.

/** La deja `createPage` un momento: la página recién creada se abre en edición aunque venga de una plantilla. */
export const NEW_PAGE_COOKIE = "wiki-new-page";

type BlockLike = { type: string; content: Record<string, unknown>; children: unknown[] };

/** Un párrafo sin texto ni menciones y sin nada adentro. */
function isEmptyParagraph({ type, content, children }: BlockLike): boolean {
  if (type !== "paragraph" || children.length > 0) return false;
  const rich = content.rich as { content?: { content?: unknown[] }[] } | undefined;
  return !rich?.content?.some((node) => (node.content?.length ?? 0) > 0);
}

/** Sin nada escrito y sin recuadro de datos. */
export function isBlankPage(
  blocks: BlockLike[],
  infobox: { images: unknown[]; properties: unknown[] },
): boolean {
  return (
    infobox.images.length === 0 && infobox.properties.length === 0 && blocks.every(isEmptyParagraph)
  );
}

/**
 * Se abre en edición lo que se abre para escribir: una página recién creada o vacía, el borrador de una plantilla y el
 * resumen de una sesión. El resto se abre para leer.
 */
export function startsInEdit(page: {
  blank: boolean;
  justCreated: boolean;
  draft: boolean;
  sessionSummary: boolean;
}): boolean {
  return page.blank || page.justCreated || page.draft || page.sessionSummary;
}

/** La ruta sin los ancestros ocultos: se omiten sin dejar marca. */
export function visibleCrumbs<T extends object>(
  crumbs: readonly T[],
): Extract<T, { id: string }>[] {
  return crumbs.filter((crumb): crumb is Extract<T, { id: string }> => "id" in crumb);
}

/** La más nueva de unas fechas ISO, o null. */
export function latestDate(dates: readonly (string | null | undefined)[]): string | null {
  let latest: string | null = null;
  for (const date of dates) {
    if (date && (!latest || Date.parse(date) > Date.parse(latest))) latest = date;
  }
  return latest;
}

const relative = new Intl.RelativeTimeFormat("es", { numeric: "auto" });
const UNITS = [
  ["year", 525_960],
  ["month", 43_830],
  ["day", 1440],
  ["hour", 60],
  ["minute", 1],
] as const;

/** «hace 2 días», «ayer»…; null si fue hace menos de un minuto. */
export function timeAgo(date: string, now: number = Date.now()): string | null {
  const minutes = (now - Date.parse(date)) / 60_000;
  for (const [unit, size] of UNITS) {
    if (minutes >= size) return relative.format(-Math.floor(minutes / size), unit);
  }
  return null;
}
