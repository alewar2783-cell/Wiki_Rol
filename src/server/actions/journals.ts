"use server";

import { generateKeyBetween } from "fractional-indexing";
import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { es } from "@/i18n/es";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";
import { pageHref } from "@/lib/page-path";

// El diario de viaje (F6.1, DIA-01, DIA-02). Quién puede qué lo decide la base de datos
// (open_journal, create_journal_entry…): el jugador solo escribe en su propio diario.

export type JournalOutcome = { ok: true } | { ok: false; error: string };

const failure = (error: string): JournalOutcome => ({ ok: false, error });

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

/** Posición para quedar al final de los hermanos (orden por "índice fraccionario"). */
async function endOf(supabase: Supabase, worldId: string, parentId: string | null) {
  let query = supabase
    .from("pages")
    .select("position")
    .eq("world_id", worldId)
    .order("position", { ascending: false })
    .limit(1);
  query = parentId ? query.eq("parent_id", parentId) : query.is("parent_id", null);
  const { data } = await query;
  return generateKeyBetween(data?.[0]?.position ?? null, null);
}

const journalError = (code: string | undefined) =>
  code === "42501" ? es.journals.errors.notYours : es.journals.errors.generic;

const openInput = z.object({ worldSlug: z.string().min(1).max(100), participationId: z.uuid() });

/** Abre el diario de una participación (lo crea la primera vez) y lleva a él. */
export async function openJournal(raw: z.input<typeof openInput>): Promise<JournalOutcome> {
  const parsed = openInput.safeParse(raw);
  if (!parsed.success) return failure(es.journals.errors.generic);
  const { worldSlug, participationId } = parsed.data;
  const world = await getWorldContext(worldSlug);
  if (!world) return failure(es.journals.errors.notYours);

  const supabase = await createSupabaseServerClient();
  const { data: worldRow } = await supabase
    .from("worlds")
    .select("journals_folder_id")
    .eq("id", world.id)
    .maybeSingle();
  const rootId = worldRow?.journals_folder_id ?? null;
  const [rootPosition, folderPosition] = await Promise.all([
    endOf(supabase, world.id, null),
    rootId ? endOf(supabase, world.id, rootId) : Promise.resolve("a0"),
  ]);
  const { data, error } = await supabase.rpc("open_journal", {
    p_participation_id: participationId,
    p_root_position: rootPosition,
    p_folder_position: folderPosition,
  });
  if (error || !data) return failure(journalError(error?.code));
  revalidatePath(`/w/${worldSlug}`, "layout");
  redirect(pageHref(worldSlug, data));
}

const entryInput = z.object({
  worldSlug: z.string().min(1).max(100),
  participationId: z.uuid(),
  folderId: z.uuid(),
  title: z.string().trim().min(1).max(200),
  isPublic: z.boolean(),
});

/** El jugador escribe una entrada nueva en su diario (pública o privada) y va a ella. */
export async function createJournalEntry(raw: z.input<typeof entryInput>): Promise<JournalOutcome> {
  const parsed = entryInput.safeParse(raw);
  if (!parsed.success) return failure(es.journals.errors.title);
  const { worldSlug, participationId, folderId, title, isPublic } = parsed.data;
  const world = await getWorldContext(worldSlug);
  if (!world) return failure(es.journals.errors.notYours);
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("create_journal_entry", {
    p_participation_id: participationId,
    p_title: title,
    p_public: isPublic,
    p_position: await endOf(supabase, world.id, folderId),
  });
  if (error || !data) return failure(journalError(error?.code));
  revalidatePath(`/w/${worldSlug}`, "layout");
  redirect(pageHref(worldSlug, data));
}

const updateInput = z.object({
  worldSlug: z.string().min(1).max(100),
  pageId: z.uuid(),
  title: z.string().trim().min(1).max(200),
  isPublic: z.boolean(),
});

/** El autor cambia el título de su entrada o la hace pública/privada. */
export async function updateJournalEntry(
  raw: z.input<typeof updateInput>,
): Promise<JournalOutcome> {
  const parsed = updateInput.safeParse(raw);
  if (!parsed.success) return failure(es.journals.errors.title);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("update_journal_entry", {
    p_page_id: parsed.data.pageId,
    p_title: parsed.data.title,
    p_public: parsed.data.isPublic,
  });
  if (error) return failure(journalError(error.code));
  revalidatePath(`/w/${parsed.data.worldSlug}`, "layout");
  refresh();
  return { ok: true };
}

const trashInput = z.object({
  worldSlug: z.string().min(1).max(100),
  pageId: z.uuid(),
  folderId: z.uuid(),
});

/** El autor manda su entrada a la papelera (el GM puede recuperarla) y vuelve al diario. */
export async function trashJournalEntry(raw: z.input<typeof trashInput>): Promise<JournalOutcome> {
  const parsed = trashInput.safeParse(raw);
  if (!parsed.success) return failure(es.journals.errors.generic);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("trash_journal_entry", { p_page_id: parsed.data.pageId });
  if (error) return failure(journalError(error.code));
  revalidatePath(`/w/${parsed.data.worldSlug}`, "layout");
  redirect(pageHref(parsed.data.worldSlug, parsed.data.folderId));
}
