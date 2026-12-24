import { z } from "zod";

// Lo que devuelve `get_atlas`: un atlas ya recortado a lo que puede ver quien pregunta. La base decide; acá solo se
// comprueba la forma.

const id = z.uuid();

const markSchema = z.object({
  id,
  kind: z.enum(["place", "zone", "island"]),
  name: z.string(),
  page: z.object({ id, title: z.string() }).nullable(),
  /** ¿Ya la ve alguien más que el GM? Para un jugador, siempre. */
  shown: z.boolean(),
  data: z.record(z.string(), z.unknown()),
  /** La imagen de una isla (solo la recibe el GM). */
  asset: id.nullish(),
});

export const atlasSchema = z.object({
  root: id,
  /** El mapa que se pidió abrir. */
  focus: id,
  gm: z.boolean(),
  maps: z.array(
    z.object({
      id,
      name: z.string(),
      ground: id,
      parent: z
        .object({ id, mark: id, x: z.number(), y: z.number(), scale: z.number().positive() })
        .nullable(),
      drawing: z.record(z.string(), z.unknown()),
      marks: z.array(markSchema),
      roads: z.array(z.object({ from: id, to: id, via: z.unknown() })),
    }),
  ),
});

export type Atlas = z.infer<typeof atlasSchema>;
export type AtlasMark = z.infer<typeof markSchema>;
