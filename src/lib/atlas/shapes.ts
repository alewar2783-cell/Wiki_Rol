import { z } from "zod";

// Las formas del dibujo (los nombres son los de la herramienta de scripts/mapas). Se usan dos veces: al importar, para
// guardar solo lo conocido, y al leer, para no pasarle al motor algo roto.

const n = z.number().finite();
export const pointShape = z.tuple([n, n]);
const line = z.array(pointShape).min(2).max(2000);

/** Cuántos dibujos sueltos entran en un mapa. */
export const MAX_PIECES = 5000;

export const drawingShape = z.object({
  relleno: n.optional(),
  relieve: z
    .array(z.object({ pieza: z.string().max(60), x: n, y: n, ancho: n, v: n.optional() }))
    .max(MAX_PIECES)
    .default([]),
  calles: z
    .array(z.object({ ancho: n, puntos: line }))
    .max(500)
    .default([]),
  muros: z
    .array(
      z.object({
        puntos: line,
        alto: n.optional(),
        torre: n.optional(),
        cerrado: z.boolean().optional(),
        estilo: z.string().max(30).optional(),
      }),
    )
    .max(200)
    .default([]),
});

export const placeShape = z.object({
  tipo: z.string().max(30),
  pieza: z.string().max(60),
  x: n,
  y: n,
  ancho: n.positive(),
  v: n.optional(),
});

export const zoneShape = z.object({
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  puntos: z.array(pointShape).min(3).max(2000),
  rotulo: pointShape.optional(),
  relleno: n.optional(),
  libre: z.boolean().optional(),
});

export const islandShape = z.object({
  caja: z.tuple([n, n, n, n]),
  costa: z.array(z.array(pointShape).min(3)).max(50),
});

export const viaShape = z.array(pointShape).max(200);

const id = z.uuid();
const label = z.string().trim().min(1).max(120);

/** Lo que recibe `save_atlas_edit` (la base vuelve a comprobar de quién es cada id). */
export const atlasEditSchema = z.object({
  marks: z
    .array(
      z.object({ id, kind: z.enum(["place", "zone", "island"]), name: label, rename: z.boolean() }),
    )
    .max(3000),
  maps: z
    .array(
      z.object({
        id,
        /** Las revisiones que quien guarda reconoce: la que abrió, o las suyas que quedaron sin respuesta. */
        bases: z.array(id).min(1).max(50),
        next: id,
        drawing: drawingShape.optional(),
        spots: z
          .array(z.object({ mark: id, data: z.union([placeShape.strict(), zoneShape.strict()]) }))
          .max(1500),
        gone: z.array(id).max(1500),
        roads: z
          .array(z.object({ from: id, to: id, via: viaShape }))
          .max(1000)
          .optional(),
      }),
    )
    .min(1)
    .max(60),
});
export type AtlasEdit = z.infer<typeof atlasEditSchema>;
