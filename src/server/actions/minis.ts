"use server";

import { z } from "zod";
import { es } from "@/i18n/es";
import type { Json } from "@/lib/database.types";
import { MINI_NAME_MAX } from "@/lib/sheets/minis";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";
import { storeWebpImage, type UploadImageResult } from "@/server/upload-image";

// Mini-fichas: crear, asignar, soltar, despedir, traer de vuelta, borrar y editar. Quién puede qué lo decide la base de
// datos; aquí solo se preparan los datos. La pantalla se refresca sola, con el aviso de la ficha.

export type MiniOutcome = { ok: true; id?: string } | { ok: false; error: string };

type RpcError = { code?: string; message?: string; hint?: string | null };
type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;
type RpcResult = { data?: unknown; error: RpcError | null };

const failure = (error: string) => ({ ok: false as const, error });
const invalid = () => failure(es.sheets.errors.invalid);

/** Los errores con un mensaje para mostrar traen su texto en el hint: «La partida ya tiene 40 mini-fichas.» */
function miniFailure(error: RpcError) {
  if (error.code === "P0001") {
    if (error.hint) return failure(error.hint);
    if (error.message === "mini_limit") return failure(es.minis.errors.limit);
  }
  if (error.code === "42501") return failure(es.sheets.errors.notYours);
  if (error.code === "22023" || error.code === "23514") return invalid();
  return failure(es.sheets.errors.generic);
}

/** Ejecuta una escritura, salvo en «Ver como…», que es para mirar. */
async function run(
  worldSlug: string,
  rpc: (supabase: Supabase) => PromiseLike<RpcResult>,
  withId = false,
): Promise<MiniOutcome> {
  const world = await getWorldContext(worldSlug);
  if (!world) return failure(es.sheets.errors.notYours);
  if (await getViewAs(world)) return failure(es.dice.errors.viewAs);
  const result = await rpc(await createSupabaseServerClient());
  if (result.error) return miniFailure(result.error);
  if (!withId) return { ok: true };
  return typeof result.data === "string"
    ? { ok: true, id: result.data }
    : failure(es.sheets.errors.generic);
}

const worldSlugSchema = z.string().min(1).max(100);
const nameSchema = z.string().trim().min(1).max(MINI_NAME_MAX);

/** Lo que se puede cambiar de una mini-ficha. */
const miniPatch = z.strictObject({
  name: nameSchema.optional(),
  starred: z.boolean().optional(),
  durationKind: z.enum(["rounds", "rest"]).nullable().optional(),
  roundsLeft: z.number().int().min(0).max(9999).nullable().optional(),
});
export type MiniPatch = z.input<typeof miniPatch>;

const miniInput = z.object({ worldSlug: worldSlugSchema, id: z.uuid() });
const createInput = z.object({
  worldSlug: worldSlugSchema,
  playthroughId: z.uuid(),
  name: nameSchema,
  templateId: z.uuid().optional(),
  ownerParticipationId: z.uuid().optional(),
});
const assignInput = miniInput.extend({ ownerParticipationId: z.uuid() });
const updateInput = miniInput.extend({ patch: miniPatch });

export async function createMini(raw: z.input<typeof createInput>): Promise<MiniOutcome> {
  const parsed = createInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug, playthroughId, name, templateId, ownerParticipationId } = parsed.data;
  return run(
    worldSlug,
    (supabase) =>
      supabase.rpc("create_mini_sheet", {
        p_playthrough_id: playthroughId,
        p_name: name,
        ...(templateId ? { p_template_id: templateId } : {}),
        ...(ownerParticipationId ? { p_owner_participation_id: ownerParticipationId } : {}),
      }),
    true,
  );
}

export async function assignMini(raw: z.input<typeof assignInput>): Promise<MiniOutcome> {
  const parsed = assignInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug, id, ownerParticipationId } = parsed.data;
  return run(worldSlug, (supabase) =>
    supabase.rpc("assign_mini_sheet", {
      p_sheet_id: id,
      p_owner_participation_id: ownerParticipationId,
    }),
  );
}

export async function releaseMini(raw: z.input<typeof miniInput>): Promise<MiniOutcome> {
  const parsed = miniInput.safeParse(raw);
  if (!parsed.success) return invalid();
  return run(parsed.data.worldSlug, (supabase) =>
    supabase.rpc("release_mini_sheet", { p_sheet_id: parsed.data.id }),
  );
}

export async function dismissMini(raw: z.input<typeof miniInput>): Promise<MiniOutcome> {
  const parsed = miniInput.safeParse(raw);
  if (!parsed.success) return invalid();
  return run(parsed.data.worldSlug, (supabase) =>
    supabase.rpc("dismiss_mini_sheet", { p_sheet_id: parsed.data.id }),
  );
}

export async function restoreMini(raw: z.input<typeof miniInput>): Promise<MiniOutcome> {
  const parsed = miniInput.safeParse(raw);
  if (!parsed.success) return invalid();
  return run(parsed.data.worldSlug, (supabase) =>
    supabase.rpc("restore_mini_sheet", { p_sheet_id: parsed.data.id }),
  );
}

export async function deleteMini(raw: z.input<typeof miniInput>): Promise<MiniOutcome> {
  const parsed = miniInput.safeParse(raw);
  if (!parsed.success) return invalid();
  return run(parsed.data.worldSlug, (supabase) =>
    supabase.rpc("delete_mini_sheet", { p_sheet_id: parsed.data.id }),
  );
}

export async function updateMini(raw: z.input<typeof updateInput>): Promise<MiniOutcome> {
  const parsed = updateInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug, id, patch } = parsed.data;
  return run(worldSlug, (supabase) =>
    supabase.rpc("update_mini_sheet", { p_sheet_id: id, p_patch: patch as unknown as Json }),
  );
}

/**
 * Sube el retrato de una mini-ficha (o de un modelo) y lo guarda. Solo su dueño o el GM; antes de guardar nada mira
 * que pueda: un archivo rechazado después quedaría huérfano.
 */
export async function uploadMiniPortrait(formData: FormData): Promise<UploadImageResult> {
  const input = z
    .object({ worldSlug: worldSlugSchema, sheetId: z.uuid() })
    .safeParse({ worldSlug: formData.get("worldSlug"), sheetId: formData.get("sheetId") });
  if (!input.success) return { error: es.sheets.errors.invalid };
  const world = await getWorldContext(input.data.worldSlug);
  if (!world) return { error: es.sheets.errors.notYours };
  if (await getViewAs(world)) return { error: es.dice.errors.viewAs };

  const supabase = await createSupabaseServerClient();
  const [
    {
      data: { user },
    },
    { data: viewer },
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase.rpc("sheet_viewer", { p_sheet_id: input.data.sheetId }),
  ]);
  if (!user || (viewer !== "gm" && viewer !== "owner")) {
    return { error: es.sheets.errors.notYours };
  }

  formData.set("worldId", world.id);
  const stored = await storeWebpImage(formData, (worldId) => `${worldId}/portraits/${user.id}`);
  if (!stored.image) return stored;
  const { error } = await supabase.rpc("set_mini_portrait", {
    p_sheet_id: input.data.sheetId,
    p_asset_id: stored.image.assetId,
  });
  return error ? { error: es.sheets.errors.generic } : stored;
}
