"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { es } from "@/i18n/es";
import type { Json } from "@/lib/database.types";
import { storeWebpImage } from "@/server/upload-image";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

// Traer las páginas de una exportación de Notion (PR 3 de la mudanza). Quién puede y qué entra lo
// decide la base (import_notion_batch, undo_notion_import): acá solo se prepara el pedido.

const texts = es.notionImport.errors;
const failure = (error: string) => ({ ok: false as const, error });

const batchSchema = z.strictObject({
  seq: z.number().int().min(0).max(500),
  title: z.string().max(200).optional(),
  planned: z.array(z.uuid()).max(2000).optional(),
  destino: z.enum(["diario", "personaje"]).optional(),
  pages: z.array(z.record(z.string(), z.unknown())).max(30),
});

export type NotionImportItem = {
  id: string;
  moveId: string;
  title: string;
  seq: number;
  pages: number;
  blocks: number;
  createdAt: string;
  undone: boolean;
};

export type NotionImportOutcome =
  { ok: true; pages: number; blocks: number; repeated: boolean } | { ok: false; error: string };
export type NotionUndoOutcome =
  { ok: true; items: NotionImportItem[] } | { ok: false; error: string };
export type NotionPhotoOutcome = { ok: true; assetId: string } | { ok: false; error: string };

type RpcError = { code?: string; message?: string };
function explain(error: RpcError) {
  if (error.code === "42501") return failure(texts.notYours);
  if (error.message === "notion_import_undo_rejected") return failure(texts.undoRejected);
  if (error.message === "notion_assets_cap") return failure(texts.tooManyPhotos);
  if (error.code === "22023" || error.message === "notion_batch_invalid")
    return failure(texts.invalid);
  return failure(texts.generic);
}

/** La partida de esta ficha, si es de quien llama (y no está en «Ver como…»). */
async function owner(worldSlug: string, sheetId: string) {
  if (
    !z.string().min(1).max(100).safeParse(worldSlug).success ||
    !z.uuid().safeParse(sheetId).success
  )
    return failure(texts.generic);
  const world = await getWorldContext(worldSlug);
  if (!world) return failure(texts.notYours);
  if (await getViewAs(world)) return failure(es.sheetImport.errors.viewAs);
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("character_sheets")
    .select("participation_id")
    .eq("id", sheetId)
    .eq("world_id", world.id)
    .eq("kind", "character")
    .maybeSingle();
  if (!data?.participation_id) return failure(texts.notYours);
  return { ok: true as const, supabase, world, participationId: data.participation_id };
}

const listSchema = z.array(
  z.object({
    id: z.string(),
    mudanza: z.string(),
    titulo: z.string(),
    orden: z.number(),
    paginas: z.number(),
    bloques: z.number(),
    creada: z.string(),
    deshecha: z.boolean(),
  }),
);

async function readList(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  participationId: string,
): Promise<NotionImportItem[]> {
  const { data } = await supabase.rpc("notion_imports_list", {
    p_participation_id: participationId,
  });
  const parsed = listSchema.safeParse(data);
  if (!parsed.success) return [];
  return parsed.data.map((row) => ({
    id: row.id,
    moveId: row.mudanza,
    title: row.titulo,
    seq: row.orden,
    pages: row.paginas,
    blocks: row.bloques,
    createdAt: row.creada,
    undone: row.deshecha,
  }));
}

/** Guarda un pedazo: todo o nada. `importId` lo elige la pantalla: repetirlo no duplica. */
export async function importNotionBatch(input: {
  worldSlug: string;
  sheetId: string;
  moveId: string;
  importId: string;
  batch: unknown;
}): Promise<NotionImportOutcome> {
  const parsed = z
    .object({ moveId: z.uuid(), importId: z.uuid(), batch: batchSchema })
    .safeParse(input);
  if (!parsed.success) return failure(texts.generic);
  const ctx = await owner(input.worldSlug, input.sheetId);
  if (!ctx.ok) return ctx;
  const { seq, ...body } = parsed.data.batch;
  const { data, error } = await ctx.supabase.rpc("import_notion_batch", {
    p_participation_id: ctx.participationId,
    p_move_id: parsed.data.moveId,
    p_import_id: parsed.data.importId,
    p_seq: seq,
    p_batch: body as unknown as Json,
  });
  if (error) return explain(error);
  // El diario y el árbol de páginas se ven al instante, sin recargar
  revalidatePath("/w/[worldSlug]", "layout");
  const result = z
    .object({ paginas: z.number(), bloques: z.number(), repetida: z.boolean() })
    .safeParse(data);
  if (!result.success) return failure(texts.generic);
  return {
    ok: true,
    pages: result.data.paginas,
    blocks: result.data.bloques,
    repeated: result.data.repetida,
  };
}

/** Deshace un pedazo (el más nuevo sin deshacer). Si algo cambió después, la base lo rechaza. */
export async function undoNotionImport(input: {
  worldSlug: string;
  sheetId: string;
  importId: string;
}): Promise<NotionUndoOutcome> {
  if (!z.uuid().safeParse(input.importId).success) return failure(texts.generic);
  const ctx = await owner(input.worldSlug, input.sheetId);
  if (!ctx.ok) return ctx;
  const { error } = await ctx.supabase.rpc("undo_notion_import", { p_import_id: input.importId });
  if (error) return explain(error);
  revalidatePath("/w/[worldSlug]", "layout");
  return { ok: true, items: await readList(ctx.supabase, ctx.participationId) };
}

/** Lo traído hasta ahora, para la pantalla recién abierta. */
export async function listNotionImports(input: {
  worldSlug: string;
  sheetId: string;
}): Promise<NotionImportItem[]> {
  const ctx = await owner(input.worldSlug, input.sheetId);
  if (!ctx.ok) return [];
  return readList(ctx.supabase, ctx.participationId);
}

/** Sube una foto de la exportación (ya en WebP, con su miniatura) a la carpeta de mudanza de quien llama. */
export async function uploadNotionPhoto(formData: FormData): Promise<NotionPhotoOutcome> {
  const worldId = formData.get("worldId");
  if (typeof worldId !== "string") return failure(texts.generic);
  const supabase = await createSupabaseServerClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return failure(texts.notYours);
  const result = await storeWebpImage(formData, (id) => `${id}/mudanza/${auth.user.id}`);
  if (result.error !== null) return failure(result.error);
  return { ok: true, assetId: result.image.assetId };
}

export type MovePageForImages = {
  id: string;
  title: string;
  /** Los títulos de lo que tiene arriba, hasta la carpeta de la mudanza (sin incluirla). */
  path: string[];
  /** Cuántas imágenes tiene ya la página. */
  images: number;
  /** La posición del último bloque de arriba (para escribir después). */
  last: string | null;
};

/**
 * Las páginas de una mudanza ya hecha cuyo título está en `titles`, con lo que hace falta para sumarles
 * imágenes después (Obsidian guarda las fotos en otra carpeta). Solo mira lo que cuelga de la carpeta de la mudanza.
 */
export async function findMovePagesForImages(input: {
  worldSlug: string;
  sheetId: string;
  moveId: string;
  titles: string[];
}): Promise<{ ok: true; pages: MovePageForImages[] } | { ok: false; error: string }> {
  const parsed = z
    .object({ moveId: z.uuid(), titles: z.array(z.string().max(200)).max(2000) })
    .safeParse(input);
  if (!parsed.success) return failure(texts.generic);
  const ctx = await owner(input.worldSlug, input.sheetId);
  if (!ctx.ok) return ctx;
  const { supabase, world } = ctx;
  // Lo que cuelga de la carpeta de la mudanza, nivel por nivel
  const wanted = new Set(parsed.data.titles);
  const found: { id: string; title: string; created_at: string }[] = [];
  const all = new Map<string, { title: string; parent: string }>();
  let level = [parsed.data.moveId];
  for (let depth = 0; depth < 12 && level.length > 0; depth++) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 50) {
      const { data } = await supabase
        .from("pages")
        .select("id,title,created_at,parent_id")
        .eq("world_id", world.id)
        .is("deleted_at", null)
        .in("parent_id", level.slice(i, i + 50));
      for (const row of data ?? []) {
        next.push(row.id);
        all.set(row.id, { title: row.title, parent: row.parent_id ?? "" });
        if (wanted.has(row.title)) found.push(row);
      }
    }
    level = next;
  }
  found.sort((a, b) => a.created_at.localeCompare(b.created_at));
  const pages: MovePageForImages[] = [];
  for (const row of found) {
    const { count } = await supabase
      .from("blocks")
      .select("id", { count: "exact", head: true })
      .eq("page_id", row.id)
      .eq("type", "image")
      .is("deleted_at", null);
    const { data: last } = await supabase
      .from("blocks")
      .select("position")
      .eq("page_id", row.id)
      .is("parent_block_id", null)
      .is("deleted_at", null)
      .order("position", { ascending: false })
      .limit(1);
    const path: string[] = [];
    for (let up = all.get(row.id)?.parent; up && up !== parsed.data.moveId;) {
      const node = all.get(up);
      if (!node) break;
      path.unshift(node.title);
      up = node.parent;
    }
    pages.push({
      id: row.id,
      title: row.title,
      path,
      images: count ?? 0,
      last: last?.[0]?.position ?? null,
    });
  }
  return { ok: true, pages };
}
