"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { es } from "@/i18n/es";
import { createSupabaseServerClient } from "@/server/supabase";
import type { FormState } from "@/server/actions/worlds";

function text(formData: FormData, field: string): string {
  const value = formData.get(field);
  return typeof value === "string" ? value.trim() : "";
}

function settingsError(code: string | undefined): string {
  if (code === "42501") return es.worlds.errors.onlyGm;
  if (code === "23514") return es.worlds.errors.invalidName;
  return es.worlds.errors.generic;
}

/** El GM elige la partida en curso (HIER-09). Vacío = ninguna. */
export async function setCurrentPlaythrough(formData: FormData): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.rpc("set_current_playthrough", {
    p_world_id: text(formData, "worldId"),
    p_playthrough_id: text(formData, "playthroughId") || undefined,
  });
  refresh();
}

/** Nombre y descripción del mundo. */
export async function updateWorld(_previous: FormState, formData: FormData): Promise<FormState> {
  const name = text(formData, "name");
  if (!name) return { error: es.worlds.errors.missingName };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("worlds")
    .update({ name, description: text(formData, "description") || null })
    .eq("id", text(formData, "worldId"));
  if (error) return { error: settingsError(error.code) };
  refresh();
  return { error: null };
}

/** Avisar (o no) a los jugadores cuando el GM les revela algo (F6.6, S-04). */
export async function setNotifyReveals(formData: FormData): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase
    .from("worlds")
    .update({ notify_reveals: formData.get("notifyReveals") === "on" })
    .eq("id", text(formData, "worldId"));
  refresh();
}

const CAMPAIGN_STATUSES = ["planned", "active", "finished"] as const;
const PLAYTHROUGH_STATUSES = ["active", "paused", "finished"] as const;
const CHARACTER_STATUSES = ["active", "retired", "dead"] as const;

function pick<T extends string>(options: readonly T[], value: string, fallback: T): T {
  return (options as readonly string[]).includes(value) ? (value as T) : fallback;
}

/** Estado de una campaña (planeada / en curso / terminada). */
export async function setCampaignStatus(formData: FormData): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase
    .from("campaigns")
    .update({ status: pick(CAMPAIGN_STATUSES, text(formData, "status"), "planned") })
    .eq("id", text(formData, "id"));
  refresh();
}

/** La plantilla con la que nace la ficha de quien se une a una partida de la campaña (FP.4). */
export async function setCampaignSheetTemplate(formData: FormData): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const template = text(formData, "template");
  await supabase
    .from("campaigns")
    .update({ sheet_template_id: z.uuid().safeParse(template).success ? template : null })
    .eq("id", text(formData, "id"));
  refresh();
}

/** Estado de una partida (en curso / en pausa / terminada). */
export async function setPlaythroughStatus(formData: FormData): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase
    .from("playthroughs")
    .update({ status: pick(PLAYTHROUGH_STATUSES, text(formData, "status"), "active") })
    .eq("id", text(formData, "id"));
  refresh();
}

/** El GM corrige el nombre o el estado de un personaje (R-03: el jugador lo crea, el GM lo edita). */
export async function updateCharacter(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const name = text(formData, "name");
  if (!name) return { error: es.worlds.errors.missingName };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("characters")
    .update({ name, status: pick(CHARACTER_STATUSES, text(formData, "status"), "active") })
    .eq("id", text(formData, "characterId"));
  if (error) return { error: settingsError(error.code) };
  refresh();
  return { error: null };
}

/** Quitar a un jugador del mundo. Sus personajes se quedan (el GM puede reasignarlos más adelante). */
export async function removeMember(formData: FormData): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase
    .from("world_members")
    .delete()
    .eq("world_id", text(formData, "worldId"))
    .eq("user_id", text(formData, "userId"))
    .eq("role", "player");
  refresh();
}
