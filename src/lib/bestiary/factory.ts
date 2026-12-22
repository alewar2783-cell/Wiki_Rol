import { generateNKeysBetween } from "fractional-indexing";

import base from "./factory-base.json";
import { pieceDataSchemas } from "./schema";
import type { PieceDataMap, PieceKind } from "./types";
import { plain } from "./words";

// La base de fábrica («Empezar con la base»): factory-base.json, con las piezas unidas por su clave. Acá se vuelven
// filas con ids del mundo. Solo lo usa la acción del servidor: no viaja al navegador.

/** Primero lo que otras piezas nombran. */
const ORDER = ["type", "group", "ability", "material", "gear", "modifier", "species"] as const;

export type LivePiece = {
  id: string;
  kind: string;
  name: string;
  base_key: string | null;
  position: string;
};
export type FactoryRow = {
  id: string;
  kind: PieceKind;
  name: string;
  data: PieceDataMap[PieceKind];
  origin: "base";
  base_key: string;
  position: string;
};

/**
 * Las piezas de fábrica que le faltan al mundo. Las que ya están (por su clave, o con el mismo nombre) no se
 * repiten: lo que las nombraba pasa a usar la que hay.
 */
export function factoryRows(live: readonly LivePiece[], newId: () => string): FactoryRow[] {
  const rows: FactoryRow[] = [];
  const idOf = new Map<string, string>();
  const ref = (kind: PieceKind, key: string) => {
    const id = idOf.get(`${kind}:${key}`);
    if (!id) throw new Error(`Base de fábrica: falta ${kind} «${key}»`);
    return id;
  };
  const refs = (kind: PieceKind, keys: readonly string[]) => keys.map((key) => ref(kind, key));

  for (const kind of ORDER) {
    const same = live.filter((piece) => piece.kind === kind);
    const missing = base[kind].filter((piece) => {
      const found =
        same.find((one) => one.base_key === piece.key) ??
        same.find((one) => plain(one.name) === plain(piece.name));
      idOf.set(`${kind}:${piece.key}`, found?.id ?? newId());
      return !found;
    });
    const last = same.reduce<string | null>(
      (max, { position }) => (max === null || position > max ? position : max),
      null,
    );
    const positions = generateNKeysBetween(last, null, missing.length);
    missing.forEach(({ key, name, ...data }, index) => {
      const linked: Record<string, unknown> = { ...data };
      if ("typeId" in data) linked.typeId = ref("type", data.typeId);
      if ("abilities" in data) linked.abilities = refs("ability", data.abilities);
      if ("groupId" in data) linked.groupId = ref("group", data.groupId);
      if ("abilityId" in data) linked.abilityId = data.abilityId && ref("ability", data.abilityId);
      if ("common" in data) linked.common = refs("material", data.common);
      rows.push({
        id: ref(kind, key),
        kind,
        name,
        data: pieceDataSchemas[kind].parse(linked),
        origin: "base",
        base_key: key,
        position: positions[index]!,
      });
    });
  }
  return rows;
}
