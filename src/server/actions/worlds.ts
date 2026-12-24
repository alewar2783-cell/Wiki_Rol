"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { es } from "@/i18n/es";
import { esUsage } from "@/i18n/usage";
import { slugify } from "@/lib/slug";
import { createSupabaseServerClient } from "@/server/supabase";

/** Resultado que muestran los formularios de mundos, campañas y partidas. */
export type FormState = { error: string | null; done?: string };

function text(formData: FormData, field: string): string {
  const value = formData.get(field);
  return typeof value === "string" ? value.trim() : "";
}

/** Traduce los errores de la base de datos más habituales a mensajes claros. */
function dbErrorMessage(code: string | undefined): string {
  switch (code) {
    case "42501": // RLS: no tiene permiso
      return es.worlds.errors.onlyGm;
    case "23514": // check: nombre vacío o demasiado largo
      return es.worlds.errors.invalidName;
    default:
      return es.worlds.errors.generic;
  }
}

/** Crea un mundo. Quien lo crea queda como su único GM (trigger handle_new_world). */
export async function createWorld(_previous: FormState, formData: FormData): Promise<FormState> {
  const name = text(formData, "name");
  const slug = slugify(text(formData, "slug") || name);
  const description = text(formData, "description") || null;
  if (!name) return { error: es.worlds.errors.missingName };
  if (!slug) return { error: es.worlds.errors.invalidSlug };

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: es.profile.errors.notSignedIn };

  const { error } = await supabase
    .from("worlds")
    .insert({ name, slug, description, owner_id: user.id });
  if (error) {
    // La única regla para crear es estar habilitado (can_create_worlds)
    if (error.code === "42501") return { error: es.worlds.errors.notAllowed };
    // Ya tiene todos sus mundos (check_world_cap)
    if (error.code === "WC001") return { error: esUsage.worldCapShort };
    return {
      error: error.code === "23505" ? es.worlds.errors.slugTaken : dbErrorMessage(error.code),
    };
  }
  redirect(`/w/${slug}`);
}

/** Crea una campaña dentro de un mundo (solo el GM: lo garantiza RLS). */
export async function createCampaign(_previous: FormState, formData: FormData): Promise<FormState> {
  const worldId = text(formData, "worldId");
  const name = text(formData, "name");
  const description = text(formData, "description") || null;
  if (!name) return { error: es.worlds.errors.missingName };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("campaigns")
    .insert({ world_id: worldId, name, description });
  if (error) return { error: dbErrorMessage(error.code) };

  refresh();
  return { error: null, done: name };
}

/** Crea una partida dentro de una campaña (solo el GM). */
export async function createPlaythrough(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const worldId = text(formData, "worldId");
  const campaignId = text(formData, "campaignId");
  const name = text(formData, "name");
  if (!name) return { error: es.worlds.errors.missingName };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("playthroughs")
    .insert({ world_id: worldId, campaign_id: campaignId, name })
    .select("id")
    .single();
  if (error) return { error: dbErrorMessage(error.code) };

  // Queda elegida: con el filtro por partida, una partida que no es la elegida no se vería en el inicio.
  // Si esto falla, la partida ya existe; solo no queda elegida.
  await supabase.rpc("set_current_playthrough", { p_world_id: worldId, p_playthrough_id: data.id });

  refresh();
  return { error: null, done: name };
}
