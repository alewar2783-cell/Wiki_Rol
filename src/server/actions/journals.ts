"use server";

import { generateKeyBetween, generateNKeysBetween } from "fractional-indexing";
import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { es } from "@/i18n/es";
import { isDayTitle, planMove } from "@/lib/journal-days";
import { getPageBlocks } from "@/server/queries/blocks";
import { getNotebook } from "@/server/queries/journals";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";
import { pageHref } from "@/lib/page-path";

// El diario de viaje (F6.1, DIA-01, DIA-02), un cuaderno continuo y privado desde FP.5. Quién
// puede qué lo decide la base de datos (open_journal, create_journal_entry…): el jugador solo
// escribe en su propio diario y solo comparte con compañeros de su partida.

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

/** Dónde está una sección dentro de su cuaderno (abierta y lista para escribir). */
function sectionHref(worldSlug: string, folderId: string, sectionId: string) {
  return `${pageHref(worldSlug, folderId)}?s=${sectionId}#s-${sectionId}`;
}

const sectionInput = z.object({
  worldSlug: z.string().min(1).max(100),
  participationId: z.uuid(),
  folderId: z.uuid(),
  title: z.string().trim().min(1).max(200),
});

/** El jugador abre una sección nueva al final de su cuaderno (siempre privada) y va a ella. */
export async function createJournalSection(
  raw: z.input<typeof sectionInput>,
): Promise<JournalOutcome> {
  const parsed = sectionInput.safeParse(raw);
  if (!parsed.success) return failure(es.journals.errors.title);
  const { worldSlug, participationId, folderId, title } = parsed.data;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("create_journal_entry", {
    p_participation_id: participationId,
    p_title: title,
  });
  if (error || !data) return failure(journalError(error?.code));
  revalidatePath(`/w/${worldSlug}`, "layout");
  redirect(sectionHref(worldSlug, folderId, data));
}

const noteInput = z.object({
  worldSlug: z.string().min(1).max(100),
  participationId: z.uuid(),
  text: z.string().trim().min(1).max(5000),
  newTitle: z.string().trim().min(1).max(200),
});

export type NoteOutcome = { ok: true; sectionId: string } | { ok: false; error: string };

/**
 * Nota rápida: va al final de la sección de la sesión en curso (o de las últimas horas); si no
 * hay, abre una sección nueva con `newTitle`. Devuelve la sección donde quedó.
 */
export async function addJournalNote(raw: z.input<typeof noteInput>): Promise<NoteOutcome> {
  const parsed = noteInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: es.journals.errors.note };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("add_journal_note", {
    p_participation_id: parsed.data.participationId,
    p_text: parsed.data.text,
    p_new_title: parsed.data.newTitle,
  });
  if (error || !data) return { ok: false, error: journalError(error?.code) };
  revalidatePath(`/w/${parsed.data.worldSlug}`, "layout");
  return { ok: true, sectionId: data };
}

const renameInput = z.object({
  worldSlug: z.string().min(1).max(100),
  pageId: z.uuid(),
  title: z.string().trim().min(1).max(200),
});

/** El autor cambia el título de su sección. */
export async function renameJournalSection(
  raw: z.input<typeof renameInput>,
): Promise<JournalOutcome> {
  const parsed = renameInput.safeParse(raw);
  if (!parsed.success) return failure(es.journals.errors.title);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("rename_journal_entry", {
    p_page_id: parsed.data.pageId,
    p_title: parsed.data.title,
  });
  if (error) return failure(journalError(error.code));
  revalidatePath(`/w/${parsed.data.worldSlug}`, "layout");
  refresh();
  return { ok: true };
}

const shareInput = z.object({
  worldSlug: z.string().min(1).max(100),
  pageId: z.uuid(),
  with: z.array(z.uuid()).max(50),
});

/** El autor comparte su sección con compañeros de su partida (sin nadie: vuelve a ser privada). */
export async function shareJournalSection(
  raw: z.input<typeof shareInput>,
): Promise<JournalOutcome> {
  const parsed = shareInput.safeParse(raw);
  if (!parsed.success) return failure(es.journals.errors.generic);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("share_journal_entry", {
    p_page_id: parsed.data.pageId,
    p_with: parsed.data.with,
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

/** El autor manda su sección a la papelera (el GM puede recuperarla) y vuelve al cuaderno. */
export async function trashJournalEntry(raw: z.input<typeof trashInput>): Promise<JournalOutcome> {
  const parsed = trashInput.safeParse(raw);
  if (!parsed.success) return failure(es.journals.errors.generic);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("trash_journal_entry", { p_page_id: parsed.data.pageId });
  if (error) return failure(journalError(error.code));
  revalidatePath(`/w/${parsed.data.worldSlug}`, "layout");
  redirect(pageHref(parsed.data.worldSlug, parsed.data.folderId));
}

// ---------------------------------------------------------------------------
// Días y capítulos: un capítulo es una sección y un día, un desplegable de primer nivel
// ---------------------------------------------------------------------------

export type DayOutcome =
  { ok: true; sectionId: string; dayKey: string } | { ok: false; error: string };

const lastPosition = (blocks: { position: string }[]) => blocks.at(-1)?.position ?? null;

const createDayInput = z.object({
  worldSlug: z.string().min(1).max(100),
  chapterId: z.uuid(),
  title: z.string().trim().min(1).max(200),
});

/** Un día nuevo al final de un capítulo: un desplegable con un párrafo vacío dentro. */
export async function createJournalDay(raw: z.input<typeof createDayInput>): Promise<DayOutcome> {
  const parsed = createDayInput.safeParse(raw);
  if (!parsed.success || !isDayTitle(parsed.data.title)) {
    return { ok: false, error: es.journals.errors.dayTitle };
  }
  const { worldSlug, chapterId, title } = parsed.data;
  const blocks = await getPageBlocks(chapterId);
  const dayId = crypto.randomUUID();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("apply_block_ops", {
    p_page_id: chapterId,
    p_ops: [
      {
        op: "insert",
        id: dayId,
        type: "toggle",
        content: {
          rich: {
            type: "doc",
            content: [{ type: "paragraph", content: [{ type: "text", text: title }] }],
          },
        },
        position: generateKeyBetween(lastPosition(blocks), null),
      },
      {
        op: "insert",
        id: crypto.randomUUID(),
        parent_id: dayId,
        type: "paragraph",
        content: {},
        position: generateKeyBetween(null, null),
      },
    ],
  });
  // (la base rechaza a quien no es el autor de la sección)
  if (error) return { ok: false, error: journalError(error.code) };
  revalidatePath(`/w/${worldSlug}`, "layout");
  return { ok: true, sectionId: chapterId, dayKey: dayId };
}

const moveDayInput = z.object({
  worldSlug: z.string().min(1).max(100),
  folderId: z.uuid(),
  sourceId: z.uuid(),
  dayKey: z.union([z.literal("section"), z.uuid()]),
  /** null: sacarlo a una sección propia. */
  targetId: z.uuid().nullable(),
});

/**
 * Mueve un día a otro capítulo (o a una sección propia). Qué bloques son el día se calcula aquí,
 * con lo que hay guardado; la base lo mueve todo junto y comprueba que sea del autor.
 */
export async function moveJournalDay(raw: z.input<typeof moveDayInput>): Promise<DayOutcome> {
  const parsed = moveDayInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: es.journals.errors.generic };
  const { worldSlug, folderId, sourceId, dayKey, targetId } = parsed.data;
  const [sections, source, target] = await Promise.all([
    getNotebook(folderId),
    getPageBlocks(sourceId),
    targetId ? getPageBlocks(targetId) : Promise.resolve([]),
  ]);
  const section = sections.find((one) => one.id === sourceId);
  const plan = section && planMove(section.title, source, dayKey);
  if (!plan) return { ok: false, error: es.journals.errors.dayGone };

  const last = lastPosition(target);
  // Con envoltorio, el desplegable va al final del destino y los bloques dentro de él
  const positions = generateNKeysBetween(plan.wrapTitle ? null : last, null, plan.blocks.length);
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("move_journal_day", {
    p_source_page_id: sourceId,
    p_block_ids: plan.blocks.map((block) => block.id),
    p_positions: positions,
    ...(targetId ? { p_target_page_id: targetId } : { p_new_title: plan.title.slice(0, 200) }),
    ...(plan.wrapTitle
      ? { p_wrap_title: plan.wrapTitle, p_wrap_position: generateKeyBetween(last, null) }
      : {}),
    p_trash_source: plan.wholeSection,
  });
  if (error) {
    return {
      ok: false,
      error: error.code === "P0002" ? es.journals.errors.dayGone : journalError(error.code),
    };
  }
  const result = data as { page_id: string; day_block_id: string };
  revalidatePath(`/w/${worldSlug}`, "layout");
  return {
    ok: true,
    sectionId: result.page_id,
    // En una sección nueva, el día es la sección entera
    dayKey: targetId ? result.day_block_id : "section",
  };
}

const chapterInput = sectionInput.omit({ folderId: true });

/** Un capítulo es una sección más; a diferencia de «Nueva sección», se queda donde estaba. */
export async function createJournalChapter(
  raw: z.input<typeof chapterInput>,
): Promise<NoteOutcome> {
  const parsed = chapterInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: es.journals.errors.title };
  const { worldSlug, participationId, title } = parsed.data;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("create_journal_entry", {
    p_participation_id: participationId,
    p_title: title,
  });
  if (error || !data) return { ok: false, error: journalError(error?.code) };
  revalidatePath(`/w/${worldSlug}`, "layout");
  return { ok: true, sectionId: data };
}
