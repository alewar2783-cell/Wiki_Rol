import { z } from "zod";

// Las formas del dibujo (los nombres son los de la herramienta de scripts/mapas). Se usan dos veces: al importar, para
// guardar solo lo conocido, y al leer, para no pasarle al motor algo roto.

const n = z.number().finite();
export const pointShape = z.tuple([n, n]);
const line = z.array(pointShape).min(2).max(2000);

export const drawingShape = z.object({
  relleno: n.optional(),
  relieve: z
    .array(z.object({ pieza: z.string().max(60), x: n, y: n, ancho: n, v: n.optional() }))
    .max(5000)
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
