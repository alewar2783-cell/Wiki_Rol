import type { SheetField } from "./variables";

// Las Primarias se ven en grupos (Defensa, Movimiento y alcance, Daño), por la clave de cada campo.
// Lo que no está en ningún grupo va al final, en «Otras».

export type PrimaryGroupKey = "defensa" | "movimiento" | "dano" | "otras";

const GROUPS: readonly { key: Exclude<PrimaryGroupKey, "otras">; keys: readonly string[] }[] = [
  { key: "defensa", keys: ["armadura", "defensa", "vida_max", "mana_max", "resistencia"] },
  {
    key: "movimiento",
    keys: ["velocidad", "precision", "rango", "rango_invocaciones", "alcance", "esquiva"],
  },
  { key: "dano", keys: ["fuerza", "dano", "dano_magico", "dano_distancia"] },
];

/** Los campos de un módulo de Primarias repartidos en grupos, sin los grupos vacíos. */
export function primaryGroups(
  fields: readonly SheetField[],
): { key: PrimaryGroupKey; fields: SheetField[] }[] {
  const placed = new Set<string>();
  const groups: { key: PrimaryGroupKey; fields: SheetField[] }[] = GROUPS.map((group) => {
    const inGroup = fields.filter((field) => group.keys.includes(field.key));
    for (const field of inGroup) placed.add(field.id);
    return { key: group.key, fields: inGroup };
  });
  groups.push({ key: "otras", fields: fields.filter((field) => !placed.has(field.id)) });
  return groups.filter((group) => group.fields.length > 0);
}

/** Cuánto se llena la barra de un número (0 a 100): 100 es la barra llena. */
export function meterPercent(value: number | null, max = 100): number {
  if (value === null || !Number.isFinite(value) || max <= 0) return 0;
  return Math.max(0, Math.min(100, (Math.abs(value) / max) * 100));
}
