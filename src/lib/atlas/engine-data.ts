import type { EngineData, EngineRecipe } from "../../../scripts/mapas/kit/atlas/motor";
import pieces from "./pieces.json";
import { drawingShape, islandShape, placeShape, viaShape, zoneShape } from "./shapes";
import type { Atlas } from "./types";

/** El motor reconoce por esta forma al mismo lugar visto en varios mapas (`comparte`, en motor.js). */
export const engineId = (markId: string) => `n${markId.replaceAll("-", "")}`;

/** El id de la marca a partir del que usa el motor. */
export const markIdOf = (engine: string) =>
  engine.slice(1).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");

/** Lo que devuelve la base, en la forma que dibuja el motor de scripts/mapas. Lo que no tiene la forma esperada se saltea. */
export function toEngineData(atlas: Atlas): EngineData {
  const kinds = new Map(atlas.maps.flatMap((map) => map.marks.map((mark) => [mark.id, mark.kind])));
  const data: EngineData = {
    atlas: { raiz: atlas.root, mapas: {} },
    mapas: {},
    piezas: pieces,
  };

  for (const map of atlas.maps) {
    const { parent } = map;
    data.atlas.mapas[map.id] = parent
      ? {
          en: parent.id,
          centro: [parent.x, parent.y],
          escala: parent.scale,
          ...(kinds.get(parent.mark) === "place"
            ? { lugar: engineId(parent.mark) }
            : { zona: parent.mark }),
        }
      : {};

    const drawing = drawingShape.safeParse(map.drawing);
    const recipe: EngineRecipe = {
      ...(drawing.success ? drawing.data : { relieve: [], calles: [], muros: [] }),
      nombre: map.name,
      lugares: [],
      zonas: [],
      islas: [],
      caminos: [],
    };
    const boxes: Record<string, number[]> = {};

    for (const mark of map.marks) {
      const common = { nombre: mark.name, visto: mark.shown };
      if (mark.kind === "place") {
        const shape = placeShape.safeParse(mark.data);
        if (shape.success) recipe.lugares.push({ ...shape.data, ...common, id: engineId(mark.id) });
      } else if (mark.kind === "zone") {
        const shape = zoneShape.safeParse(mark.data);
        if (shape.success) recipe.zonas.push({ ...shape.data, ...common, clave: mark.id });
      } else if (mark.asset) {
        const shape = islandShape.safeParse(mark.data);
        if (!shape.success) continue;
        recipe.islas.push({ ...common, id: mark.id, costa: shape.data.costa });
        boxes[mark.id] = shape.data.caja;
      }
    }
    for (const road of map.roads) {
      const via = viaShape.safeParse(road.via);
      recipe.caminos.push({
        de: engineId(road.from),
        a: engineId(road.to),
        por: via.success ? via.data : [],
        visto: true,
      });
    }
    data.mapas[map.id] = { receta: recipe, islas: boxes, suelo: map.ground };
  }
  return data;
}
