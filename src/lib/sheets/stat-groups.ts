import type { SheetField } from "./variables";

// Las Primarias se ven en grupos (Básico, Movimiento y alcance, Daño), por la clave de cada campo.
// Lo que no está en ningún grupo va al final, en «Otras».

export type PrimaryGroupKey = "basico" | "movimiento" | "dano" | "otras";

const GROUPS: readonly { key: Exclude<PrimaryGroupKey, "otras">; keys: readonly string[] }[] = [
  { key: "basico", keys: ["armadura", "defensa", "vida_max", "mana_max", "resistencia"] },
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

export type StatGroupKey = "mente" | "manos" | "magia" | "otras";

const STAT_GROUPS: readonly { key: Exclude<StatGroupKey, "otras">; rule: RegExp }[] = [
  { key: "mente", rule: /^(voluntad|suerte|karma|talento|miedo|inteligencia|cordura|sabiduria)/ },
  { key: "magia", rule: /magi|hechic|conjur|invoca|mistic/ },
  { key: "manos", rule: /^(mano|manejo|arma|espada|arco|escudo|lanza|daga|punteria)/ },
];

/**
 * Las estadísticas de un módulo (Secundarias, Manejos…) en subgrupos con título. Si ninguna es
 * conocida, va todo junto en «otras» y no hace falta título.
 */
export function statGroups(
  fields: readonly SheetField[],
): { key: StatGroupKey; fields: SheetField[] }[] {
  const keyOf = (field: SheetField): StatGroupKey =>
    field.kind === "training"
      ? "otras"
      : (STAT_GROUPS.find((group) => group.rule.test(field.key))?.key ?? "otras");
  return (["mente", "manos", "magia", "otras"] as const)
    .map((key) => ({ key, fields: fields.filter((field) => keyOf(field) === key) }))
    .filter((group) => group.fields.length > 0);
}

const BODY =
  /^(edad|altura|peso|estatura|vida_estimada|contextura|sexo|genero|ojos|pelo|cabello|piel)/;

/** ¿El dato describe el cuerpo (edad, altura, peso)? Lo demás es del carácter. */
export const isBodyFact = (field: Pick<SheetField, "key">) => BODY.test(field.key);

/** Cuánto se llena la barra de un número (0 a 100): 100 es la barra llena. */
export function meterPercent(value: number | null, max = 100): number {
  if (value === null || !Number.isFinite(value) || max <= 0) return 0;
  return Math.max(0, Math.min(100, (Math.abs(value) / max) * 100));
}
