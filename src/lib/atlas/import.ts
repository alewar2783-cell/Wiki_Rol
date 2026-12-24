import { strFromU8, unzipSync } from "fflate";
import { z } from "zod";
import { drawingShape, islandShape, placeShape, pointShape, viaShape, zoneShape } from "./shapes";

// Lee el .zip que exporta la herramienta de escritorio (scripts/mapas, «Llevar a la wiki»):
//   atlas.json           {version: 1, atlas: {mapas: {…}}, mapas: {<clave>: {receta, islas}}}
//   suelos/<clave>.webp  el suelo pintado de cada mapa
//   islas/<clave>-<isla>.webp
// Solo pasa lo que la wiki dibuja: la costa, los terrenos y las notas de la herramienta se quedan en la PC. Si un lugar
// estaba marcado como visto, acá no cuenta: en la wiki todo entra oculto.

export const MAX_ATLAS_ZIP_BYTES = 150 * 1024 * 1024;

const key = z.string().regex(/^[a-z0-9-]{1,60}$/);
const markKey = z.string().min(1).max(200);
const label = z.string().trim().min(1).max(120);
const n = z.number().finite();

const nodeShape = z.object({
  en: key.optional(),
  centro: pointShape.optional(),
  escala: n.min(0.1).max(1000).optional(),
  zona: z.string().optional(),
  lugar: z.string().optional(),
});
const recipeShape = drawingShape.extend({
  nombre: label,
  lugares: z
    .array(placeShape.extend({ id: z.string().min(1).max(60), nombre: z.string().trim().max(120) }))
    .max(1000)
    .default([]),
  zonas: z
    .array(zoneShape.extend({ nombre: label, clave: z.string().max(120).optional() }))
    .max(200)
    .default([]),
  islas: z
    .array(
      z.object({
        id: z.string().regex(/^\w{1,40}$/),
        nombre: label,
        costa: islandShape.shape.costa.optional(),
      }),
    )
    .max(50)
    .default([]),
  caminos: z
    .array(z.object({ de: z.string(), a: z.string(), por: viaShape.default([]) }))
    .max(1000)
    .default([]),
});
const fileShape = z.object({
  version: z.literal(1),
  atlas: z.object({ mapas: z.record(key, nodeShape) }),
  mapas: z.record(
    key,
    z.object({ receta: recipeShape, islas: z.record(z.string(), islandShape.shape.caja) }),
  ),
});

/** Lo que recibe `import_atlas` (la base vuelve a comprobar de quién es cada id). */
export const atlasPayloadSchema = z.object({
  marks: z
    .array(z.object({ key: markKey, kind: z.enum(["place", "zone", "island"]), name: label }))
    .max(3000),
  maps: z
    .array(
      z.object({
        id: z.uuid(),
        key,
        parent: key.nullable(),
        mark: markKey.nullable(),
        x: n.nullable(),
        y: n.nullable(),
        scale: n.nullable(),
        hash: z.string().min(1).max(100),
        /** Se editó en la wiki: conservar eso y traer del archivo solo el suelo y las islas. */
        keep: z.boolean().optional(),
        /** Se editó en la wiki y se reemplaza a sabiendas: la revisión que se vio al preguntar. */
        base: z.uuid().optional(),
        drawing: drawingShape,
        spots: z
          .array(
            z.object({
              mark: markKey,
              data: z.union([
                placeShape.strict(),
                zoneShape.strict(),
                islandShape.extend({ hash: z.string().max(100) }).strict(),
              ]),
              asset: z.uuid().nullable(),
            }),
          )
          .max(1500),
        roads: z.array(z.object({ from: markKey, to: markKey, via: viaShape })).max(1000),
      }),
    )
    .min(1)
    .max(60),
});
export type AtlasPayload = z.infer<typeof atlasPayloadSchema>;
type PayloadMap = AtlasPayload["maps"][number];

export type ImportedIsland = {
  mark: string;
  image: Uint8Array;
  data: z.infer<typeof islandShape>;
};
/** Un mapa del archivo: lo que va a la base, más las imágenes que faltan subir. */
export type ImportedMap = Omit<PayloadMap, "id" | "hash"> & {
  name: string;
  ground: Uint8Array;
  islands: ImportedIsland[];
};
export type ImportedAtlas = { marks: AtlasPayload["marks"]; maps: ImportedMap[] };

/** El mismo lugar visto en varios mapas (`comparte`, en motor.js). */
const isShared = (id: string) => /^[vmc]\d+$|^n[a-z0-9]{6,}$/.test(id);

/** El atlas del .zip, con los mapas de afuera hacia adentro, o null si el archivo no es de la herramienta. */
export function readAtlasZip(bytes: Uint8Array): ImportedAtlas | null {
  let files: Record<string, Uint8Array>;
  let raw: unknown;
  try {
    files = unzipSync(bytes, {
      filter: ({ name }) => name === "atlas.json" || /^(suelos|islas)\/[\w-]+\.webp$/.test(name),
    });
    raw = JSON.parse(strFromU8(files["atlas.json"] ?? new Uint8Array()));
  } catch {
    return null;
  }
  const parsed = fileShape.safeParse(raw);
  if (!parsed.success) return null;
  const { atlas, mapas } = parsed.data;

  const order = outsideIn(Object.keys(mapas), atlas.mapas);
  if (!order || order.length === 0) return null;

  const marks = new Map<string, AtlasPayload["marks"][number]>();
  const zoneKeys = new Map<string, string>(); // «mapa/clave de la zona» → la clave de su marca
  const maps: ImportedMap[] = [];

  for (const mapKey of order) {
    const { receta, islas } = mapas[mapKey]!; // `order` sale de estas mismas claves
    const ground = files[`suelos/${mapKey}.webp`];
    if (!ground) return null;

    const placeKey = (id: string, at = mapKey) => (isShared(id) ? `p:${id}` : `p:${at}/${id}`);
    const spots = new Map<string, PayloadMap["spots"][number]>();
    const put = (
      mark: string,
      kind: AtlasPayload["marks"][number]["kind"],
      name: string,
      data: PayloadMap["spots"][number]["data"],
    ) => {
      // El nombre que vale es el del mapa de más afuera
      if (!marks.has(mark)) marks.set(mark, { key: mark, kind, name });
      spots.set(mark, { mark, data, asset: null });
    };

    for (const { id, nombre, ...data } of receta.lugares) {
      put(placeKey(id), "place", nombre || data.tipo, data);
    }
    for (const { nombre, clave, ...data } of receta.zonas) {
      const own = clave || nombre;
      let mark = `z:${own}`;
      for (let i = 2; spots.has(mark); i++) mark = `z:${own}#${i}`; // dos zonas con el mismo nombre
      if (!zoneKeys.has(`${mapKey}/${own}`)) zoneKeys.set(`${mapKey}/${own}`, mark);
      put(mark, "zone", nombre, data);
    }
    const islands: ImportedIsland[] = [];
    for (const { id, nombre, costa } of receta.islas) {
      const image = files[`islas/${mapKey}-${id}.webp`];
      const caja = islas[id];
      if (!image || !caja || !costa) continue; // todavía sin pintar
      const mark = `i:${mapKey}/${id}`;
      marks.set(mark, { key: mark, kind: "island", name: nombre });
      islands.push({ mark, image, data: { caja, costa } });
    }

    const node = atlas.mapas[mapKey];
    const inside = node?.en && node.centro && node.escala ? node : null;
    const parentMark = inside
      ? inside.lugar
        ? placeKey(inside.lugar, inside.en)
        : (zoneKeys.get(`${inside.en}/${inside.zona}`) ?? null)
      : null;
    // Sin el lugar o la zona que lo contiene no se podría decidir quién lo ve
    if (inside && (!parentMark || !marks.has(parentMark))) return null;

    maps.push({
      key: mapKey,
      name: receta.nombre,
      parent: inside?.en ?? null,
      mark: parentMark,
      x: inside?.centro?.[0] ?? null,
      y: inside?.centro?.[1] ?? null,
      scale: inside?.escala ?? null,
      drawing: drawingShape.parse(receta),
      spots: [...spots.values()],
      roads: receta.caminos
        .map((road) => ({ from: placeKey(road.de), to: placeKey(road.a), via: road.por }))
        .filter((road) => spots.has(road.from) && spots.has(road.to)),
      ground,
      islands,
    });
  }
  return { marks: [...marks.values()], maps };
}

/** Las claves con cada mapa después del que lo contiene; null si falta uno o si se contienen en círculo. */
function outsideIn(
  keys: string[],
  nodes: Record<string, z.infer<typeof nodeShape>>,
): string[] | null {
  const done = new Set<string>();
  let pending = keys;
  while (pending.length > 0) {
    const ready = pending.filter((one) => {
      const parent = nodes[one]?.en;
      return !parent || done.has(parent);
    });
    if (ready.length === 0) return null;
    for (const one of ready) done.add(one);
    pending = pending.filter((one) => !done.has(one));
  }
  return [...done];
}

export async function hashOf(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
