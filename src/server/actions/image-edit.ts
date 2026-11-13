"use server";

import { refresh, revalidatePath } from "next/cache";
import { z } from "zod";
import { es } from "@/i18n/es";
import type { Json } from "@/lib/database.types";
import { MAX_EDIT_SIDE, parseDoc } from "@/lib/image-edit/schema";
import type { EditTarget } from "@/lib/image-edit/targets";
import { getImageUrls } from "@/server/queries/assets";
import { getEditedSources } from "@/server/queries/edited-assets";
import { readTargetPointer } from "@/server/queries/image-edit-target";
import { createSupabaseServerClient } from "@/server/supabase";

// F9a: aplicar una edición de imagen (el archivo nuevo ya está subido) y volver a la original.
// Todo es del GM: cada acción lo comprueba antes de tocar nada, y la base lo vuelve a vigilar
// (RLS, permisos por columna, disparadores). Las escrituras piden `.select(...)`: un UPDATE que RLS
// deja en 0 filas no devuelve error, así que 0 filas cuenta como fallo.

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;
type Result = { ok: true } | { ok: false; error: string };

const errors = es.imageEditor.errors;
const failure = (error: string): Result => ({ ok: false, error });

/** Traduce el error de la base. */
function fail(code: string | undefined, message?: string): Result {
  if (code === "42501") return failure(errors.notAllowed);
  if (code === "P0002" || code === "23503") return failure(errors.notFound);
  if (code === "23514") {
    return failure(message?.includes("no coincide") ? errors.sizeMismatch : errors.invalid);
  }
  return failure(errors.generic);
}

/** Termina bien: refresca y revalida la página del bloque, la lista de mapas y la pantalla de cada mapa. */
function done(): Result {
  refresh();
  revalidatePath("/w/[worldSlug]/p/[pageId]", "page");
  revalidatePath("/w/[worldSlug]/mapas", "page");
  revalidatePath("/w/[worldSlug]/mapas/[mapId]", "page");
  return { ok: true };
}

const id = z.uuid();
const targetSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("bloque"), id, pageId: id }),
  z.object({ kind: z.literal("mapa"), id }),
  z.object({ kind: z.literal("capa"), id }),
]);
const side = z.number().int().min(1).max(MAX_EDIT_SIDE);

const applyInput = z.object({
  worldId: id,
  target: targetSchema,
  currentAssetId: id,
  newAssetId: id,
  sourceAssetId: id,
  width: side,
  height: side,
});

const revertInput = z.object({ worldId: id, target: targetSchema, currentAssetId: id });

/** ¿Quien llama es GM de este mundo? (la base lo vuelve a vigilar con RLS: esto solo evita trabajo inútil). */
async function isGm(supabase: Supabase, worldId: string): Promise<boolean> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return false;
  const { data } = await supabase
    .from("world_members")
    .select("role")
    .eq("world_id", worldId)
    .eq("user_id", user.id)
    .eq("role", "gm")
    .maybeSingle();
  return data?.role === "gm";
}

/** El tamaño de un archivo del mundo que no está en la papelera (`null` si no existe o no se ve). */
async function readAssetSize(
  supabase: Supabase,
  worldId: string,
  assetId: string,
): Promise<{ width: number | null; height: number | null } | null> {
  const { data } = await supabase
    .from("assets")
    .select("id, width, height")
    .eq("id", assetId)
    .eq("world_id", worldId)
    .is("deleted_at", null)
    .maybeSingle();
  return data ? { width: data.width, height: data.height } : null;
}

/**
 * Hace que el destino apunte a `toAssetId`. El UPDATE del mapa y de la capa lleva también el
 * apuntador de partida: si alguien lo cambió entre la lectura y ahora, afecta a 0 filas y falla.
 * Un mapa conserva su `width`/`height` (no se mandan: la imagen nueva mide lo mismo).
 */
async function movePointer(
  supabase: Supabase,
  target: EditTarget,
  from: { assetId: string; blockContent?: Record<string, unknown> },
  toAssetId: string,
): Promise<Result> {
  if (target.kind === "bloque") {
    // La RPC reemplaza `content` entero: se manda el contenido leído con el `asset_id` nuevo (conserva el pie)
    const { error } = await supabase.rpc("apply_block_ops", {
      p_page_id: target.pageId,
      p_ops: [
        { op: "update", id: target.id, content: { ...from.blockContent, asset_id: toAssetId } },
      ] as unknown as Json,
    });
    return error ? fail(error.code, error.message) : { ok: true };
  }
  const result =
    target.kind === "mapa"
      ? await supabase
          .from("maps")
          .update({ base_asset_id: toAssetId })
          .eq("id", target.id)
          .eq("base_asset_id", from.assetId)
          .select("id")
      : await supabase
          .from("map_layers")
          .update({ asset_id: toAssetId })
          .eq("id", target.id)
          .eq("asset_id", from.assetId)
          .select("id");
  if (result.error) return fail(result.error.code, result.error.message);
  // El destino existe (se leyó hace un momento) y quien llama es GM: si no cambió ninguna fila es
  // porque dejó de apuntar a la imagen de partida, es decir, alguien lo cambió mientras tanto.
  if (!result.data || result.data.length === 0) return failure(errors.changed);
  return { ok: true };
}

/**
 * «Aplicar»: registra la edición (la imagen nueva, su original y lo dibujado) y hace que el bloque, el
 * mapa o la capa pasen a usar la imagen nueva. El archivo ya está subido y registrado en `assets`.
 */
export async function applyImageEdit(input: {
  worldId: string;
  target: EditTarget;
  currentAssetId: string;
  newAssetId: string;
  sourceAssetId: string;
  width: number;
  height: number;
  annotations: unknown;
  filters: unknown;
}): Promise<Result> {
  const parsed = applyInput.safeParse(input);
  if (!parsed.success) return failure(errors.invalid);
  const { worldId, target, currentAssetId, newAssetId, sourceAssetId, width, height } = parsed.data;
  const doc = parseDoc(
    { annotations: input.annotations, filters: input.filters },
    { width, height },
  );
  if (!doc.ok) return failure(doc.reason === "too_large" ? errors.docTooLarge : errors.invalid);

  const supabase = await createSupabaseServerClient();
  if (!(await isGm(supabase, worldId))) return failure(errors.notAllowed);

  // El destino debe seguir apuntando a la imagen que se abrió: si no, no se pisa en silencio
  const pointer = await readTargetPointer(supabase, worldId, target);
  if (!pointer) return failure(errors.notFound);
  if (pointer.assetId !== currentAssetId) return failure(errors.changed);
  if (pointer.mapSize && (pointer.mapSize.width !== width || pointer.mapSize.height !== height)) {
    return failure(errors.sizeMismatch);
  }

  // La imagen abierta y la nueva existen, son de este mundo y miden lo que dice la entrada
  const current = await readAssetSize(supabase, worldId, currentAssetId);
  if (!current) return failure(errors.notFound);
  if (current.width !== width || current.height !== height) return failure(errors.sizeMismatch);
  const created = await readAssetSize(supabase, worldId, newAssetId);
  if (!created) return failure(errors.notFound);
  if (created.width !== width || created.height !== height) return failure(errors.sizeMismatch);

  // La original es la raíz: la de la edición previa, o la propia imagen abierta si nunca se editó
  const { data: previous } = await supabase
    .from("image_edits")
    .select("source_asset_id")
    .eq("asset_id", currentAssetId)
    .eq("world_id", worldId)
    .maybeSingle();
  if (sourceAssetId !== (previous?.source_asset_id ?? currentAssetId)) {
    return failure(errors.changed);
  }

  const { error: insertError } = await supabase.from("image_edits").insert({
    asset_id: newAssetId,
    world_id: worldId,
    source_asset_id: sourceAssetId,
    annotations: doc.doc.annotations as unknown as NonNullable<Json>,
    filters: doc.doc.filters as unknown as NonNullable<Json>,
    width,
    height,
  });
  if (insertError) return fail(insertError.code, insertError.message);

  const moved = await movePointer(supabase, target, pointer, newAssetId);
  if (!moved.ok) {
    // Compensación: sin apuntador nuevo, la fila de la edición no debe quedar colgando. Si este borrado
    // también falla se devuelve igualmente el error ORIGINAL: la fila que sobra es inofensiva (solo la lee
    // el GM, nada apunta a ella y el archivo queda sin uso).
    try {
      await supabase.from("image_edits").delete().eq("asset_id", newAssetId).select("asset_id");
    } catch {
      // nada más que hacer
    }
    return moved;
  }
  return done();
}

/**
 * «Volver a la original»: el destino vuelve a apuntar a la original de la edición. No borra filas ni
 * archivos: la edición sigue ahí y se puede volver a abrir.
 */
export async function revertImageEdit(input: {
  worldId: string;
  target: EditTarget;
  currentAssetId: string;
}): Promise<Result> {
  const parsed = revertInput.safeParse(input);
  if (!parsed.success) return failure(errors.invalid);
  const { worldId, target, currentAssetId } = parsed.data;

  const supabase = await createSupabaseServerClient();
  if (!(await isGm(supabase, worldId))) return failure(errors.notAllowed);

  const { data: edit } = await supabase
    .from("image_edits")
    .select("source_asset_id")
    .eq("asset_id", currentAssetId)
    .eq("world_id", worldId)
    .maybeSingle();
  if (!edit) return failure(errors.notFound);

  const pointer = await readTargetPointer(supabase, worldId, target);
  if (!pointer) return failure(errors.notFound);
  if (pointer.assetId !== currentAssetId) return failure(errors.changed);

  // La actual y la original existen en este mundo, no están en la papelera y miden lo mismo
  // (la base de un mapa conserva su tamaño: la original debe medir lo del mapa)
  const current = await readAssetSize(supabase, worldId, currentAssetId);
  const source = await readAssetSize(supabase, worldId, edit.source_asset_id);
  if (!current || !source) return failure(errors.notFound);
  if (source.width !== current.width || source.height !== current.height) {
    return failure(errors.sizeMismatch);
  }
  if (
    pointer.mapSize &&
    (source.width !== pointer.mapSize.width || source.height !== pointer.mapSize.height)
  ) {
    return failure(errors.sizeMismatch);
  }

  const moved = await movePointer(supabase, target, pointer, edit.source_asset_id);
  return moved.ok ? done() : moved;
}

/**
 * URLs firmadas y medidas de una imagen para que la pantalla de la página la muestre sin esperar al servidor
 * (se pide justo después de «Aplicar» o «Volver a la original»). Se pide con la sesión de quien llama: si la base
 * no le deja leer el archivo, no hay URL y la respuesta es `null`.
 */
export async function getEditedImageInfo(assetId: string): Promise<{
  url: string;
  thumbUrl: string;
  width: number;
  height: number;
  sourceAssetId: string | null;
} | null> {
  if (!z.uuid().safeParse(assetId).success) return null;
  const info = (await getImageUrls([assetId]))[assetId];
  if (!info || info.width === null || info.height === null) return null;
  // De qué original sale (si ya es una edición): el bloque lo necesita para ofrecer «Volver a la original»
  const sourceAssetId = (await getEditedSources([assetId]))[assetId] ?? null;
  return {
    url: info.url,
    thumbUrl: info.thumbUrl,
    width: info.width,
    height: info.height,
    sourceAssetId,
  };
}
