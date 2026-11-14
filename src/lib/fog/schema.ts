import { z } from "zod";
import { MAX_FOG_CELLS, packedLength } from "./mask";

// F9b (niebla de guerra): forma de lo que el cliente manda al guardar la niebla de un mapa.
// La máscara viaja como base64 estándar con relleno, de la longitud exacta que corresponde a la grilla.

/** Base64 estándar (con relleno opcional al final); la longitud exacta se comprueba aparte. */
const BASE64_RE = /^[A-Za-z0-9+/]*={0,2}$/;

export const saveFogInput = z
  .object({
    mapId: z.uuid(),
    playthroughId: z.uuid(),
    cols: z.number().int().min(1).max(MAX_FOG_CELLS),
    rows: z.number().int().min(1).max(MAX_FOG_CELLS),
    // Lado de la celda en píxeles del mapa (lado mayor máximo del mapa: 8000 px).
    cell: z.number().int().min(1).max(8000),
    mask: z.string().regex(BASE64_RE),
  })
  .refine((input) => input.mask.length === packedLength(input.cols, input.rows), {
    message: "la máscara no tiene la longitud que corresponde a la grilla",
    path: ["mask"],
  });

export type SaveFogInput = z.infer<typeof saveFogInput>;

/** ¿La grilla guardada corresponde a las medidas actuales del mapa? (`ceil(medida / celda)` por lado). */
export function fogMatchesMap(
  input: { cols: number; rows: number; cell: number },
  map: { width: number; height: number },
): boolean {
  return (
    input.cols === Math.ceil(map.width / input.cell) &&
    input.rows === Math.ceil(map.height / input.cell)
  );
}
