/** ¿Son iguales, sin mirar el orden de las claves? (Postgres las reordena al guardar un jsonb.) */
export function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  // Lo que es undefined no se guarda
  const keys = (value: object) =>
    Object.entries(value).flatMap(([key, one]) => (one === undefined ? [] : [key]));
  const own = keys(a);
  return (
    own.length === keys(b).length &&
    own.every((key) =>
      same((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]),
    )
  );
}
