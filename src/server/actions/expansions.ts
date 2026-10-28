"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { es } from "@/i18n/es";
import { createSupabaseServerClient } from "@/server/supabase";
import type { FormState } from "@/server/actions/worlds";

// Expansiones (EXP-01..08). Solo el GM las gestiona (lo deciden las reglas RLS). Al activar o
// desactivar una en una partida, la base recalcula sola quién ve su contenido.

const id = z.uuid();

function fail(code: string | undefined): FormState {
  if (code === "42501") return { error: es.worlds.errors.onlyGm };
  if (code === "23514") return { error: es.expansions.errors.notEnabled };
  if (code === "22023") return { error: es.expansions.errors.invalid };
  return { error: es.worlds.errors.generic };
}

const done = (): FormState => {
  refresh();
  return { error: null };
};

const expansionInput = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(1000).optional(),
  icon: z.string().trim().max(16).optional(),
});

export async function createExpansion(
  worldId: string,
  input: { name: string; description?: string; icon?: string },
): Promise<FormState> {
  const parsed = expansionInput.safeParse(input);
  if (!parsed.success) return fail("22023");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("expansions").insert({
    world_id: worldId,
    name: parsed.data.name,
    description: parsed.data.description || null,
    icon: parsed.data.icon || null,
  });
  return error ? fail(error.code) : done();
}

export async function updateExpansion(
  expansionId: string,
  input: { name?: string; description?: string; icon?: string },
): Promise<FormState> {
  const parsed = expansionInput.partial().safeParse(input);
  if (!parsed.success) return fail("22023");
  const update: { name?: string; description?: string | null; icon?: string | null } = {};
  if (parsed.data.name !== undefined) update.name = parsed.data.name;
  if (parsed.data.description !== undefined) update.description = parsed.data.description || null;
  if (parsed.data.icon !== undefined) update.icon = parsed.data.icon || null;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("expansions").update(update).eq("id", expansionId);
  return error ? fail(error.code) : done();
}

/** Borrar una expansión: su contenido se queda, pero pasa a ser del juego base. */
export async function deleteExpansion(expansionId: string): Promise<FormState> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("expansions").delete().eq("id", expansionId);
  return error ? fail(error.code) : done();
}

/** Habilitar o deshabilitar en UNA campaña (X-04: nunca en todas a la vez). */
export async function setCampaignExpansion(input: {
  worldId: string;
  campaignId: string;
  expansionId: string;
  enabled: boolean;
}): Promise<FormState> {
  const supabase = await createSupabaseServerClient();
  const { error } = input.enabled
    ? await supabase.from("campaign_expansions").insert({
        world_id: input.worldId,
        campaign_id: input.campaignId,
        expansion_id: input.expansionId,
      })
    : await supabase
        .from("campaign_expansions")
        .delete()
        .eq("campaign_id", input.campaignId)
        .eq("expansion_id", input.expansionId);
  return error ? fail(error.code) : done();
}

/** Activar o desactivar en UNA partida (X-06). Desactivar conserva todo (X-03). */
export async function setPlaythroughExpansion(input: {
  worldId: string;
  playthroughId: string;
  expansionId: string;
  active: boolean;
}): Promise<FormState> {
  const supabase = await createSupabaseServerClient();
  const { data: existing } = await supabase
    .from("playthrough_expansions")
    .select("active")
    .eq("playthrough_id", input.playthroughId)
    .eq("expansion_id", input.expansionId)
    .maybeSingle();
  const { error } = existing
    ? await supabase
        .from("playthrough_expansions")
        .update({ active: input.active })
        .eq("playthrough_id", input.playthroughId)
        .eq("expansion_id", input.expansionId)
    : await supabase.from("playthrough_expansions").insert({
        world_id: input.worldId,
        playthrough_id: input.playthroughId,
        expansion_id: input.expansionId,
        active: input.active,
      });
  return error ? fail(error.code) : done();
}

/** "Revelar las páginas de la expansión" (X-02): las ocultas pasan a "todos" los de sus partidas. */
export async function revealExpansionPages(
  expansionId: string,
): Promise<FormState & { count?: number }> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("reveal_expansion_pages", {
    p_expansion_id: expansionId,
  });
  if (error) return fail(error.code);
  refresh();
  return { error: null, count: data ?? 0 };
}

/** De qué expansión es una página o una columna (null = del juego base). */
export async function setContentExpansion(
  target: "page" | "column",
  targetId: string,
  expansionId: string | null,
): Promise<FormState> {
  if (expansionId !== null && !id.safeParse(expansionId).success) return fail("22023");
  const supabase = await createSupabaseServerClient();
  const { error } =
    target === "page"
      ? await supabase.from("pages").update({ expansion_id: expansionId }).eq("id", targetId)
      : await supabase
          .from("property_definitions")
          .update({ expansion_id: expansionId })
          .eq("id", targetId);
  return error ? fail(error.code) : done();
}
