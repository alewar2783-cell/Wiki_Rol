import type { Atlas, AtlasMark } from "./types";

export const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();

/** Las marcas cuyo nombre contiene lo escrito (sin tildes ni mayúsculas), cada una una sola vez y en su mapa de más afuera. */
export function searchMarks(
  atlas: Atlas,
  query: string,
  limit = 12,
): { mapId: string; mark: AtlasMark }[] {
  const wanted = plain(query);
  if (!wanted) return [];
  const found = new Map<string, { mapId: string; mark: AtlasMark }>();
  for (const map of atlas.maps) {
    for (const mark of map.marks) {
      if (found.has(mark.id) || !plain(mark.name).includes(wanted)) continue;
      found.set(mark.id, { mapId: map.id, mark });
    }
  }
  return [...found.values()]
    .sort((a, b) => a.mark.name.localeCompare(b.mark.name, "es"))
    .slice(0, limit);
}
