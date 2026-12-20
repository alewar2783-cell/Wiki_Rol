// Las vistas del diario: cada jugador lo lleva a su manera (por día, por sesión, por etiqueta o
// suelto). Las etiquetas son palabras con # escritas en el título o en el texto («#importante»):
// no se guardan aparte, así que nadie tiene que mantenerlas.

export type JournalView = "none" | "day" | "session" | "tag";
export const journalViews: readonly JournalView[] = ["none", "day", "session", "tag"];

export type Groupable = { id: string; day: string; session: string | null; tags: string[] };
export type Group<T> = { key: string; label: string | null; entries: T[] };

/** Las etiquetas de un texto, sin tildes ni mayúsculas y sin repetir. */
export function extractTags(text: string): string[] {
  const found = [...text.matchAll(/(?:^|[\s(])#([\p{L}\p{N}_-]{2,30})/gu)].map((match) =>
    (match[1] ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(),
  );
  return [...new Set(found)].sort();
}

/** El día (año-mes-día) de una fecha, en hora local, para agrupar. */
export function dayOf(iso: string): string {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * Reparte las entradas en grupos conservando su orden. Una entrada va a un solo grupo (en la vista
 * por etiqueta, a su primera etiqueta), para que no aparezca repetida. `label` nulo es «sin …».
 */
export function groupEntries<T extends Groupable>(
  entries: readonly T[],
  view: JournalView,
): Group<T>[] {
  if (view === "none") return [{ key: "all", label: null, entries: [...entries] }];
  const groups = new Map<string, Group<T>>();
  for (const entry of entries) {
    const label =
      view === "day" ? entry.day : view === "session" ? entry.session : (entry.tags[0] ?? null);
    const key = label ?? "";
    const group = groups.get(key) ?? { key, label, entries: [] };
    group.entries.push(entry);
    groups.set(key, group);
  }
  // Lo que no tiene sesión o etiqueta va al final
  return [...groups.values()].sort((a, b) => Number(a.label === null) - Number(b.label === null));
}
