/** Parte una lista de ids: van en la dirección de la consulta y con cientos no entran en una sola. */
export function chunks<T>(items: readonly T[], size = 100): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, i) =>
    items.slice(i * size, (i + 1) * size),
  );
}
