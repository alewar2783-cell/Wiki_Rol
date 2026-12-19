import { z } from "zod";
import { type PlayerFieldKind, playerFieldKinds } from "@/lib/sheets/definition";

// Formato `wikirol-ficha/1` (spec «ficha con tu IA»): el archivo que baja el jugador y lo que
// devuelve su IA. Lógica pura, sin interfaz: la misma que usará después la importación.

export const FORMAT_ID = "wikirol-ficha/1";

/** Topes de la spec. La base repetirá los mismos (PR 2): acá se avisa antes y mejor. */
export const IMPORT_LIMITS = {
  fileBytes: 200 * 1024,
  values: 300,
  newFields: 50,
  text: 20_000,
  name: 120,
  /** Por nota (antes era el tope de todas juntas); el total lo limita el archivo de 200 KB. */
  noteText: 20_000,
  notes: 200,
} as const;

export const importKeyPattern = /^[a-z0-9_]{1,40}$/;

/** Lo que la IA puede escribir: nunca un espacio de equipo (`slot`), que solo cambia el GM. */
export const importKinds = playerFieldKinds;
export type ImportKind = PlayerFieldKind;

/** Una nota: un título corto y su texto (puede ser largo: se parte). */
export const noteSchema = z.strictObject({
  // Un título largo no rechaza la ficha: se recorta y el completo queda en el texto (split-notes)
  titulo: z.string().default(""),
  texto: z.string(),
});

/**
 * Forma de la respuesta. Estricta: una clave desconocida se rechaza. `instrucciones`, `molde` y
 * `personaje` se aceptan (si la IA devuelve el archivo entero) pero se ignoran. El contenido de
 * `valores` y `nuevos` se valida línea por línea, para marcar cuál falla.
 */
export const aiResponseSchema = z.strictObject({
  formato: z.literal(FORMAT_ID),
  ficha_id: z.uuid(),
  valores: z.record(z.string(), z.unknown()).default({}),
  nuevos: z.array(z.unknown()).max(IMPORT_LIMITS.newFields).default([]),
  // Texto o lista de {titulo, texto}; un texto más largo que el tope se parte (split-notes.ts)
  notas: z.union([z.string(), z.array(noteSchema)]).default(""),
  instrucciones: z.unknown().optional(),
  molde: z.unknown().optional(),
  personaje: z.unknown().optional(),
});

/** Un campo nuevo que propone la IA. Estricto. */
export const newFieldSchema = z.strictObject({
  nombre: z.string().trim().min(1).max(IMPORT_LIMITS.name),
  tipo: z.enum(importKinds),
  valor: z.unknown(),
});

/** Cómo es el valor de cada tipo, con un ejemplo (para el molde del archivo). */
export const valueShapes: Record<ImportKind, Record<string, unknown>> = {
  number: { number: 12 },
  dice: { notation: "1d20+3" },
  text: { text: "un texto" },
  checkbox: { checked: true },
  resource: { current: 7, max: 10 },
  training: { current: 2, target: 10 },
  status: { on: true },
};
