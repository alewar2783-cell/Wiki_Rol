import type { SheetItem } from "./inventory";

// La categoría de 1 a 10 de un objeto y sus tipos para leer. Aparte de inventory.ts, sin dependencias: lo usa también la app
// sin conexión.

export const MIN_GRADE = 1;
export const MAX_GRADE = 10;

/** Una categoría válida: de 1 a 10, con un decimal como mucho (la misma regla que la base). */
export function isGrade(value: number): boolean {
  return value >= MIN_GRADE && value <= MAX_GRADE && Number(value.toFixed(1)) === value;
}

/** Si el objeto lleva categoría: por su tipo, o porque ya tiene una (cambiar el molde no la esconde). */
export function takesGrade(
  item: Pick<SheetItem, "types" | "grade">,
  graded: readonly string[] | undefined,
): boolean {
  return item.grade !== null || item.types.some((type) => graded?.includes(type));
}

/** Los tipos para leer, con la categoría al lado del que la usa: «Reliquia 3,5». */
export function typeLabels(
  item: Pick<SheetItem, "types" | "grade">,
  graded: readonly string[] | undefined,
): string[] {
  if (item.grade === null) return [...item.types];
  const grade = String(item.grade).replace(".", ",");
  const owner = item.types.findIndex((type) => graded?.includes(type));
  // Sin un tipo que la use (el molde cambió), la categoría se lee igual
  if (owner < 0) return [...item.types, grade];
  return item.types.map((type, index) => (index === owner ? `${type} ${grade}` : type));
}
