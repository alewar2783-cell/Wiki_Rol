"use server";

import { generateKeyBetween } from "fractional-indexing";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { es } from "@/i18n/es";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

// Sesiones de juego (F5.4, SES-01..03): el GM las inicia y termina, y puede limpiar el registro
// de tiradas (LOG-05). Las reglas (solo el GM, una sesión en curso por partida, el resumen nace
// oculto) las hace cumplir la base de datos; aquí solo se preparan los datos.

export type SessionOutcome = { ok: true } | { ok: false; error: string };

const failure = (error: string): SessionOutcome => ({ ok: false, error });

const sessionInput = z.object({
  worldSlug: z.string().min(1).max(100),
  playthroughId: z.uuid(),
  title: z.string().trim().max(120).optional(),
});

function sessionError(code: string | undefined, message: string | undefined): string {
  if (message === "session_active") return es.sessions.errors.active;
  return code === "42501" ? es.sessions.errors.onlyGm : es.sessions.errors.generic;
}

/** Empieza la sesión siguiente de una partida ("Sesión N") con su página de resumen. */
export async function startSession(raw: z.input<typeof sessionInput>): Promise<SessionOutcome> {
  const parsed = sessionInput.safeParse(raw);
  if (!parsed.success) return failure(es.sessions.errors.generic);
  const { worldSlug, playthroughId, title } = parsed.data;
  const world = await getWorldContext(worldSlug);
  if (!world || world.myRole !== "gm") return failure(es.sessions.errors.onlyGm);

  // Dónde caen en el árbol: la carpeta de sesiones al final del árbol (si hay que crearla) y el
  // resumen al final de la carpeta
  const supabase = await createSupabaseServerClient();
  const { data: playthrough } = await supabase
    .from("playthroughs")
    .select("sessions_folder_id")
    .eq("id", playthroughId)
    .maybeSingle();
  const folderId = playthrough?.sessions_folder_id ?? null;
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

  const { error } = await supabase.rpc("start_game_session", {
    p_world_id: world.id,
    p_playthrough_id: playthroughId,
    ...(title ? { p_title: title } : {}),
    p_folder_position: folderPosition,
    p_page_position: pagePosition,
  });
  if (error) return failure(sessionError(error.code, error.message));
  // La carpeta y el resumen aparecen en el árbol, que vive en el layout del mundo
  revalidatePath(`/w/${worldSlug}`, "layout");
  return { ok: true };
}

/** Termina la sesión en curso de una partida. */
export async function endSession(raw: z.input<typeof sessionInput>): Promise<SessionOutcome> {
  const parsed = sessionInput.safeParse(raw);
  if (!parsed.success) return failure(es.sessions.errors.generic);
  const world = await getWorldContext(parsed.data.worldSlug);
  if (!world || world.myRole !== "gm") return failure(es.sessions.errors.onlyGm);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("end_game_session", {
    p_world_id: world.id,
    p_playthrough_id: parsed.data.playthroughId,
  });
  if (error) return failure(sessionError(error.code, error.message));
  revalidatePath(`/w/${parsed.data.worldSlug}`, "layout");
  return { ok: true };
}

const summaryTemplateInput = z.object({
  worldSlug: z.string().min(1).max(100),
  playthroughId: z.uuid(),
  /** null = sin plantilla: el resumen nace en blanco. */
  templateId: z.uuid().nullable(),
});

/** El GM elige con qué plantilla nace el resumen de las sesiones de una partida. */
export async function setSummaryTemplate(
  raw: z.input<typeof summaryTemplateInput>,
): Promise<SessionOutcome> {
  const parsed = summaryTemplateInput.safeParse(raw);
  if (!parsed.success) return failure(es.sessions.errors.generic);
  const { worldSlug, playthroughId, templateId } = parsed.data;
  const world = await getWorldContext(worldSlug);
  if (!world || world.myRole !== "gm" || (await getViewAs(world))) {
    return failure(es.sessions.errors.onlyGm);
  }
  const supabase = await createSupabaseServerClient();
  const { error } = templateId
    ? await supabase
        .from("playthrough_session_templates")
        .upsert({ world_id: world.id, playthrough_id: playthroughId, template_id: templateId })
    : await supabase
        .from("playthrough_session_templates")
        .delete()
        .eq("world_id", world.id)
        .eq("playthrough_id", playthroughId);
  if (error) return failure(sessionError(error.code, error.message));
  revalidatePath(`/w/${worldSlug}/ajustes`);
  return { ok: true };
}

const clearInput = z.object({
  worldSlug: z.string().min(1).max(100),
  playthroughId: z.uuid(),
  /** "all" = todo el registro; un id = las tiradas de esa sesión; null = las de fuera de sesión. */
  what: z.union([z.literal("all"), z.uuid(), z.null()]),
});

/** El GM borra tiradas del registro de una partida (LOG-05). */
export async function clearRollLog(raw: z.input<typeof clearInput>): Promise<SessionOutcome> {
  const parsed = clearInput.safeParse(raw);
  if (!parsed.success) return failure(es.sessions.errors.generic);
  const { worldSlug, playthroughId, what } = parsed.data;
  const world = await getWorldContext(worldSlug);
  if (!world || world.myRole !== "gm") return failure(es.sessions.errors.onlyGm);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("clear_roll_log", {
    p_world_id: world.id,
    p_playthrough_id: playthroughId,
    ...(what === "all" ? { p_all: true } : what ? { p_session_id: what } : {}),
  });
  if (error) return failure(sessionError(error.code, error.message));
  return { ok: true };
}

const renameInput = z.object({
  worldSlug: z.string().min(1).max(100),
  sessionId: z.uuid(),
  title: z.string().trim().max(120),
});

/** El GM renombra una sesión (y su resumen). Una automática renombrada ya no se cierra sola. */
export async function renameSession(raw: z.input<typeof renameInput>): Promise<SessionOutcome> {
  const parsed = renameInput.safeParse(raw);
  if (!parsed.success) return failure(es.sessions.errors.generic);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("rename_game_session", {
    p_session_id: parsed.data.sessionId,
    p_title: parsed.data.title,
  });
  if (error) return failure(sessionError(error.code, error.message));
  revalidatePath(`/w/${parsed.data.worldSlug}`, "layout");
  return { ok: true };
}

const mergeInput = z.object({
  worldSlug: z.string().min(1).max(100),
  from: z.uuid(),
  into: z.uuid(),
});

/** El GM une una sesión a otra de la misma partida: sus tiradas pasan a la otra (AUDIT-05). */
export async function mergeSession(raw: z.input<typeof mergeInput>): Promise<SessionOutcome> {
  const parsed = mergeInput.safeParse(raw);
  if (!parsed.success) return failure(es.sessions.errors.generic);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("merge_game_session", {
    p_from: parsed.data.from,
    p_into: parsed.data.into,
  });
  if (error) return failure(sessionError(error.code, error.message));
  revalidatePath(`/w/${parsed.data.worldSlug}`, "layout");
  return { ok: true };
}
