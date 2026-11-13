import "server-only";
import { canEdit } from "@/lib/image-edit/export";
import { DEFAULT_FILTERS, type EditorDoc, parseDoc } from "@/lib/image-edit/schema";
import type { EditTarget } from "@/lib/image-edit/targets";
import { getImageUrls } from "@/server/queries/assets";
import { readTargetPointer } from "@/server/queries/image-edit-target";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

// F9a: lo que la pantalla del editor necesita para abrir una imagen. Solo el GM del mundo la recibe;
// para cualquier otro caso (no es GM, el destino no existe o ya apunta a otra imagen, el archivo no se
// puede leer) la respuesta es la misma, `not_found`, para no revelar qué existe.

export type EditorData = {
  worldId: string;
  /** La imagen que hoy usa el destino (la que se reemplazará). */
  currentAssetId: string;
  /** La original sobre la que se aplican las ediciones (la raíz). */
  sourceAssetId: string;
  /** URL firmada de la original. */
  sourceUrl: string;
  width: number;
  height: number;
  doc: EditorDoc;
  /** La imagen actual ya salió de una edición (se puede «volver a la original»). */
  edited: boolean;
  kind: "image" | "map";
};

export type LoadResult =
  { status: "not_found" } | { status: "too_big" } | { status: "ok"; data: EditorData };

const NOT_FOUND = { status: "not_found" } as const;

export async function loadImageEditor(
  worldSlug: string,
  assetId: string,
  target: EditTarget,
): Promise<LoadResult> {
  const world = await getWorldContext(worldSlug);
  if (!world || world.myRole !== "gm") return NOT_FOUND;

  const supabase = await createSupabaseServerClient();
  const pointer = await readTargetPointer(supabase, world.id, target);
  if (!pointer || pointer.assetId !== assetId) return NOT_FOUND;

  const { data: asset } = await supabase
    .from("assets")
    .select("id, kind, width, height")
    .eq("id", assetId)
    .eq("world_id", world.id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!asset) return NOT_FOUND;
  const { width, height } = asset;
  if (width === null || height === null || !canEdit(width, height)) return { status: "too_big" };

  // Si la imagen ya es el resultado de una edición: su original y lo dibujado vienen de la fila
  const { data: edit } = await supabase
    .from("image_edits")
    .select("source_asset_id, annotations, filters")
    .eq("asset_id", assetId)
    .eq("world_id", world.id)
    .maybeSingle();

  const sourceAssetId = edit?.source_asset_id ?? assetId;
  const parsed = edit
    ? parseDoc({ annotations: edit.annotations, filters: edit.filters }, { width, height })
    : null;
  const doc: EditorDoc = parsed?.ok
    ? parsed.doc
    : { annotations: [], filters: { ...DEFAULT_FILTERS } };

  const sourceUrl = (await getImageUrls([sourceAssetId]))[sourceAssetId]?.url;
  if (!sourceUrl) return NOT_FOUND;

  return {
    status: "ok",
    data: {
      worldId: world.id,
      currentAssetId: assetId,
      sourceAssetId,
      sourceUrl,
      width,
      height,
      doc,
      edited: Boolean(edit),
      kind: asset.kind === "map" ? "map" : "image",
    },
  };
}
