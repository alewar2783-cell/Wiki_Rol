import type { SheetCopy } from "./own-copy";
import { placedAt, type Placed } from "./placed";
import { isExpired, OWN_FORMAT } from "./policy";
import type { CopyContent } from "./reading-copy-shape";
import { deviceStore, type OfflineStore } from "./store";

// Abrir al instante lo que ya está guardado en este dispositivo, mientras llega lo de verdad. Las mismas reglas que sin
// conexión: solo de esta cuenta, con la sesión abierta y comprobado hace 7 días o menos. No escribe nada.

export type Quick = { kind: "page"; copy: CopyContent } | { kind: "sheet"; copy: SheetCopy };

type Entry = Placed & { kind: Quick["kind"]; row: string };

/** Dónde está cada cosa, para no leer todo lo guardado en cada página. Lo que se muestra se lee siempre de nuevo. */
let index: { account: string; at: number; entries: Entry[] } | null = null;
const INDEX_MS = 60 * 1000;

const readIndex = async (account: string, now: number, store: OfflineStore) => {
  const entries = await store.run("readonly", async (tx): Promise<Entry[]> => {
    const [pages, own] = [await tx.copies.all(), await tx.own.all()];
    return [
      ...pages.map(({ id, worldSlug, path }) => ({
        kind: "page" as const,
        row: id,
        id,
        worldSlug,
        path,
      })),
      ...own.flatMap((row) =>
        row.kind === "sheet"
          ? [
              {
                kind: "sheet" as const,
                row: row.id,
                id: row.copy.id,
                worldSlug: row.copy.worldSlug,
                path: row.copy.path,
              },
            ]
          : [],
      ),
    ];
  });
  index = { account, at: now, entries };
  return entries;
};

const find = (entries: readonly Entry[], pathname: string) =>
  placedAt(
    entries.filter((one) => one.kind === "page"),
    pathname,
    "p",
  ) ??
  placedAt(
    entries.filter((one) => one.kind === "sheet"),
    pathname,
    "fichas",
  );

/** Lo guardado para esa dirección, o null si no hay nada que se pueda mostrar. */
export async function quickCopy(
  account: string,
  href: string,
  now: number = Date.now(),
  store: OfflineStore = deviceStore,
): Promise<Quick | null> {
  const pathname = href.split(/[?#]/)[0] ?? "";
  if (!/^\/w\/[^/]+\/(p|fichas)\/./.test(pathname)) return null;
  const known =
    index?.account === account && Math.abs(now - index.at) < INDEX_MS ? index.entries : null;
  const entry = find(known ?? (await readIndex(account, now, store)), pathname);
  if (!entry) return null;
  return store.run("readonly", async (tx) => {
    const state = await tx.state();
    if (state?.account !== account || state.closed) return null;
    if (entry.kind === "page") {
      const copy = await tx.copies.get(entry.row);
      return copy && copy.account === account && !isExpired(copy, now)
        ? { kind: "page", copy }
        : null;
    }
    const row = await tx.own.get(entry.row);
    return row?.kind === "sheet" &&
      row.account === account &&
      row.format === OWN_FORMAT &&
      !isExpired(row, now)
      ? { kind: "sheet", copy: row.copy }
      : null;
  });
}
