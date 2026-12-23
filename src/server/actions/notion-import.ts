"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { esNotionImport } from "@/i18n/notion-import";
import { esSheetImport } from "@/i18n/sheet-import";
import type { Json } from "@/lib/database.types";
import { storeWebpImage } from "@/server/upload-image";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

// Traer las páginas de una exportación de Notion (PR 3 de la mudanza). Quién puede y qué entra lo
// decide la base (import_notion_batch, undo_notion_import): acá solo se prepara el pedido.

const texts = esNotionImport.errors;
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
  if (await getViewAs(world)) return failure(esSheetImport.errors.viewAs);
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
}): Promise<
  | { ok: true; pages: MovePageForImages[]; notice: { pageId: string; blockId: string } | null }
  | { ok: false; error: string }
> {
  const parsed = z
    .object({ moveId: z.uuid(), titles: z.array(z.string().max(200)).max(2000) })
    .safeParse(input);
  if (!parsed.success) return failure(texts.generic);
  const ctx = await owner(input.worldSlug, input.sheetId);
  if (!ctx.ok) return ctx;
  const { supabase, world } = ctx;
  // El árbol del mundo tal como lo ve quien llama (la tabla de páginas no se lee directo)
  const { data: tree } = await supabase.rpc("get_world_tree", { p_world_id: world.id });
  const byId = new Map((tree ?? []).map((row) => [row.id, row]));
  const wanted = new Set(parsed.data.titles);
  const pages: MovePageForImages[] = [];
  const found = (tree ?? [])
    .filter((row) => wanted.has(row.title))
    .map((row) => {
      // Los títulos de arriba hasta la carpeta de la mudanza; si no pasa por ella, no es de esta mudanza
      const path: string[] = [];
      let inside = false;
      for (let up = row.visible_parent_id; up;) {
        if (up === parsed.data.moveId) {
          inside = true;
          break;
        }
        const node = byId.get(up);
        if (!node) break;
        path.unshift(node.title);
        up = node.visible_parent_id;
      }
      return { row, path, inside };
    })
    .filter((item) => item.inside)
    .sort(
      (a, b) =>
        a.path.join("/").localeCompare(b.path.join("/")) ||
        a.row.page_position.localeCompare(b.row.page_position),
    );
  for (const { row, path } of found) {
    const { data: blocks } = await supabase.rpc("get_page_blocks", { p_page_id: row.id });
    const top = (blocks ?? [])
      .filter((block) => !block.parent_block_id)
      .map((block) => block.block_position)
      .sort();
    pages.push({
      id: row.id,
      title: row.title,
      path,
      images: (blocks ?? []).filter((block) => block.type === "image").length,
      last: top.length > 0 ? top[top.length - 1]! : null,
    });
  }
  // El aviso «Faltan N imágenes · Traerlas» que quedó en la carpeta «Original de Obsidian»
  let notice: { pageId: string; blockId: string } | null = null;
  const original = (tree ?? []).find(
    (row) => row.title === "Original de Obsidian" && row.visible_parent_id === parsed.data.moveId,
  );
  if (original) {
    const { data: blocks } = await supabase.rpc("get_page_blocks", { p_page_id: original.id });
    const block = (blocks ?? []).find(
      (b) => b.type === "paragraph" && JSON.stringify(b.content).includes("Traerlas"),
    );
    if (block) notice = { pageId: original.id, blockId: block.id };
  }
  return { ok: true, pages, notice };
}
