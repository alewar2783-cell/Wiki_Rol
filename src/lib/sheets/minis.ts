// Lógica pura de las mini-fichas: límites, tarjetas y duración. Nada de esto toca la base.

export { MINIS_MODULE } from "./definition";

/** Los límites de la spec: mini-fichas vivas por partida y por personaje, y modelos por mundo. */
export const MAX_MINIS_PER_PLAYTHROUGH = 40;
export const MAX_MINIS_PER_OWNER = 20;
export const MAX_MODELS_PER_WORLD = 100;
export const MINI_NAME_MAX = 80;

export type MiniKind = "character" | "mini" | "model";
export type MiniDurationKind = "rounds" | "rest";

/** Lo que muestra una tarjeta de mini-ficha, ya filtrado por quien mira. */
export type MiniCard = {
  id: string;
  name: string;
  portraitAssetId: string | null;
  templateName: string | null;
  starred: boolean;
  dismissed: boolean;
  durationKind: MiniDurationKind | null;
  roundsLeft: number | null;
  /** La participación a la que está asignada; nula si está suelta. */
  ownerParticipationId: string | null;
  /** El personaje dueño, para el GM; nulo si está suelta. */
  ownerName: string | null;
  /** El primer recurso visible del molde (la vida, normalmente). */
  primaryResource: { label: string; current: number; max: number | null } | null;
  /** Los estados prendidos que quien mira puede ver. */
  statuses: string[];
  position: string;
};

/** Un modelo del catálogo de mini-fichas, como lo ve quien mira: el jugador solo recibe el resumen de los públicos. */
export type WorldMini = {
  id: string;
  name: string;
  templateName: string | null;
  /** El nombre del primer recurso del molde (Vida, normalmente), sin su valor. */
  primaryResourceLabel: string | null;
  /** Solo el GM la recibe: si los jugadores lo ven. */
  isPublic?: boolean;
};

/** «3 rondas», «1 ronda», «Hasta descansar» o vacío si no tiene duración. */
export function durationText(kind: MiniDurationKind | null, roundsLeft: number | null): string {
  if (kind === "rest") return "Hasta descansar";
  if (kind === "rounds") {
    const left = roundsLeft ?? 0;
    return left === 1 ? "1 ronda" : `${left} rondas`;
  }
  return "";
}

/**
 * La etiqueta de una tirada hecha desde una mini-ficha: «Lobo gris (de Lyra) · Tirar Ataque» (suelta: solo su nombre).
 * Nunca pasa de 100 letras, el tope del registro.
 */
export function miniRollLabel(name: string, ownerName: string | null, label: string): string {
  const who = ownerName ? `${name} (de ${ownerName})` : name;
  const text = label ? `${who} · ${label}` : who;
  return text.length <= 100 ? text : `${text.slice(0, 99)}…`;
}

/** Vivas y despedidas; en las vivas, primero las de estrella y después el orden de la ficha. */
export function groupMinis(cards: MiniCard[]): { alive: MiniCard[]; dismissed: MiniCard[] } {
  const byOrder = (a: MiniCard, b: MiniCard) =>
    Number(b.starred) - Number(a.starred) || a.position.localeCompare(b.position);
  return {
    alive: cards.filter((one) => !one.dismissed).sort(byOrder),
    dismissed: cards.filter((one) => one.dismissed).sort(byOrder),
  };
}
