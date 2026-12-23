"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { es } from "@/i18n/es";
import { sheetImportPath } from "@/lib/sheet-path";
import { createSupabaseServerClient } from "@/server/supabase";
import type { FormState } from "@/server/actions/worlds";

// El GM prepara personajes que todavía no tienen jugador y se los pasa después. Quién puede hacer qué lo decide
// la base (create_unassigned_character, assign_character_player, create_character_invite): acá solo se arma el pedido.

const texts = es.gmCharacters.errors;

function text(formData: FormData, field: string): string {
  const value = formData.get(field);
  return typeof value === "string" ? value.trim() : "";
}

/** «Nuevo personaje»: sin jugador, con su ficha, y de una vez a la pantalla de importar. */
export async function createUnassignedCharacter(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const worldSlug = text(formData, "worldSlug");
  const playthroughId = text(formData, "playthroughId");
  const name = text(formData, "name");
  if (!name) return { error: texts.missingName };
  if (!z.uuid().safeParse(playthroughId).success || !worldSlug) return { error: texts.generic };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("create_unassigned_character", {
    p_playthrough_id: playthroughId,
    p_name: name,
  });
  if (error) {
    if (error.code === "23514") return { error: texts.badName };
    if (error.code === "42501") return { error: texts.notGm };
    return { error: texts.generic };
  }
  const sheetId = data?.[0]?.sheet_id;
  if (!sheetId) {
    refresh();
    return { error: null };
  }
  redirect(sheetImportPath(worldSlug, sheetId));
}

/** «Invitar jugador»: un enlace para este personaje (el anterior, si había, se anula). */
export async function createCharacterInvite(formData: FormData): Promise<void> {
  const characterId = text(formData, "characterId");
  if (!z.uuid().safeParse(characterId).success) return;
  const supabase = await createSupabaseServerClient();
  await supabase.rpc("create_character_invite", { p_character_id: characterId });
  refresh();
}

/** Asignar o cambiar el jugador de un personaje (vacío = dejarlo sin jugador). */
export async function assignCharacterPlayer(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const characterId = text(formData, "characterId");
  const userId = text(formData, "userId");
  if (!z.uuid().safeParse(characterId).success) return { error: texts.notAssigned };
  if (userId !== "" && !z.uuid().safeParse(userId).success) return { error: texts.notAssigned };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("assign_character_player", {
    p_character_id: characterId,
    // La base acepta null (dejar sin jugador); el tipo generado no lo marca
    p_user_id: (userId === "" ? null : userId) as string,
  });
  if (error) {
    return {
      error: error.code === "23505" ? es.worlds.errors.characterNameTaken : texts.notAssigned,
    };
  }
  refresh();
  return { error: null };
}
