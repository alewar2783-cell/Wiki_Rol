import { z } from "zod";
import { type PlayerFieldKind, playerFieldKinds } from "@/lib/sheets/definition";

// Formato `wikirol-ficha/1` (spec «ficha con tu IA»): el archivo que baja el jugador y lo que
// devuelve su IA. Lógica pura, sin interfaz: la misma que usará después la importación.

export const FORMAT_ID = "wikirol-ficha/1";

/** Topes de la spec. La base repetirá los mismos (PR 2): acá se avisa antes y mejor. */
export const IMPORT_LIMITS = {
  fileBytes: 200 * 1024,
  values: 300,
  /** Por importación: la base crea hasta 50. La pantalla parte el resto en más tandas. */
  newFields: 50,
  /** En un archivo: más de 50 no se rechaza, se importa por tandas (hasta lo que acepta la base). */
  fileNewFields: 300,
  text: 20_000,
  name: 120,
  /** Por nota (antes era el tope de todas juntas); el total lo limita el archivo de 200 KB. */
  noteText: 20_000,
  notes: 200,
  ref: 80,
  /** Lo que la pantalla manda a la base en cada tanda (la base tiene los mismos topes). */
  batchNewFields: 50,
  batchNotes: 40,
  /** Objetos (spec «bases de datos» §4.3): hasta 40 por tanda y 100 nuevos por importación. */
  batchObjects: 40,
  fileObjects: 300,
  objectName: 120,
  /** Un tipo o una rareza de objeto (la base y las listas del mundo usan 60). */
  objectOption: 60,
  objectTypes: 10,
  objectEffects: 2_000,
  objectBody: 20_000,
  objectQuantity: 1_000_000,
  objectSlotCost: 99,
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
  nuevos: z.array(z.unknown()).max(IMPORT_LIMITS.fileNewFields).default([]),
  // Texto o lista de {titulo, texto}; un texto más largo que el tope se parte (split-notes.ts)
  notas: z.union([z.string(), z.array(noteSchema)]).default(""),
  // Sección opcional (PR 4): cada objeto se valida por separado, para marcar cuál falla
  objetos: z.array(z.unknown()).max(IMPORT_LIMITS.fileObjects).default([]),
  // Qué parte de la ficha trae este archivo (stats, reliquias, relato…): solo se muestra
  tanda: z.string().max(120).optional(),
  instrucciones: z.unknown().optional(),
  molde: z.unknown().optional(),
  personaje: z.unknown().optional(),
});

/** Un campo nuevo que propone la IA. Estricto. */
export const newFieldSchema = z.strictObject({
  // Nombre estable que elige la IA: al repetir la tanda, el campo se actualiza en vez de duplicarse
  ref: z.string().trim().min(1).max(IMPORT_LIMITS.ref).optional(),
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

/**
 * Un objeto del inventario (spec «bases de datos» §4.1). Estricto. `ref` es obligatorio: sin él, repetir
 * la tanda duplicaría el objeto. `cuerpo` es texto: nunca instrucciones ni HTML.
 */
export const objectSchema = z.strictObject({
  ref: z.string().trim().min(1).max(IMPORT_LIMITS.ref),
  nombre: z.string().trim().min(1).max(IMPORT_LIMITS.objectName),
  // Lo que no trae no se toca: un objeto nuevo parte de 1, sin tipos y sin equipar (lo decide la base)
  cantidad: z.number().int().min(0).max(IMPORT_LIMITS.objectQuantity).optional(),
  tipos: z
    .array(z.string().trim().min(1).max(IMPORT_LIMITS.objectOption))
    .max(IMPORT_LIMITS.objectTypes)
    .optional(),
  rareza: z.string().trim().min(1).max(IMPORT_LIMITS.objectOption).nullable().optional(),
  equipado: z.boolean().optional(),
  usos: z.number().int().min(0).max(IMPORT_LIMITS.objectQuantity).nullable().optional(),
  efectos: z.string().max(IMPORT_LIMITS.objectEffects).optional(),
  espacio: z
    .string()
    .regex(/^[a-z0-9_]{1,40}$/)
    .nullable()
    .optional(),
  costo_espacio: z.number().int().min(1).max(IMPORT_LIMITS.objectSlotCost).optional(),
  cuerpo: z.string().max(IMPORT_LIMITS.objectBody).optional(),
  // Los `ref` de la sección `habilidades` (PR 5)
  habilidades: z.array(z.string().trim().min(1).max(IMPORT_LIMITS.ref)).max(50).optional(),
});
export type ImportObject = z.infer<typeof objectSchema>;
