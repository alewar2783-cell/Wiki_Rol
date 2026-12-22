import type { SheetDefinition } from "@/lib/sheets/definition";

// Cuentas chicas de la pantalla de plantillas: el resumen de cada tarjeta, la búsqueda, el nombre de una copia y qué
// cambió al guardar.

const NAME_MAX = 120;

/** Los módulos activos y sus campos: lo que recibe una ficha nueva. */
export function templateSize(definition: SheetDefinition): { modules: number; fields: number } {
  const modules = definition.modules.filter((module) => module.enabled !== false);
  return {
    modules: modules.length,
    fields: modules.reduce((total, module) => total + module.fields.length, 0),
  };
}

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/** Busca en el nombre, sin distinguir tildes ni mayúsculas. */
export const matchesName = (name: string, query: string) => plain(name).includes(plain(query));

/** «Aventurero» → «Aventurero (2)», o el primer número libre. */
export function copyName(name: string, taken: string[]): string {
  const used = new Set(taken);
  const base = name.replace(/ \(\d+\)$/, "");
  for (let n = 2; ; n += 1) {
    const suffix = ` (${n})`;
    const candidate = `${base.slice(0, NAME_MAX - suffix.length)}${suffix}`;
    if (!used.has(candidate)) return candidate;
  }
}

/** Qué cambió al guardar: los módulos se aplican aparte; las listas se leen en vivo. */
export type TemplateChange = { modules: boolean; lists: boolean };

export function templateChange(before: SheetDefinition, after: SheetDefinition): TemplateChange {
  const differs = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);
  return {
    modules: differs(before.modules, after.modules),
    lists:
      differs(before.itemOptions, after.itemOptions) ||
      differs(before.abilityOptions, after.abilityOptions),
  };
}

/** Las partidas con sesión abierta entre las fichas elegidas (sus nombres, sin repetir). */
export function liveNames(
  sheets: { playthroughId: string; playthroughName: string }[],
  livePlaythroughs: string[],
): string[] {
  return [
    ...new Set(
      sheets
        .filter((sheet) => livePlaythroughs.includes(sheet.playthroughId))
        .map((sheet) => sheet.playthroughName),
    ),
  ];
}
