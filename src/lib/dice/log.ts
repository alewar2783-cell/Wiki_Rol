import { type RolledTerm, rollFormula } from "@/engines/dice/roll";
import { describeModifier, type Modifier, modifierSchema, type RollVisibility } from "./roll-input";

// Una fila del registro de tiradas (get_roll_log), lista para mostrar. El total y el desglose se
// calculan aquí con el motor de dados, reproduciendo los dados que tiró la base de datos.

export type RollRow = {
  id: string;
  created_at: string;
  player_name: string;
  character_name: string | null;
  by_gm: boolean;
  mine: boolean;
  secret: boolean;
  visibility: RollVisibility;
  source_label: string | null;
  expression: string | null;
  original_formula: string | null;
  modifiers: unknown;
  dice: unknown;
};

export type RollEntry = {
  id: string;
  createdAt: string;
  /** "Lyra (Ana)", o "GM". */
  who: { player: string; character: string | null; gm: boolean };
  mine: boolean;
  visibility: RollVisibility;
  /** Tirada secreta del GM vista por un jugador: solo se sabe que existió (D-03). */
  secret: boolean;
  label: string | null;
  expression: string;
  originalFormula: string | null;
  modifiers: string[];
  /** null si la tirada no cuadra (no debería pasar: los dados los pone la base). */
  result: { total: number; terms: RolledTerm[] } | null;
};

const isDice = (value: unknown): value is number[][] =>
  Array.isArray(value) &&
  value.every((term) => Array.isArray(term) && term.every((die) => typeof die === "number"));

export function toRollEntry(row: RollRow): RollEntry {
  const modifiers = Array.isArray(row.modifiers)
    ? row.modifiers.flatMap((item) => {
        const parsed = modifierSchema.safeParse(item);
        return parsed.success ? [describeModifier(parsed.data as Modifier)] : [];
      })
    : [];
  const rolled =
    !row.secret && row.expression && isDice(row.dice)
      ? rollFormula(row.expression, { rolled: row.dice })
      : null;
  return {
    id: row.id,
    createdAt: row.created_at,
    who: { player: row.player_name, character: row.character_name, gm: row.by_gm },
    mine: row.mine,
    visibility: row.visibility,
    secret: row.secret,
    label: row.source_label,
    expression: row.expression ?? "",
    originalFormula: row.original_formula,
    modifiers,
    result: rolled?.ok ? rolled.value : null,
  };
}
