// Las vistas del diario: cada jugador lo lleva a su manera (por día, por sesión, por etiqueta o
// suelto). Las etiquetas son palabras con # escritas en el título o en el texto («#importante»):
// no se guardan aparte, así que nadie tiene que mantenerlas.

// «Por día» y «Por capítulo» son los días de la historia (journal-days), no la fecha real.

export type JournalView = "none" | "chapter" | "day" | "session" | "tag";
export const journalViews: readonly JournalView[] = ["none", "chapter", "day", "session", "tag"];
/** Las vistas que solo reparten secciones enteras. */
export type SectionView = "none" | "session" | "tag";

/** Lo guardado manda; sin nada válido, por capítulo si el diario tiene capítulos. */
export function pickView(stored: string | null, hasChapters: boolean): JournalView {
  if (journalViews.includes(stored as JournalView)) return stored as JournalView;
  return hasChapters ? "chapter" : "none";
}

export type Groupable = { id: string; session: string | null; tags: string[] };
export type Group<T> = { key: string; label: string | null; entries: T[] };

/** Las etiquetas de un texto, sin tildes ni mayúsculas y sin repetir. */
export function extractTags(text: string): string[] {
  const found = [...text.matchAll(/(?:^|[\s(])#([\p{L}\p{N}_-]{2,30})/gu)].map((match) =>
    (match[1] ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(),
  );
  return [...new Set(found)].sort();
}

const dateFormat = new Intl.DateTimeFormat("es", { dateStyle: "long" });

/** La fecha real de una sección, escrita en español («3 de enero de 2026»). */
export function dateLabel(iso: string): string {
  return dateFormat.format(new Date(iso));
}

/**
 * Reparte las entradas en grupos conservando su orden. Una entrada va a un solo grupo (en la vista
 * por etiqueta, a su primera etiqueta), para que no aparezca repetida. `label` nulo es «sin …».
 */
export function groupEntries<T extends Groupable>(
  entries: readonly T[],
  view: SectionView,
): Group<T>[] {
  if (view === "none") return [{ key: "all", label: null, entries: [...entries] }];
  const groups = new Map<string, Group<T>>();
  for (const entry of entries) {
    const label = view === "session" ? entry.session : (entry.tags[0] ?? null);
    const key = label ?? "";
    const group = groups.get(key) ?? { key, label, entries: [] };
    group.entries.push(entry);
    groups.set(key, group);
  }
  // Lo que no tiene sesión o etiqueta va al final
  return [...groups.values()].sort((a, b) => Number(a.label === null) - Number(b.label === null));
}
