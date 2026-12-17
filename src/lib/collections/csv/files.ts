export const MAX_CSV_BYTES = 2 * 1024 * 1024;
export const MAX_CSV_ROWS = 2000;
export const BATCH_SIZE = 50;

/** Un nombre de archivo seguro (sin caracteres que Windows o el navegador rechazan) con fecha AAAA-MM-DD. */
export function csvFileName(title: string, date: Date): string {
  const base =
    title
      .normalize("NFC")
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^\.+/, "")
      .slice(0, 80)
      .trim() || "coleccion";
  return `${base}-${date.toISOString().slice(0, 10)}.csv`;
}

/** Parte una lista en tandas de a `size`. */
export function chunk<T>(items: T[], size: number = BATCH_SIZE): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
