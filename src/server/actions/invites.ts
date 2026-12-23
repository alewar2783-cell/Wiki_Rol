"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { es } from "@/i18n/es";
import { createSupabaseServerClient } from "@/server/supabase";
import type { FormState } from "@/server/actions/worlds";

function text(formData: FormData, field: string): string {
  const value = formData.get(field);
  return typeof value === "string" ? value.trim() : "";
}

/** El GM crea un enlace de invitación para una partida (el código lo genera la base de datos). */
export async function createInvite(formData: FormData): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.from("playthrough_invites").insert({
    world_id: text(formData, "worldId"),
    playthrough_id: text(formData, "playthroughId"),
  });
  refresh();
}

/** El GM anula un enlace: deja de servir para unirse (los que ya entraron siguen dentro). */
export async function revokeInvite(formData: FormData): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase
    .from("playthrough_invites")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", text(formData, "inviteId"));
  refresh();
}

/** Unirse a una partida con un código, con un personaje propio existente o uno nuevo. */
export async function joinPlaythrough(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const code = text(formData, "code");
  const characterId = text(formData, "characterId");
  const characterName = text(formData, "characterName");
  const useExisting = characterId !== "" && characterId !== "new";
  // Un enlace de personaje: el personaje ya está elegido, no se pide nombre
  const claim = text(formData, "claim") === "1";
  if (!claim && !useExisting && !characterName) {
    return { error: es.invites.errors.missingCharacterName };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("join_playthrough", {
    p_code: code,
    ...(claim
      ? {}
      : useExisting
        ? { p_character_id: characterId }
        : { p_character_name: characterName }),
  });

  if (error) {
    switch (error.code) {
      case "P0002":
        return { error: es.invites.errors.invalid };
      case "22023":
        return { error: es.invites.errors.youAreGm };
      case "23505":
        return { error: es.invites.errors.nameTaken };
      case "23514":
        return { error: es.invites.errors.badCharacterName };
      default:
        return { error: es.worlds.errors.generic };
    }
  }
  const slug = data?.[0]?.world_slug;
  redirect(slug ? `/w/${slug}` : "/panel");
}

/** Elegir con qué personaje (y en qué partida) estás jugando ahora (R-02). */
export async function setActiveParticipation(formData: FormData): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.rpc("set_active_participation", {
    p_participation_id: text(formData, "participationId"),
  });
  refresh();
}
