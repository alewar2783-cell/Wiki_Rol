"use server";

import { generateKeyBetween } from "fractional-indexing";
import { refresh, revalidatePath } from "next/cache";
import { z } from "zod";
import { es } from "@/i18n/es";
import type { Json } from "@/lib/database.types";
import { getPageBlocks } from "@/server/queries/blocks";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

// Fichas de partida (F5.5). El GM crea la ficha de cada personaje en su partida; el jugador la
// USA (vida, contadores, casillas). Quién puede qué lo decide la base de datos
// (create_participation_sheet, use_sheet_block); aquí solo se preparan los datos.

export type SheetOutcome = { ok: true } | { ok: false; error: string };

const failure = (error: string): SheetOutcome => ({ ok: false, error });

const changeSchema = z.union([
  z.object({ value: z.number().finite() }),
  z.object({ index: z.number().int().min(0).max(100), on: z.boolean() }),
]);

const changeInput = z.object({
  worldSlug: z.string().min(1).max(100),
  blockId: z.uuid(),
  change: changeSchema,
});

/** Cambia un valor de la ficha (contador, barra o casilla de estado). */
export async function changeSheetValue(raw: z.input<typeof changeInput>): Promise<SheetOutcome> {
  const parsed = changeInput.safeParse(raw);
  if (!parsed.success) return failure(es.playerSheets.errors.invalid);
  const world = await getWorldContext(parsed.data.worldSlug);
  if (!world) return failure(es.playerSheets.errors.notYours);
  // "Ver como…" es para mirar
  if (await getViewAs(world)) return failure(es.dice.errors.viewAs);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("use_sheet_block", {
    p_block_id: parsed.data.blockId,
    p_change: parsed.data.change as unknown as Json,
  });
  if (error) {
    return failure(
      error.code === "42501" ? es.playerSheets.errors.notYours : es.playerSheets.errors.invalid,
    );
  }
  // Las fórmulas que dependen de ese valor se vuelven a calcular en el servidor
  refresh();
  return { ok: true };
}

const createInput = z.object({
  worldSlug: z.string().min(1).max(100),
  participationId: z.uuid(),
  /** "blank", "template:<id>" o "copy:<participación>". */
  source: z.string().max(100),
});

/** El GM crea la ficha de partida de un personaje (HIER-05). */
export async function createSheet(raw: z.input<typeof createInput>): Promise<SheetOutcome> {
  const parsed = createInput.safeParse(raw);
  if (!parsed.success) return failure(es.playerSheets.errors.generic);
  const { worldSlug, participationId, source } = parsed.data;
  const world = await getWorldContext(worldSlug);
  if (!world || world.myRole !== "gm") return failure(es.playerSheets.errors.onlyGm);
  const [kind, id] = source.split(":");
  const sourceId = id && z.uuid().safeParse(id).success ? id : null;
  if (kind !== "blank" && !sourceId) return failure(es.playerSheets.errors.generic);

  // Dónde caen en el árbol: la carpeta de fichas al final del árbol (si hay que crearla) y la
  // ficha al final de la carpeta
  const supabase = await createSupabaseServerClient();
  const { data: participation } = await supabase
    .from("participations")
    .select("playthroughs(sheets_folder_id)")
    .eq("id", participationId)
    .maybeSingle();
  const folderId = participation?.playthroughs?.sheets_folder_id ?? null;
  const lastIn = async (parentId: string | null) => {
    let query = supabase
      .from("pages")
      .select("position")
      .eq("world_id", world.id)
      .order("position", { ascending: false })
      .limit(1);
    query = parentId ? query.eq("parent_id", parentId) : query.is("parent_id", null);
    const { data } = await query;
    return generateKeyBetween(data?.[0]?.position ?? null, null);
  };
  const [folderPosition, pagePosition] = await Promise.all([
    lastIn(null),
    folderId ? lastIn(folderId) : Promise.resolve("a0"),
  ]);

  const { error } = await supabase.rpc("create_participation_sheet", {
    p_participation_id: participationId,
    ...(kind === "template" && sourceId ? { p_template_id: sourceId } : {}),
    ...(kind === "copy" && sourceId ? { p_copy_from: sourceId } : {}),
    p_folder_position: folderPosition,
    p_page_position: pagePosition,
  });
  if (error) {
    if (error.message === "sheet_exists") return failure(es.playerSheets.errors.exists);
    return failure(
      error.code === "42501" ? es.playerSheets.errors.onlyGm : es.playerSheets.errors.generic,
    );
  }
  revalidatePath(`/w/${worldSlug}`, "layout");
  return { ok: true };
}

/** Los valores de los bloques de ficha de una página, para ponerlos al día en el editor del GM. */
export async function fetchSheetValues(
  pageId: string,
): Promise<{ id: string; content: Record<string, unknown> }[]> {
  if (!z.uuid().safeParse(pageId).success) return [];
  const blocks = await getPageBlocks(pageId);
  const sheet = new Set(["counter", "progress", "status_list"]);
  const found: { id: string; content: Record<string, unknown> }[] = [];
  const walk = (list: typeof blocks) =>
    list.forEach((block) => {
      if (sheet.has(block.type)) found.push({ id: block.id, content: block.content });
      walk(block.children);
    });
  walk(blocks);
  return found;
}
