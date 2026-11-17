import {
  BOSSES,
  CORRIDOR_ADJECTIVES,
  DANGER_WEIGHTS,
  DETAILS,
  ENEMIES,
  HEIGHTS,
  LIGHT_DESCRIPTIONS,
  LIGHT_SENSES,
  LIGHT_WEIGHTS,
  LOOT_BOSS,
  LOOT_GENERIC,
  LOOT_TREASURE,
  MINIONS,
  NOTES,
  NPCS,
  OBJECTS_CHAMBER,
  OBJECTS_REST,
  OPENINGS,
  PUZZLES,
  READ_SEEN,
  SIZE_ADJECTIVES,
  TRAPS,
  type Phrase,
  type PinEntry,
} from "./content-tables";
import { MAX_PINS_PER_ROOM } from "./limits";
import { chance, mulberry32, pick, pickMany, randInt, weighted } from "./prng";
import type { Danger, Light, PinKind, Room, RoomType } from "./types";

// Generador de contenido de una sala con semilla (mazmorras 1b). Puro: sin base ni Math.random, misma
// entrada → mismo contenido. Los textos salen de las tablas de content-tables.ts.

/** Una casilla = 1,5 m (la escala de la mayoría de los mapas de rol de mesa). */
export const METERS_PER_CELL = 1.5;

export type GeneratedPin = {
  kind: PinKind;
  label: string;
  quantity: number;
  notes: string;
  /** Posición dentro de la sala; los dos nulos = «sin lugar fijo» (no quedaban casillas libres). */
  dx: number | null;
  dy: number | null;
};

export type RoomContent = {
  danger: Danger;
  light: Light;
  lengthText: string;
  widthText: string;
  heightText: string;
  description: string;
  readAloud: string;
  pins: GeneratedPin[];
};

export type RoomContentInput = { roomType: RoomType; w: number; h: number; seed: number };

type Rand = () => number;
type Draft = Omit<GeneratedPin, "dx" | "dy">;
type Gender = "m" | "f";

// --- Medidas ---------------------------------------------------------------------------------------------

/** «4,5 m» o «6 m»: los valores son múltiplos de medio metro. */
function meters(value: number): string {
  const whole = Math.floor(value);
  return value === whole ? `${whole} m` : `${whole},5 m`;
}

// --- Texto ------------------------------------------------------------------------------------------------

const byGender = (pair: readonly [string, string], gender: Gender) => pair[gender === "m" ? 0 : 1];

function sizeAdjective(w: number, h: number, gender: Gender): string {
  const area = w * h;
  const size =
    area <= 2
      ? "tiny"
      : area <= 6
        ? "small"
        : area <= 16
          ? "medium"
          : area <= 30
            ? "large"
            : "huge";
  return byGender(SIZE_ADJECTIVES[size], gender);
}

/** «largo y estrecho», «corto»…: lo que se dice de un pasillo según su largo y su ancho. */
function corridorAdjectives(w: number, h: number, gender: Gender): string {
  const length = Math.max(w, h);
  const width = Math.min(w, h);
  const parts: string[] = [];
  if (length >= 8) parts.push(byGender(CORRIDOR_ADJECTIVES.long, gender));
  else if (length <= 2) parts.push(byGender(CORRIDOR_ADJECTIVES.short, gender));
  if (width === 1) parts.push(byGender(CORRIDOR_ADJECTIVES.narrow, gender));
  else if (width >= 3) parts.push(byGender(CORRIDOR_ADJECTIVES.wide, gender));
  return parts.join(" y ");
}

/** Una frase de la lista que sirve para una sala de ese área (si ninguna sirve, cualquiera). */
function pickPhrase(rand: Rand, phrases: readonly Phrase[], area: number): Phrase {
  const fitting = phrases.filter(
    (phrase) => area >= (phrase.minArea ?? 0) && area <= (phrase.maxArea ?? Infinity),
  );
  return pick(rand, fitting.length > 0 ? fitting : phrases);
}

function opening(rand: Rand, roomType: RoomType, w: number, h: number): string {
  const phrase = pickPhrase(rand, OPENINGS[roomType], w * h);
  const gender = phrase.gender ?? "f";
  const size =
    roomType === "corridor" ? corridorAdjectives(w, h, gender) : sizeAdjective(w, h, gender);
  // Sin adjetivo («tamaño medio») la marca desaparece y se limpian los espacios que deja
  return phrase.text
    .replace("{tam}", size)
    .replace(/ {2,}/g, " ")
    .replace(/\s+([.,;])/g, "$1")
    .trim();
}

// --- Pines ------------------------------------------------------------------------------------------------

type Tier = Exclude<Danger, "safe">;

/** Cuántos enemigos trae cada grupo, según el peligro de la sala. */
const ENEMY_QUANTITY: Record<Tier, readonly [number, number]> = {
  low: [2, 5],
  medium: [2, 4],
  high: [1, 3],
  deadly: [1, 2],
};

/** Cuántos grupos de enemigos tiene una cámara (con peso), según su peligro. */
const CHAMBER_GROUPS: Record<Danger, readonly (readonly [number, number])[]> = {
  safe: [[0, 1]],
  low: [
    [0, 30],
    [1, 70],
  ],
  medium: [
    [1, 50],
    [2, 50],
  ],
  high: [
    [2, 60],
    [3, 40],
  ],
  deadly: [
    [2, 50],
    [3, 50],
  ],
};

/** Lo mismo para las salas «otra»: menos grupos que en una cámara. */
const OTHER_GROUPS: Record<Danger, readonly (readonly [number, number])[]> = {
  safe: [[0, 1]],
  low: [
    [0, 60],
    [1, 40],
  ],
  medium: [
    [0, 30],
    [1, 70],
  ],
  high: [
    [1, 60],
    [2, 40],
  ],
  deadly: [[2, 1]],
};

/** Probabilidad de que un pasillo o un tesoro tenga una trampa, según su peligro (una sala segura no tiene). */
const TRAP_CHANCE: Record<Danger, number> = {
  safe: 0,
  low: 0.5,
  medium: 0.8,
  high: 1,
  deadly: 1,
};

function draft(rand: Rand, kind: PinKind, entry: PinEntry, quantity?: number): Draft {
  const [label, notes, qMin = 1, qMax = qMin] = entry;
  return { kind, label, notes, quantity: quantity ?? randInt(rand, qMin, qMax) };
}

function enemyGroups(rand: Rand, danger: Danger, count: number): Draft[] {
  if (danger === "safe") return [];
  const [min, max] = ENEMY_QUANTITY[danger];
  return pickMany(rand, ENEMIES[danger], count).map((entry) =>
    draft(rand, "enemy", entry, randInt(rand, min, max)),
  );
}

const several = (rand: Rand, kind: PinKind, list: readonly PinEntry[], count: number) =>
  pickMany(rand, list, count).map((entry) => draft(rand, kind, entry));

function draftPins(rand: Rand, roomType: RoomType, danger: Danger): Draft[] {
  switch (roomType) {
    case "entrance":
      return chance(rand, 0.35) ? several(rand, "note", NOTES, 1) : [];
    case "corridor":
      return chance(rand, TRAP_CHANCE[danger]) ? several(rand, "trap", TRAPS, 1) : [];
    case "chamber": {
      const pins = enemyGroups(rand, danger, weighted(rand, CHAMBER_GROUPS[danger]));
      if (chance(rand, 0.4)) pins.push(...several(rand, "loot", LOOT_GENERIC, 1));
      if (chance(rand, 0.2)) pins.push(...several(rand, "puzzle", PUZZLES, 1));
      if (chance(rand, 0.4)) pins.push(...several(rand, "object", OBJECTS_CHAMBER, 1));
      if (chance(rand, 0.15)) pins.push(...several(rand, "npc", NPCS, 1));
      return pins;
    }
    case "treasure": {
      const pins = several(rand, "loot", LOOT_TREASURE, randInt(rand, 1, 3));
      if (chance(rand, TRAP_CHANCE[danger])) pins.push(...several(rand, "trap", TRAPS, 1));
      // Un tesoro de peligro alto además tiene guardianes
      if (danger === "high") pins.push(...enemyGroups(rand, danger, 1));
      return pins;
    }
    case "boss": {
      const pins: Draft[] = [draft(rand, "enemy", pick(rand, BOSSES), 1)];
      pins.push(draft(rand, "enemy", pick(rand, MINIONS), randInt(rand, 2, 4)));
      pins.push(...several(rand, "loot", LOOT_BOSS, 1));
      return pins;
    }
    case "rest": {
      const pins = several(rand, "object", OBJECTS_REST, randInt(rand, 1, 2));
      if (chance(rand, 0.35)) pins.push(...several(rand, "npc", NPCS, 1));
      return pins;
    }
    case "other": {
      const pins = enemyGroups(rand, danger, weighted(rand, OTHER_GROUPS[danger]));
      pins.push(...several(rand, "object", OBJECTS_CHAMBER, randInt(rand, 0, 2)));
      if (chance(rand, 0.25)) pins.push(...several(rand, "loot", LOOT_GENERIC, 1));
      if (chance(rand, 0.25)) pins.push(...several(rand, "note", NOTES, 1));
      return pins;
    }
  }
}

/** Hasta `count` casillas distintas de una sala de `w × h`. */
function pickCells(rand: Rand, w: number, h: number, count: number): { dx: number; dy: number }[] {
  if (w * h <= 64) {
    const all = Array.from({ length: w * h }, (_, i) => ({ dx: i % w, dy: Math.floor(i / w) }));
    return pickMany(rand, all, count);
  }
  // Sala grande y pocos pines: sortear y descartar repetidas casi nunca falla
  const seen = new Set<string>();
  const cells: { dx: number; dy: number }[] = [];
  while (cells.length < count) {
    const cell = { dx: randInt(rand, 0, w - 1), dy: randInt(rand, 0, h - 1) };
    const key = `${cell.dx},${cell.dy}`;
    if (seen.has(key)) continue;
    seen.add(key);
    cells.push(cell);
  }
  return cells;
}

/** Les da casilla a los pines; los que no alcanzan quedan «sin lugar fijo». */
function placePins(rand: Rand, drafts: Draft[], w: number, h: number): GeneratedPin[] {
  const cells = pickCells(rand, w, h, Math.min(drafts.length, w * h));
  return drafts.map((one, index) => {
    const cell = cells[index];
    return { ...one, dx: cell?.dx ?? null, dy: cell?.dy ?? null };
  });
}

// --- Contenido de una sala ------------------------------------------------------------------------------

/** Peligro, luz, medidas, descripción, texto para leer en voz alta y pines de una sala, según su tipo y tamaño. */
export function generateRoomContent(input: RoomContentInput): RoomContent {
  const { roomType } = input;
  const w = Math.max(1, Math.floor(input.w));
  const h = Math.max(1, Math.floor(input.h));
  const area = w * h;
  const rand = mulberry32(input.seed);

  const danger = weighted(rand, DANGER_WEIGHTS[roomType]);
  const light = weighted(rand, LIGHT_WEIGHTS[roomType]);
  const height = pick(rand, HEIGHTS[roomType]);

  const description = [
    opening(rand, roomType, w, h),
    pick(rand, LIGHT_DESCRIPTIONS[light]),
    pickPhrase(rand, DETAILS[roomType], area).text,
  ].join(" ");

  const seen = pickPhrase(rand, READ_SEEN[roomType], area).text;
  const readAloud = chance(rand, 0.7) ? `${seen} ${pick(rand, LIGHT_SENSES[light])}` : seen;

  const pins = placePins(rand, draftPins(rand, roomType, danger), w, h).slice(0, MAX_PINS_PER_ROOM);

  return {
    danger,
    light,
    lengthText: meters(Math.max(w, h) * METERS_PER_CELL),
    widthText: meters(Math.min(w, h) * METERS_PER_CELL),
    heightText: meters(height),
    description,
    readAloud,
    pins,
  };
}

// --- Un piso entero ---------------------------------------------------------------------------------------

/** La semilla de una sala, derivada de la del piso y del índice de la sala (otra sala, otra semilla). */
export function roomSeed(floorSeed: number, index: number): number {
  let hash = Math.imul(floorSeed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(index + 1, 0xc2b2ae35);
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x7feb352d);
  hash ^= hash >>> 15;
  return hash >>> 0;
}

/** Le suma contenido a cada sala de un piso generado (pasillos incluidos), con la semilla de cada sala. */
export function addContentToRooms<R extends { roomType: RoomType; w: number; h: number }>(
  rooms: readonly R[],
  floorSeed: number,
): (R & { content: RoomContent })[] {
  return rooms.map((room, index) => ({
    ...room,
    content: generateRoomContent({
      roomType: room.roomType,
      w: room.w,
      h: room.h,
      seed: roomSeed(floorSeed, index),
    }),
  }));
}

/** El contenido con los nombres de campo de la base (snake_case), como lo esperan las funciones `replace_*`. */
export function roomContentPayload(content: RoomContent) {
  return {
    danger: content.danger,
    light: content.light,
    length_text: content.lengthText,
    width_text: content.widthText,
    height_text: content.heightText,
    read_aloud: content.readAloud,
    description: content.description,
    pins: content.pins.map((pin) => ({
      dx: pin.dx,
      dy: pin.dy,
      kind: pin.kind,
      label: pin.label,
      quantity: pin.quantity,
      notes: pin.notes,
    })),
  };
}

/** ¿La sala ya tiene algo que «Generar contenido» pisaría? (pines, textos o medidas) */
export function roomHasContent(
  room: Pick<Room, "lengthText" | "widthText" | "heightText" | "readAloud" | "description">,
  pinCount: number,
): boolean {
  const texts = [
    room.lengthText,
    room.widthText,
    room.heightText,
    room.readAloud,
    room.description,
  ];
  return pinCount > 0 || texts.some((text) => text.trim() !== "");
}
