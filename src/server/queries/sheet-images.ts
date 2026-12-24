import "server-only";
import type { SubpageImage } from "@/lib/sheets/sheet-images";
import { noteImages } from "@/lib/sheets/note-images";
import { plainText } from "@/lib/sheets/note-abilities";
import { createSupabaseServerClient } from "@/server/supabase";
import { readOrThrow } from "@/server/read";
import { findNode } from "@/lib/panels/menu";
import { getWorldTree, type TreeNode } from "./pages";
import { getPageBlocks } from "./blocks";

// Hasta dónde se baja por el árbol de páginas de una ficha: lo importado queda a pocos niveles
const MAX_DEPTH = 6;
const MAX_PAGES = 400;
const HEADINGS = ["heading_1", "heading_2", "heading_3"];

const byPosition = (a: { position: string }, b: { position: string }) =>
  a.position < b.position ? -1 : a.position > b.position ? 1 : 0;

/**
 * Las imágenes de las páginas que cuelgan de la página de una ficha, en el orden del árbol (lo más
 * cerca de la ficha primero). Las lee quien mira, con sus permisos: lo oculto no llega. Con «Ver
 * como…» cada página con imágenes se vuelve a leer como ese personaje. `strict`: si la base falla, lanza en vez de decir que
 * no hay (la copia sin internet); `tree`: el árbol, si ya se leyó.
 */
export async function getSubpageImages(
  worldId: string,
  rootPageId: string,
  viewAs?: string | null,
  { strict = false, tree }: { strict?: boolean; tree?: TreeNode[] } = {},
): Promise<SubpageImage[]> {
  const supabase = await createSupabaseServerClient();
  // El árbol que ve quien mira (o el personaje de «Ver como…»), sin la papelera: la misma lectura que usan los [[enlaces]]
  const root = findNode(tree ?? (await getWorldTree(worldId, viewAs)), rootPageId);
  const pathOf = new Map<string, string[]>([[rootPageId, []]]);
  const order: string[] = [];
  let level = root ? [root] : [];
  for (let depth = 0; depth < MAX_DEPTH && level.length > 0 && order.length < MAX_PAGES; depth++) {
    const next: typeof level = [];
    for (const parent of level) {
      for (const page of parent.children) {
        pathOf.set(page.id, [...(pathOf.get(parent.id) ?? []), page.title]);
        order.push(page.id);
        next.push(page);
      }
    }
    level = next;
  }
  if (order.length === 0) return [];

  // Las imágenes y los títulos: el título que una imagen tiene arriba dice de qué habilidad es
  const readBlocks = supabase
    .from("blocks")
    .select("page_id, type, content, position")
    .in("type", ["image", ...HEADINGS])
    .in("page_id", order.slice(0, MAX_PAGES))
    .is("deleted_at", null);
  const blocks = strict
    ? await readOrThrow(readBlocks, "getSubpageImages")
    : (await readBlocks).data;
  const sorted = (blocks ?? []).sort(
    (a, b) => order.indexOf(a.page_id) - order.indexOf(b.page_id) || byPosition(a, b),
  );
  let found: { pageId: string; assetId: string; caption: string; heading: string }[] = [];
  let lastPage = "";
  let heading = "";
  for (const block of sorted) {
    if (block.page_id !== lastPage) {
      lastPage = block.page_id;
      heading = "";
    }
    const content = (block.content ?? {}) as Record<string, unknown>;
    if (block.type !== "image") {
      heading = plainText(content.rich ?? content.text ?? "").trim();
      continue;
    }
    if (typeof content.asset_id !== "string") continue;
    found.push({
      pageId: block.page_id,
      assetId: content.asset_id,
      caption: typeof content.caption === "string" ? content.caption : "",
      heading,
    });
  }
  if (found.length === 0) return [];

  if (viewAs) {
    // Lo que ve ese personaje en cada página con imágenes
    const pages = [...new Set(found.map((image) => image.pageId))];
    const seen = await Promise.all(pages.map((pageId) => getPageBlocks(pageId, viewAs)));
    const allowed = new Set(seen.flatMap((tree) => noteImages(tree).map((image) => image.assetId)));
    found = found.filter((image) => allowed.has(image.assetId));
  }

  const readAssets = supabase
    .from("assets")
    .select("id, width, height")
    .in("id", [...new Set(found.map((image) => image.assetId))])
    .is("deleted_at", null);
  const assets = strict
    ? await readOrThrow(readAssets, "getSubpageImages")
    : (await readAssets).data;
  const size = new Map((assets ?? []).map((asset) => [asset.id, asset]));
  const unique = new Set<string>();
  return found.flatMap((image) => {
    const asset = size.get(image.assetId);
    if (!asset || unique.has(image.assetId)) return [];
    unique.add(image.assetId);
    return [
      {
        assetId: image.assetId,
        caption: image.caption,
        path: pathOf.get(image.pageId) ?? [],
        heading: image.heading,
        width: asset.width,
        height: asset.height,
      },
    ];
  });
}

/** La portada elegida a mano del personaje de una participación (null si no hay). */
export async function getCharacterCover(participationId: string): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("participations")
    .select("characters(cover_asset_id)")
    .eq("id", participationId)
    .maybeSingle();
  return data?.characters?.cover_asset_id ?? null;
}
