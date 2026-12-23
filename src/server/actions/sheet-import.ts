"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { esSheetImport } from "@/i18n/sheet-import";
import { sheetPath } from "@/lib/sheet-path";
import type { Json } from "@/lib/database.types";
import { type Plan, planSchema } from "@/lib/sheets/import/plan";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

// Importar lo que devolvió la IA (PR 3 de la ficha con tu IA). Quién puede y qué entra lo decide la
// base (preview_sheet_import, import_sheet y undo_sheet_import): acá solo se prepara el pedido.

const slugSchema = z.string().min(1).max(100);
const keyedObject = z.record(z.string(), z.record(z.string(), z.unknown()));

/** Lo que viaja a la base. El esquema es holgado a propósito: la base valida y manda. */
const payloadSchema = z.strictObject({
  valores: keyedObject.default({}),
  nuevos: z
    .array(
      z.strictObject({
        nombre: z.string().max(200),
        tipo: z.string().max(20),
        valor: z.record(z.string(), z.unknown()),
        ref: z.string().max(200).optional(),
      }),
    )
    .max(300)
    .default([]),
  notas: z
    .array(z.strictObject({ titulo: z.string().max(500), texto: z.string().max(30_000) }))
    .max(200)
    .default([]),
  // Sección opcional: los objetos del inventario (la base valida cada uno)
  objetos: z.array(z.record(z.string(), z.unknown())).max(300).optional(),
  vistos: keyedObject.optional(),
});

export type ImportHistoryItem = {
  id: string;
  createdAt: string;
  undone: boolean;
  undoable: boolean;
  fields: number;
  created: number;
  notes: number;
  objects: number;
};

export type PreviewOutcome =
  { ok: true; plan: Plan; history: ImportHistoryItem[] } | { ok: false; error: string };
export type ImportOutcome =
  | { ok: true; fields: number; created: number; notes: number; objects: number; repeated: boolean }
  | { ok: false; error: string; stale?: boolean };
export type UndoOutcome = { ok: true; history: ImportHistoryItem[] } | { ok: false; error: string };

const failure = (error: string) => ({ ok: false as const, error });
const texts = esSheetImport.errors;

type RpcError = { code?: string; message?: string };
function explain(error: RpcError) {
  if (error.code === "42501") return failure(texts.notYours);
  if (error.message === "sheet_import_changed") return { ...failure(texts.changed), stale: true };
  if (error.message === "sheet_import_invalid") return { ...failure(texts.invalid), stale: true };
  if (error.message === "sheet_import_undo_rejected") return failure(texts.undoRejected);
  if (error.code === "22023") return failure(error.message ?? texts.generic);
  return failure(texts.generic);
}

const historySchema = z.array(
  z.object({
    id: z.string(),
    creada_en: z.string(),
    deshecha: z.boolean(),
    deshacible: z.boolean(),
    campos: z.number(),
    nuevos: z.number(),
    notas: z.number(),
    objetos: z.number().default(0),
  }),
);

async function readHistory(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  sheetId: string,
): Promise<ImportHistoryItem[]> {
  const { data } = await supabase.rpc("list_sheet_imports", { p_sheet_id: sheetId });
  const parsed = historySchema.safeParse(data);
  if (!parsed.success) return [];
  return parsed.data.map((row) => ({
    id: row.id,
    createdAt: row.creada_en,
    undone: row.deshecha,
    undoable: row.deshacible,
    fields: row.campos,
    created: row.nuevos,
    notes: row.notas,
    objects: row.objetos,
  }));
}

/** El contexto común: el mundo existe y no es «Ver como…» (que solo mira). */
async function context(worldSlug: string) {
  const world = await getWorldContext(worldSlug);
  if (!world) return null;
  if (await getViewAs(world)) return "view-as" as const;
  return world;
}

/** Qué cambiaría con esta tanda. No escribe nada. */
export async function previewSheetImport(input: {
  worldSlug: string;
  sheetId: string;
  payload: unknown;
}): Promise<PreviewOutcome> {
  const parsed = z
    .object({ worldSlug: slugSchema, sheetId: z.uuid(), payload: payloadSchema })
    .safeParse(input);
  if (!parsed.success) return failure(texts.generic);
  const world = await context(parsed.data.worldSlug);
  if (!world) return failure(texts.notYours);
  if (world === "view-as") return failure(texts.viewAs);
  const supabase = await createSupabaseServerClient();
  // La vista previa no lleva «vistos»: lo que se ve hoy lo calcula la base
  const { valores, nuevos, notas, objetos } = parsed.data.payload;
  const payload = { valores, nuevos, notas, ...(objetos ? { objetos } : {}) };
  const { data, error } = await supabase.rpc("preview_sheet_import", {
    p_sheet_id: parsed.data.sheetId,
    p_data: payload as unknown as Json,
  });
  if (error) return explain(error);
  const plan = planSchema.safeParse(data);
  if (!plan.success) return failure(texts.generic);
  return { ok: true, plan: plan.data, history: await readHistory(supabase, parsed.data.sheetId) };
}

/** Guarda la tanda: todo o nada. `importId` lo elige la pantalla: un doble toque no duplica. */
export async function importSheet(input: {
  worldSlug: string;
  sheetId: string;
  importId: string;
  payload: unknown;
}): Promise<ImportOutcome> {
  const parsed = z
    .object({
      worldSlug: slugSchema,
      sheetId: z.uuid(),
      importId: z.uuid(),
      payload: payloadSchema,
    })
    .safeParse(input);
  if (!parsed.success) return failure(texts.generic);
  const world = await context(parsed.data.worldSlug);
  if (!world) return failure(texts.notYours);
  if (world === "view-as") return failure(texts.viewAs);
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("import_sheet", {
    p_sheet_id: parsed.data.sheetId,
    p_import_id: parsed.data.importId,
    p_data: parsed.data.payload as unknown as Json,
  });
  if (error) return explain(error);
  const result = z
    .object({
      campos: z.number(),
      nuevos: z.number(),
      notas: z.number(),
      objetos: z.number().default(0),
      repetida: z.boolean().optional(),
    })
    .safeParse(data);
  if (!result.success) return failure(texts.generic);
  revalidatePath(sheetPath(parsed.data.worldSlug, parsed.data.sheetId));
  return {
    ok: true,
    fields: result.data.campos,
    created: result.data.nuevos,
    notes: result.data.notas,
    objects: result.data.objetos,
    repeated: result.data.repetida === true,
  };
}

/** Deshace una tanda (la más nueva sin deshacer). Si algo cambió después, la base la rechaza. */
export async function undoSheetImport(input: {
  worldSlug: string;
  sheetId: string;
  importId: string;
}): Promise<UndoOutcome> {
  const parsed = z
    .object({ worldSlug: slugSchema, sheetId: z.uuid(), importId: z.uuid() })
    .safeParse(input);
  if (!parsed.success) return failure(texts.generic);
  const world = await context(parsed.data.worldSlug);
  if (!world) return failure(texts.notYours);
  if (world === "view-as") return failure(texts.viewAs);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("undo_sheet_import", {
    p_sheet_id: parsed.data.sheetId,
    p_import_id: parsed.data.importId,
  });
  if (error) return explain(error);
  revalidatePath(sheetPath(parsed.data.worldSlug, parsed.data.sheetId));
  return { ok: true, history: await readHistory(supabase, parsed.data.sheetId) };
}

/** Las últimas tandas, para la pantalla recién abierta. */
export async function listSheetImports(input: {
  worldSlug: string;
  sheetId: string;
}): Promise<ImportHistoryItem[]> {
  const parsed = z.object({ worldSlug: slugSchema, sheetId: z.uuid() }).safeParse(input);
  if (!parsed.success) return [];
  const world = await context(parsed.data.worldSlug);
  if (!world || world === "view-as") return [];
  return readHistory(await createSupabaseServerClient(), parsed.data.sheetId);
}
