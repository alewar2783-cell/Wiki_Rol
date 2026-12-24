import { z } from "zod";
import type { VisibilityValue } from "@/lib/visibility";
import type { Atlas } from "./types";

// Lo que devuelve `atlas_gm_info`: quién ve cada marca y cada mapa. Solo para el GM.

const audienceShape = {
  visibility: z.enum(["gm", "all", "custom"]),
  visibleTo: z.array(z.uuid()),
  /** ¿Lo ve la partida que se está jugando? */
  seen: z.boolean(),
};
const markInfo = z.object({
  ...audienceShape,
  /** ¿Ve esa partida la página enlazada? Null si no tiene página. */
  pageSeen: z.boolean().nullable(),
});
const mapInfo = z.object({
  ...audienceShape,
  // Un mapa puede ser privado de quien lo creó: para una partida es lo mismo que oculto
  visibility: z
    .enum(["gm", "all", "custom", "private"])
    .transform((v) => (v === "private" ? "gm" : v)),
  /** El lugar o la zona que lo contiene. */
  mark: z.uuid().nullable(),
});
export const atlasGmInfoSchema = z.object({
  marks: z.record(z.string(), markInfo),
  maps: z.record(z.string(), mapInfo),
});
export type AtlasGmInfo = z.infer<typeof atlasGmInfoSchema>;

/** Sumar una partida a quienes ven algo. Lo que ya ven todos no cambia. */
export function reveal(value: VisibilityValue, playthroughId: string): VisibilityValue {
  if (value.visibility === "all") return { visibility: "all", visibleTo: [] };
  const before = value.visibility === "custom" ? value.visibleTo : [];
  return { visibility: "custom", visibleTo: [...new Set([...before, playthroughId])] };
}

/** Quitar una partida. Si no queda nadie, vuelve a estar oculto. */
export function conceal(value: VisibilityValue, playthroughId: string): VisibilityValue {
  if (value.visibility !== "custom") return { visibility: value.visibility, visibleTo: [] };
  const left = value.visibleTo.filter((id) => id !== playthroughId);
  return left.length > 0
    ? { visibility: "custom", visibleTo: left }
    : { visibility: "gm", visibleTo: [] };
}

/** Un lugar descubierto no se ve si ninguno de los mapas donde está se ve: el nombre del de más afuera, o null. */
export function hiddenMapOf(atlas: Atlas, info: AtlasGmInfo, markId: string): string | null {
  const maps = atlas.maps.filter((map) => map.marks.some((mark) => mark.id === markId));
  if (maps.length === 0 || maps.some((map) => info.maps[map.id]?.seen)) return null;
  return maps[0]!.name;
}
