// Qué cosa guardada corresponde a una dirección. No depende de cómo se escriba el título: vale la dirección con que se guardó
// o la que lleva su id (entero, o los 8 últimos caracteres). Lo usan la app sin conexión y la web, para abrir al instante.

const decode = (value: string) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};
export const cleanPath = (path: string) => decode(path).toLowerCase().replace(/\/+$/, "");

export type Placed = { id: string; worldSlug: string; path: string };

export function placedAt<T extends Placed>(
  all: readonly T[],
  pathname: string,
  place: "p" | "fichas",
): T | null {
  const path = cleanPath(pathname);
  const match = new RegExp(`^/w/([^/]+)/${place}/(?:.*/)?([^/]+)$`).exec(path);
  const [, world, last] = match ?? [];
  if (!world || !last) return null;
  const same = all.find((one) => cleanPath(one.path) === path);
  if (same) return same;
  const short = /(?:^|-)([0-9a-f]{8})$/.exec(last)?.[1];
  return (
    all.find(
      (one) =>
        one.worldSlug.toLowerCase() === world &&
        (one.id === last || (short !== undefined && one.id.slice(-8) === short)),
    ) ?? null
  );
}
