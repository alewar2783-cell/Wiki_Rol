import { type RolledTerm, rollFormula } from "@/engines/dice/roll";
import { modifierSchema } from "./modifier-schema";
import { describeModifier, type RollVisibility } from "./roll-input";

// Una fila del registro de tiradas (get_roll_log), lista para mostrar. El total y el desglose se
// calculan aquí con el motor de dados, reproduciendo los dados que tiró la base de datos.

export type RollRow = {
  id: string;
  created_at: string;
  session_id: string | null;
  session_number: number | null;
  session_title: string | null;
  /** null si la persona borró su cuenta: la tirada queda, sin nombre (A8b). */
  player_name: string | null;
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
  /** `use`: un aviso de que alguien usó una habilidad (sin dados). */
  kind?: "roll" | "use";
  message?: string | null;
  undone_at?: string | null;
  /** Se tiró sin conexión (T6d): lo dice la base, no quien tiró. */
  offline?: boolean;
};

/** Una sesión de juego (F5.4): "Sesión 3: La cripta". */
export type SessionRef = { id: string; number: number; title: string | null };

export type RollEntry = {
  id: string;
  createdAt: string;
  /** La sesión de juego en la que se tiró (null: fuera de sesión). */
  session: SessionRef | null;
  /** "Lyra (Ana)", o "GM". */
  who: { player: string | null; character: string | null; gm: boolean };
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
  kind: "roll" | "use";
  /** El texto de un aviso de uso («Lyra usó Bola de fuego»). */
  message: string | null;
  /** Cuándo se deshizo el uso, si se deshizo: se muestra tachado. */
  undoneAt: string | null;
  /** No la tiró el servidor: se tiró en un celular sin conexión. Se avisa siempre y a todos. */
  offline: boolean;
};

const isDice = (value: unknown): value is number[][] =>
  Array.isArray(value) &&
  value.every((term) => Array.isArray(term) && term.every((die) => typeof die === "number"));

export function toRollEntry(row: RollRow): RollEntry {
  const modifiers = Array.isArray(row.modifiers)
    ? row.modifiers.flatMap((item) => {
        const parsed = modifierSchema.safeParse(item);
        return parsed.success ? [describeModifier(parsed.data)] : [];
      })
    : [];
  const rolled =
    !row.secret && row.expression && isDice(row.dice)
      ? rollFormula(row.expression, { rolled: row.dice })
      : null;
  return {
    id: row.id,
    createdAt: row.created_at,
    session:
      row.session_id && row.session_number !== null
        ? { id: row.session_id, number: row.session_number, title: row.session_title }
        : null,
    who: { player: row.player_name, character: row.character_name, gm: row.by_gm },
    mine: row.mine,
    visibility: row.visibility,
    secret: row.secret,
    label: row.source_label,
    expression: row.expression ?? "",
    originalFormula: row.original_formula,
    modifiers,
    result: rolled?.ok ? rolled.value : null,
    kind: row.kind ?? "roll",
    message: row.message ?? null,
    undoneAt: row.undone_at ?? null,
    offline: row.offline ?? false,
  };
}

/** Quién tiró: "GM", "Lyra (Ana)", o "Lyra" si la persona ya no está. */
export function rollAuthor({ player, character, gm }: RollEntry["who"], gmName: string): string {
  if (gm) return gmName;
  return character && player ? `${character} (${player})` : (character ?? player ?? "—");
}

/** "Sesión 3: La cripta" o "Sesión 3". */
export const sessionName = (session: Pick<SessionRef, "number" | "title">) =>
  `Sesión ${session.number}${session.title ? `: ${session.title}` : ""}`;

export type RollGroup = { session: SessionRef | null; entries: RollEntry[] };

/**
 * El registro agrupado por sesión de juego (LOG-05), en el mismo orden (lo más nuevo primero):
 * cada racha de tiradas seguidas de la misma sesión (o de fuera de sesión) es un grupo.
 */
export function groupBySession(entries: readonly RollEntry[]): RollGroup[] {
  const groups: RollGroup[] = [];
  for (const entry of entries) {
    const last = groups.at(-1);
    if (last && (last.session?.id ?? null) === (entry.session?.id ?? null)) {
      last.entries.push(entry);
    } else {
      groups.push({ session: entry.session, entries: [entry] });
    }
  }
  return groups;
}

export type RollLog = {
  entries: RollEntry[];
  /** Hay tiradas más antiguas que pedir ("Ver tiradas anteriores"). */
  hasMore: boolean;
  /** La partida del registro y su sesión de juego en curso (F5.4). */
  playthroughId: string | null;
  activeSession: SessionRef | null;
  /** Los retratos de los personajes que aparecen en estas tiradas, por nombre. */
  portraits: Record<string, string>;
};
