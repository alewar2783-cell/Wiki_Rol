import { z } from "zod";
import { IMPORT_LIMITS, type ImportKind } from "./format";
import type { Note } from "./split-notes";
import type { ImportObject } from "./format";
import type { NewLine, ObjectLine, ParsedImport, ValueLine } from "./validate";

// La vista previa de la base (`preview_sheet_import`) y lo que la pantalla le manda de vuelta.
// Lógica pura: la prueban Vitest y la usa la pantalla.

const state = z.enum(["igual", "entra", "pisa", "revisar", "no_reconocido"]);
const jsonObject = z.record(z.string(), z.unknown());

/** Por qué la base dejó una línea aparte (cada motivo tiene su explicación en es.ts). */
export const reviewReasons = [
  "valor_invalido",
  "formato",
  "ref_repetido",
  "tipo_distinto",
  "calculado",
  "repetido",
  "modulo",
  "tope_importacion",
  "tope_ficha",
  "sin_permiso",
] as const;
export type ReviewReason = (typeof reviewReasons)[number];

const valueLine = z.object({
  clave: z.string(),
  estado: state,
  campo_id: z.string().optional(),
  nombre: z.string().optional(),
  tipo: z.string().optional(),
  actual: jsonObject.optional(),
  nuevo: jsonObject.optional(),
  motivo: z.string().optional(),
});
const newLine = z.object({
  indice: z.number(),
  estado: state,
  motivo: z.string().optional(),
  nombre: z.string().optional(),
  tipo: z.string().optional(),
  ref: z.string().nullish(),
  clave: z.string().optional(),
  campo_id: z.string().optional(),
  actual: jsonObject.optional(),
  nuevo: jsonObject.optional(),
  modulo: z.string().optional(),
  nombre_repetido: z.boolean().optional(),
});
const noteLine = z.object({
  indice: z.number(),
  estado: state,
  motivo: z.string().optional(),
  titulo: z.string().optional(),
});

const objectLine = z.object({
  indice: z.number(),
  estado: state,
  motivo: z.string().optional(),
  nombre: z.string().optional(),
  ref: z.string().nullish(),
  item_id: z.string().optional(),
  actual: jsonObject.optional(),
  nuevo: jsonObject.optional(),
  /** Avisos que no frenan nada: «no cabe», «tipo fuera de la lista»… */
  avisos: z.array(z.string()).optional(),
  /** Con página de texto que se escribe. */
  cuerpo: z.boolean().optional(),
});

export const planSchema = z.object({
  valores: z.array(valueLine),
  nuevos: z.array(newLine),
  notas: z.array(noteLine),
  // Sección opcional: una base sin objetos no la manda
  objetos: z.array(objectLine).default([]),
});
export type Plan = z.infer<typeof planSchema>;
export type PlanValueLine = z.infer<typeof valueLine>;
export type PlanNewLine = z.infer<typeof newLine>;
export type PlanObjectLine = z.infer<typeof objectLine>;

/** Una tanda: un pedazo de la respuesta que se previsualiza e importa por separado. */
export type Batch = {
  values: ValueLine[];
  newFields: NewLine[];
  notes: Note[];
  objects: ObjectLine[];
};

/**
 * Parte lo que devolvió la IA en tandas que la base acepta (hasta 50 campos nuevos y 40 notas cada una;
 * los valores van todos en la primera). Cada tanda se previsualiza, se importa y se deshace sola: así
 * una ficha enorme no se cuelga en el celular ni pasa los topes. Las líneas inválidas no viajan.
 */
export function splitIntoBatches(parsed: ParsedImport): Batch[] {
  const newFields = parsed.newFields.filter((line) => !line.invalid);
  const objects = parsed.objects.filter((line) => !line.invalid);
  const batches: Batch[] = [];
  const count = Math.max(
    1,
    Math.ceil(newFields.length / IMPORT_LIMITS.batchNewFields),
    Math.ceil(parsed.notes.length / IMPORT_LIMITS.batchNotes),
    Math.ceil(objects.length / IMPORT_LIMITS.batchObjects),
  );
  for (let at = 0; at < count; at++) {
    batches.push({
      values: at === 0 ? parsed.values.filter((line) => !line.invalid) : [],
      newFields: newFields.slice(
        at * IMPORT_LIMITS.batchNewFields,
        (at + 1) * IMPORT_LIMITS.batchNewFields,
      ),
      notes: parsed.notes.slice(at * IMPORT_LIMITS.batchNotes, (at + 1) * IMPORT_LIMITS.batchNotes),
      objects: objects.slice(
        at * IMPORT_LIMITS.batchObjects,
        (at + 1) * IMPORT_LIMITS.batchObjects,
      ),
    });
  }
  return batches;
}

/** Lo que se manda a `preview_sheet_import` e `import_sheet` (sin «vistos»). */
export type Payload = {
  valores: Record<string, Record<string, unknown>>;
  nuevos: { nombre: string; tipo: ImportKind; valor: Record<string, unknown>; ref?: string }[];
  notas: { titulo: string; texto: string }[];
  /** Solo si la tanda trae objetos: una base anterior al PR 4 no conoce la clave. */
  objetos?: ImportObject[];
};

export function batchPayload(batch: Batch): Payload {
  return {
    valores: Object.fromEntries(batch.values.map((line) => [line.key, line.value])),
    nuevos: batch.newFields.flatMap((line) =>
      line.kind && line.value
        ? [
            {
              nombre: line.name,
              tipo: line.kind,
              valor: line.value,
              ...(line.ref ? { ref: line.ref } : {}),
            },
          ]
        : [],
    ),
    notas: batch.notes.map((note) => ({ titulo: note.title, texto: note.text })),
    ...(batch.objects.length > 0
      ? { objetos: batch.objects.flatMap((l) => (l.object ? [l.object] : [])) }
      : {}),
  };
}

/** Qué líneas de la tanda van al guardar: `v:clave`, `n:índice` y `t:índice`. */
export type Picks = ReadonlySet<string>;
export const pickValue = (key: string) => `v:${key}`;
export const pickNew = (index: number) => `n:${index}`;
export const pickNote = (index: number) => `t:${index}`;
export const pickObject = (index: number) => `o:${index}`;

/** Lo que se marca de entrada: lo que entra sí; lo que se pisa, solo si la persona lo tilda. */
export function defaultPicks(plan: Plan): Set<string> {
  const picks = new Set<string>();
  for (const line of plan.valores) if (line.estado === "entra") picks.add(pickValue(line.clave));
  for (const line of plan.nuevos) if (line.estado === "entra") picks.add(pickNew(line.indice));
  for (const line of plan.notas) if (line.estado === "entra") picks.add(pickNote(line.indice));
  for (const line of plan.objetos) if (line.estado === "entra") picks.add(pickObject(line.indice));
  return picks;
}

/**
 * El pedido de guardar: solo las líneas marcadas que la base dio por buenas, con `vistos` = el valor
 * que mostró la vista previa de cada campo que cambia (también los que vienen por `ref`). Si el campo
 * cambió desde entonces, la base lo rechaza y se rehace la vista previa.
 */
export function savePayload(
  payload: Payload,
  plan: Plan,
  picks: Picks,
): Payload & { vistos: Record<string, Record<string, unknown>> } {
  const vistos: Record<string, Record<string, unknown>> = {};
  const usable = (estado: string) => estado === "entra" || estado === "pisa";
  const valores: Payload["valores"] = {};
  for (const line of plan.valores) {
    const value = payload.valores[line.clave];
    if (!usable(line.estado) || !picks.has(pickValue(line.clave)) || !value) continue;
    valores[line.clave] = value;
    if (line.actual) vistos[line.clave] = line.actual;
  }
  const nuevos: Payload["nuevos"] = [];
  for (const line of plan.nuevos) {
    const item = payload.nuevos[line.indice];
    if (!usable(line.estado) || !picks.has(pickNew(line.indice)) || !item) continue;
    nuevos.push(item);
    if (line.clave && line.actual) vistos[line.clave] = line.actual;
  }
  const notas: Payload["notas"] = [];
  for (const line of plan.notas) {
    const note = payload.notas[line.indice];
    if (usable(line.estado) && picks.has(pickNote(line.indice)) && note) notas.push(note);
  }
  const objetos: ImportObject[] = [];
  for (const line of plan.objetos) {
    const item = payload.objetos?.[line.indice];
    if (!usable(line.estado) || !picks.has(pickObject(line.indice)) || !item) continue;
    objetos.push(item);
    // Un objeto que ya existía (mismo `ref`): se guarda lo que la vista previa mostró de él
    if (line.ref && line.actual) vistos[`objeto:${line.ref}`] = line.actual;
  }
  return { valores, nuevos, notas, ...(objetos.length > 0 ? { objetos } : {}), vistos };
}
