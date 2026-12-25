import { drawingOf, type EditItem, markOf } from "./edit";
import pieces from "./pieces.json";
import { MAX_PIECES } from "./shapes";
import type { Atlas } from "./types";

// Las piezas que se pueden poner, cuánto miden y las mezclas del pincel. Las medidas son las de la herramienta de escritorio
// (editor.js), para que un mapa siga igual de proporcionado venga de donde venga lo dibujado.

export type PieceName = keyof typeof pieces;
export const PIECE_NAMES = Object.keys(pieces) as PieceName[];
export const PIECE_KINDS = ["lugares", "arboles", "relieve", "campo", "ciudad"] as const;
export type PieceKind = (typeof PIECE_KINDS)[number];
export const kindOf = (piece: PieceName) => pieces[piece].categoria as PieceKind;
export const imageOf = (piece: PieceName) => `/piezas-mapa/${pieces[piece].archivos[0]!.f}`;

const WIDTHS: Partial<Record<PieceName, number>> = {
  campos: 40,
  huerta: 25,
  molino: 13,
  granja: 15,
  puente: 14,
  casa: 12,
  manzana: 34,
  caseron: 22,
  torreon: 11,
  plaza: 50,
  jardin: 27,
  practica: 30,
  carro: 14,
  barriles: 8,
  estandarte: 7,
  torre_castillo: 14,
  cipres: 6,
  roca: 11,
  roca_nevada: 11,
  roca_arida: 12,
  charco: 25,
  colina: 34,
  duna: 32,
  pasto: 9,
  flores: 9,
  junco: 8,
  cactus: 6,
  palma: 11,
  sauce: 13,
};
const BIG = /^(ciudad|castillo|fortaleza|alcazar)/;
const MAX_DETAIL = 3.3;

/** Cuánto mide una pieza en el mapa más lejano. Null si no es una pieza conocida. */
function baseWidth(piece: string): number | null {
  if (!(piece in pieces)) return null;
  const name = piece as PieceName;
  const kind = kindOf(name);
  if (kind === "lugares") return BIG.test(name) ? 60 : /^(torre|faro|cartel)$/.test(name) ? 11 : 22;
  return WIDTHS[name] ?? (kind === "arboles" ? (/^bosque/.test(name) ? 38 : 9) : 40);
}

/**
 * Cuánto más grande se dibuja todo en ese mapa. Se saca de lo que ya tiene dibujado, que es con lo que hay que combinar; si
 * está vacío, de cuánto se acerca respecto del mundo.
 */
export function detailOf(map: Atlas["maps"][number], scale: number): number {
  const ratios = (drawingOf(map)?.relieve ?? [])
    .flatMap((piece) => {
      const base = baseWidth(piece.pieza);
      return base ? [piece.ancho / base] : [];
    })
    .sort((a, b) => a - b);
  return ratios[Math.floor(ratios.length / 2)] ?? Math.min(1 / scale, MAX_DETAIL);
}
export const widthOf = (piece: PieceName, detail: number) => (baseWidth(piece) ?? 40) * detail;

/** Qué pone cada mezcla del pincel, y en qué proporción. */
export const MIXES = {
  forest: { roble: 6, pino: 2, bosque_robles: 1 },
  pines: { pino: 7, bosque_pinos: 1 },
  snowy: { pino_nevado: 8, bosque_nevado: 1, roca_nevada: 1 },
  desert: { cactus: 4, roca_arida: 2, palma: 2, duna: 2, arbol_seco: 1 },
  swamp: { sauce: 5, junco: 4, charco: 1 },
  dry: { arbol_seco: 6, bosque_seco: 1 },
  mountains: { monte: 6, roca: 2 },
  snowyMountains: { monte_nevado: 6, roca_nevada: 1 },
  aridMountains: { monte_arido: 6, roca_arida: 2 },
  meadow: { flores: 4, pasto: 5 },
  crops: { campos: 5, huerta: 1, granja: 1 },
  houses: { casa: 6, caseron: 1, manzana: 2 },
} satisfies Record<string, Partial<Record<PieceName, number>>>;
export type MixName = keyof typeof MIXES;
export const MIX_NAMES = Object.keys(MIXES) as MixName[];

/** Una pieza de esa mezcla, al azar. */
export function pickPiece(mix: MixName, random: () => number = Math.random): PieceName {
  const entries = Object.entries(MIXES[mix]) as [PieceName, number][];
  let left = random() * entries.reduce((sum, [, weight]) => sum + weight, 0);
  return entries.find(([, weight]) => (left -= weight) < 0)?.[0] ?? entries[0]![0];
}

const round = (value: number) => Math.round(value * 10) / 10;
export const variant = () => Math.floor(Math.random() * 60);

export type LoosePiece = { pieza: string; x: number; y: number; ancho: number; v?: number };
export const loosePiece = (piece: PieceName, x: number, y: number, width: number): LoosePiece => ({
  pieza: piece,
  x: round(x),
  y: round(y),
  ancho: Math.max(1, round(width)),
  v: variant(),
});

/** Desde cuántos dibujos sueltos se avisa que queda poco lugar. */
export const NEARLY_FULL = MAX_PIECES * 0.9;
/** Los mapas que están por llegar al tope de dibujos sueltos, o que ya llegaron. */
export const crowdedMaps = (atlas: Atlas): { id: string; name: string; count: number }[] =>
  atlas.maps.flatMap((map) => {
    const count = drawingOf(map)?.relieve.length ?? 0;
    return count >= NEARLY_FULL ? [{ id: map.id, name: map.name, count }] : [];
  });

/** Suma dibujos sueltos a sus mapas. */
export function addPieces(atlas: Atlas, added: ReadonlyMap<string, LoosePiece[]>): Atlas {
  let changed = false;
  const maps = atlas.maps.map((map) => {
    const more = added.get(map.id);
    const drawing = more?.length ? drawingOf(map) : null;
    if (!more || !drawing) return map;
    changed = true;
    return { ...map, drawing: { ...drawing, relieve: [...drawing.relieve, ...more] } };
  });
  return changed ? { ...atlas, maps } : atlas;
}

type Look = { pieza: string; v?: number };
/** Con qué dibujo se ve un lugar o una pieza. Null si es otra cosa. */
export function lookOf(atlas: Atlas, item: EditItem): Look | null {
  const map = atlas.maps.find((one) => one.id === item.mapId);
  const data =
    item.kind === "mark"
      ? markOf(atlas, item)?.data
      : item.kind === "relieve"
        ? map && drawingOf(map)?.relieve[item.index]
        : null;
  if (typeof data?.pieza !== "string") return null;
  return { pieza: data.pieza, ...(typeof data.v === "number" && { v: data.v }) };
}
/** Cambia el dibujo, solo en ese mapa. */
export function setLook(atlas: Atlas, item: EditItem, look: Partial<Look>): Atlas {
  const maps = atlas.maps.map((map) => {
    if (map.id !== item.mapId) return map;
    if (item.kind === "mark") {
      const marks = map.marks.map((mark) =>
        mark.id === item.id ? { ...mark, data: { ...mark.data, ...look } } : mark,
      );
      return { ...map, marks };
    }
    const drawing = item.kind === "relieve" ? drawingOf(map) : null;
    if (!drawing || item.kind !== "relieve") return map;
    const relieve = drawing.relieve.map((piece, i) =>
      i === item.index ? { ...piece, ...look } : piece,
    );
    return { ...map, drawing: { ...drawing, relieve } };
  });
  return { ...atlas, maps };
}

const placeType = (piece: PieceName) =>
  BIG.test(piece) ? "capital" : (/^(pueblo|aldea)/.exec(piece)?.[0] ?? "especial");

/** Pone un lugar nuevo: nace oculto y sin página. */
export function addPlace(
  atlas: Atlas,
  mapId: string,
  piece: PieceName,
  name: string,
  [x, y]: readonly [number, number],
  width: number,
): { atlas: Atlas; item: EditItem } {
  const id = crypto.randomUUID();
  const { pieza, ...at } = loosePiece(piece, x, y, width);
  const data = { ...at, pieza, tipo: placeType(piece) };
  const mark = { id, kind: "place" as const, name, page: null, shown: false, data };
  const maps = atlas.maps.map((map) =>
    map.id === mapId ? { ...map, marks: [...map.marks, mark] } : map,
  );
  return { atlas: { ...atlas, maps }, item: { mapId, kind: "mark", id } };
}
