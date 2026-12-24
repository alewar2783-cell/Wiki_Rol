"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { esUsage } from "@/i18n/usage";
import type { FormState } from "@/server/actions/worlds";
import { removeLeftovers } from "@/server/storage/leftovers";
import { createSupabaseServerClient } from "@/server/supabase";

// Mundos, campañas y partidas a la papelera (FP.3). Las funciones de la base de datos
// comprueban quién puede (el dueño del mundo, o su GM): aquí solo se llaman.

function text(formData: FormData, field: string): string {
  const value = formData.get(field);
  return typeof value === "string" ? value.trim() : "";
}

async function onCampaign(
  rpc: "trash_campaign" | "restore_campaign" | "purge_campaign",
  formData: FormData,
) {
  const supabase = await createSupabaseServerClient();
  await supabase.rpc(rpc, { p_campaign_id: text(formData, "id") });
  // El árbol, los selectores de partida y la papelera cambian a la vez
  revalidatePath("/", "layout");
}

async function onPlaythrough(
  rpc: "trash_playthrough" | "restore_playthrough" | "purge_playthrough",
  formData: FormData,
) {
  const supabase = await createSupabaseServerClient();
  await supabase.rpc(rpc, { p_playthrough_id: text(formData, "id") });
  revalidatePath("/", "layout");
}

export async function trashCampaign(formData: FormData) {
  await onCampaign("trash_campaign", formData);
}
export async function restoreCampaign(formData: FormData) {
  await onCampaign("restore_campaign", formData);
}
export async function purgeCampaign(formData: FormData) {
  await onCampaign("purge_campaign", formData);
}
export async function trashPlaythrough(formData: FormData) {
  await onPlaythrough("trash_playthrough", formData);
}
export async function restorePlaythrough(formData: FormData) {
  await onPlaythrough("restore_playthrough", formData);
}
export async function purgePlaythrough(formData: FormData) {
  await onPlaythrough("purge_playthrough", formData);
}

/** El mundo entero a la papelera: desaparece para todos y se vuelve al panel. */
export async function trashWorld(formData: FormData) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("trash_world", { p_world_id: text(formData, "id") });
  if (error) return;
  revalidatePath("/", "layout");
  redirect("/panel");
}

export async function restoreWorld(formData: FormData) {
  const supabase = await createSupabaseServerClient();
  await supabase.rpc("restore_world", { p_world_id: text(formData, "id") });
  revalidatePath("/", "layout");
}

/** Lo recupera para bajar su ZIP: uno en la papelera no lo puede leer nadie, tampoco su dueño. */
export async function recoverWorldToExport(formData: FormData) {
  const supabase = await createSupabaseServerClient();
  const id = text(formData, "id");
  const { error } = await supabase.rpc("restore_world", { p_world_id: id });
  const { data: world } = await supabase.from("worlds").select("slug").eq("id", id).maybeSingle();
  revalidatePath("/", "layout");
  if (error || !world) return;
  redirect(`/w/${world.slug}/ajustes?s=datos`);
}

/** Borra el mundo del todo y después sus archivos (A8b). Si alguno no se pudo borrar, el panel lo ofrece de nuevo. */
export async function purgeWorld(_prev: FormState, formData: FormData): Promise<FormState> {
  const supabase = await createSupabaseServerClient();
  const id = text(formData, "id");
  const { error } = await supabase.rpc("purge_world", { p_world_id: id });
  if (error) return { error: esUsage.purge.failed };
  await removeLeftovers(supabase, id);
  refresh();
  return { error: null };
}

/** Borra los archivos que quedaron de mundos borrados: los de quien lo pide o, si es el administrador, todos. */
export async function cleanLeftovers(): Promise<FormState> {
  const clean = await removeLeftovers(await createSupabaseServerClient());
  refresh();
  return { error: clean ? null : esUsage.leftovers.failed };
}
