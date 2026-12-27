import type { CsvTable } from "./csv";
import { dirname } from "./names";

// Una exportación de Notion sin «Crear carpetas para las subpáginas» trae todo suelto en la misma carpeta.
// Quién está dentro de quién se recupera de lo que Notion sí deja escrito: las listas (.csv) nombran sus
// páginas, y una subpágina o una base aparece en su página como un enlace solo en su renglón. Lógica pura.

export type FlatPage = {
  key: string;
  title: string;
  /** Lo que enlaza en un renglón propio (claves de páginas o de listas), en orden. */
  links: string[];
  /** Los nombres de las propiedades con que empieza, si es la fila de una base. */
  properties: string[];
};
export type FlatList = CsvTable & { key: string };

/** ¿Está todo suelto en una sola carpeta? */
export function isFlatExport(paths: string[]): boolean {
  return paths.length > 1 && new Set(paths.map(dirname)).size === 1;
}

const same = (value: string) => value.normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();

/** Una lista que solo repite nombres de otra más completa es una vista: no es dueña de sus páginas. */
function isView(list: FlatList, lists: FlatList[]): boolean {
  if (list.columns.length > 1) return false;
  const names = list.rows.map((r) => same(r[0] ?? ""));
  return lists.some((other) => {
    if (other.columns.length <= 1 || same(other.columns[0]!) !== same(list.columns[0] ?? ""))
      return false;
    const all = new Set(other.rows.map((r) => same(r[0] ?? "")));
    return names.every((n) => all.has(n));
  });
}

type NamedRow = { list: string; filled: string[] };

/** Cada nombre, con las filas que lo llevan y las columnas que esa fila tiene llenas. */
function rowsByName(lists: FlatList[]): Map<string, NamedRow[]> {
  const out = new Map<string, NamedRow[]>();
  for (const list of lists) {
    const columns = list.columns.map(same);
    for (const row of list.rows) {
      const name = same(row[0] ?? "");
      const filled = columns.filter((_, i) => i > 0 && (row[i] ?? "").trim() !== "");
      const found = out.get(name);
      if (found) found.push({ list: list.key, filled });
      else out.set(name, [{ list: list.key, filled }]);
    }
  }
  return out;
}

/** La lista a la que pertenece una página: la que la nombra y mejor coincide con sus propiedades. */
function ownerList(
  page: FlatPage,
  lists: FlatList[],
  rows: Map<string, NamedRow[]>,
): string | null {
  const own = new Set(page.properties.map(same));
  let best: { key: string; score: number } | null = null;
  for (const { list, filled } of rows.get(same(page.title)) ?? []) {
    const shared = filled.filter((c) => own.has(c)).length;
    const score = shared - (filled.length - shared) - (own.size - shared);
    if (!best || score > best.score) best = { key: list, score };
  }
  if (best) return best.key;
  // La plantilla de una base no figura en su lista, pero tiene sus mismas propiedades
  if (own.size === 0) return null;
  const table = lists.find((list) => {
    const columns = new Set(list.columns.map(same));
    return [...own].every((p) => columns.has(p));
  });
  return table?.key ?? null;
}

/** El padre (página o lista) de cada página y de cada lista; null si queda suelta. Nunca hay vueltas. */
export function flatParents(pages: FlatPage[], lists: FlatList[]): Map<string, string | null> {
  const byKey = (a: { key: string }, b: { key: string }) => (a.key < b.key ? -1 : 1);
  const sortedPages = [...pages].sort(byKey);
  const sortedLists = [...lists].sort(byKey);
  const owners = sortedLists.filter((list) => !isView(list, sortedLists));
  const rows = rowsByName(owners);
  const linkedBy = new Map<string, string[]>();
  for (const page of sortedPages) {
    for (const target of new Set(page.links)) {
      if (target !== page.key) linkedBy.set(target, [...(linkedBy.get(target) ?? []), page.key]);
    }
  }

  // Los padres posibles: la lista que la nombra o, si ninguna, las páginas que la enlazan
  const options = new Map<string, string[]>();
  for (const list of sortedLists) options.set(list.key, linkedBy.get(list.key) ?? []);
  for (const page of sortedPages) {
    const owner = ownerList(page, owners, rows);
    options.set(page.key, owner ? [owner] : (linkedBy.get(page.key) ?? []));
  }
  const children = new Map<string, string[]>();
  for (const [key, parents] of options)
    for (const parent of parents) {
      const inside = children.get(parent);
      if (inside) inside.push(key);
      else children.set(parent, [key]);
    }

  // De arriba hacia abajo: cada una cuelga del padre posible más cercano a la raíz
  const parents = new Map<string, string | null>();
  const descend = (roots: string[]) => {
    for (const root of roots) parents.set(root, null);
    const queue = [...roots];
    for (let at = 0; at < queue.length; at++) {
      for (const child of children.get(queue[at]!) ?? []) {
        if (parents.has(child)) continue;
        parents.set(child, queue[at]!);
        queue.push(child);
      }
    }
  };
  descend([...options.keys()].filter((key) => options.get(key)!.length === 0));

  // Lo que falta se enlaza en círculo («volver al inicio»): arriba va la que más contiene; si empatan, sueltas
  while (parents.size < options.size) {
    let circle: string[] | null = null;
    for (const key of options.keys()) {
      if (parents.has(key)) continue;
      const above = new Set<string>();
      const pending = [key];
      while (pending.length > 0) {
        for (const parent of options.get(pending.pop()!)!) {
          if (above.has(parent)) continue;
          above.add(parent);
          pending.push(parent);
        }
      }
      if (!circle || above.size < circle.length) circle = [...above];
    }
    const size = (key: string) => children.get(key)?.length ?? 0;
    const most = Math.max(...circle!.map(size));
    descend(circle!.filter((key) => size(key) === most).sort());
  }
  return parents;
}
