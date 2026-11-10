import { z } from "zod";
import { MAX_LAYER_NAME, MAX_MAP_NAME, MAX_MAP_SIDE, MAX_PIN_LABEL } from "./limits";
import { PIN_COLOR_KEYS, PIN_ICONS } from "./pins";

// Lo que el GM manda al crear o cambiar un mapa, una capa o un pin (F8b). La base vuelve a
// comprobarlo todo (en particular que el pin caiga dentro de la imagen, que depende del mapa).

const id = z.uuid();

export const mapInput = z.object({
  name: z.string().trim().min(1).max(MAX_MAP_NAME),
  /** Página del mundo a la que se asocia el mapa (opcional). */
  pageId: id.nullable().optional(),
  /** Expansión a la que pertenece (opcional). */
  expansionId: id.nullable().optional(),
});
export type MapInput = z.infer<typeof mapInput>;

export const layerInput = z.object({
  name: z.string().trim().min(1).max(MAX_LAYER_NAME),
  opacity: z.number().min(0).max(1).default(1),
});
export type LayerInput = z.infer<typeof layerInput>;

export const pinInput = z
  .object({
    layerId: id.nullable(),
    // z.number() ya rechaza NaN e infinito. El tope exacto (el tamaño del mapa) lo comprueba la base;
    // acá se corta lo que no cabe en ninguna imagen.
    x: z.number().min(0).max(MAX_MAP_SIDE),
    y: z.number().min(0).max(MAX_MAP_SIDE),
    label: z.string().trim().max(MAX_PIN_LABEL),
    icon: z.enum(PIN_ICONS),
    color: z.enum(PIN_COLOR_KEYS),
    targetPageId: id.nullable(),
    targetMapId: id.nullable(),
  })
  .refine((pin) => !(pin.targetPageId && pin.targetMapId), {
    message: "Un pin lleva a una página o a un mapa, no a los dos",
    path: ["targetMapId"],
  });
export type PinInput = z.infer<typeof pinInput>;
