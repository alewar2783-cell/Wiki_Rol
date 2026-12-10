"use server";

import { refresh, revalidatePath } from "next/cache";
import { z } from "zod";
import { es } from "@/i18n/es";
import { MANUAL_COLORS } from "@/lib/graph/types";
import { createSupabaseServerClient } from "@/server/supabase";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";

// F10b (grafo editable): conexiones manuales y posiciones fijas de nodos. Solo el GM escribe: cada acción
// valida la FORMA de la entrada, comprueba que quien llama es GM (y que no está en «Ver como…») y solo
// entonces llama a la función de la base, que lo vuelve a vigilar.

type Result = { ok: true; id?: number } | { ok: false; error: string };

const errors = es.graph.errors;
const failure = (error: string): Result => ({ ok: false, error });

/** Traduce el error de la base. */
function fail(code: string | undefined): Result {
  if (code === "42501") return failure(errors.notAllowed);
  if (code === "22023") return failure(errors.invalid);
  return failure(errors.generic);
}

/** Termina bien: refresca el grafo y las páginas (el panel «Conexiones» y la vista de página lo muestran). */
function done(slug: string, links: boolean, id?: number): Result {
  refresh();
  revalidatePath(`/w/${slug}/grafo`);
  if (links) revalidatePath("/w/[worldSlug]/p/[pageId]", "page");
  return id === undefined ? { ok: true } : { ok: true, id };
}

const uuid = z.uuid();
const linkId = z.number().int().positive();
const linkFields = {
  label: z.string().max(60),
  color: z.enum(MANUAL_COLORS),
  directed: z.boolean(),
  visibility: z.enum(["gm", "all", "custom"]),
  visibleTo: z.array(uuid).max(50),
};
const createInput = z.object({ source: uuid, target: uuid, ...linkFields });
const updateInput = z.object({ ...linkFields, swap: z.boolean().optional() });
const coord = z.number().min(-100000).max(100000); // rechaza NaN e infinitos
const pinInput = z.array(z.object({ id: uuid, x: coord, y: coord })).max(500);
const unpinInput = z.array(uuid).max(500).nullable();

export type ManualLinkInput = z.input<typeof createInput>;
export type ManualLinkEdit = z.input<typeof updateInput>;

/** El mundo, si quien llama es su GM y no está en «Ver como…»; si no, el motivo. */
async function gmWorld(
  slug: string,
): Promise<{ world: { id: string; slug: string } } | { error: Result }> {
  if (typeof slug !== "string" || slug.length === 0 || slug.length > 200) {
    return { error: failure(errors.invalid) };
  }
  const world = await getWorldContext(slug);
  if (!world || world.myRole !== "gm") return { error: failure(errors.notAllowed) };
  if (await getViewAs(world)) return { error: failure(errors.viewAs) };
  return { world: { id: world.id, slug: world.slug } };
}

export async function createManualLink(worldSlug: string, input: ManualLinkInput): Promise<Result> {
  const parsed = createInput.safeParse(input);
  if (!parsed.success) return failure(errors.invalid);
  const gm = await gmWorld(worldSlug);
  if ("error" in gm) return gm.error;
  const v = parsed.data;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("create_manual_link", {
    p_world_id: gm.world.id,
    p_source: v.source,
    p_target: v.target,
    p_label: v.label,
    p_color: v.color,
    p_directed: v.directed,
    p_visibility: v.visibility,
    p_visible_to: v.visibleTo,
  });
  if (error) return fail(error.code);
  return done(gm.world.slug, true, typeof data === "number" ? data : undefined);
}

export async function updateManualLink(
  worldSlug: string,
  linkIdValue: number,
  input: ManualLinkEdit,
): Promise<Result> {
  const id = linkId.safeParse(linkIdValue);
  const parsed = updateInput.safeParse(input);
  if (!id.success || !parsed.success) return failure(errors.invalid);
  const gm = await gmWorld(worldSlug);
  if ("error" in gm) return gm.error;
  const v = parsed.data;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("update_manual_link", {
    p_link_id: id.data,
    p_label: v.label,
    p_color: v.color,
    p_directed: v.directed,
    p_visibility: v.visibility,
    p_visible_to: v.visibleTo,
    p_swap: v.swap ?? false,
  });
  if (error) return fail(error.code);
  return done(gm.world.slug, true);
}

export async function deleteManualLink(worldSlug: string, linkIdValue: number): Promise<Result> {
  const id = linkId.safeParse(linkIdValue);
  if (!id.success) return failure(errors.invalid);
  const gm = await gmWorld(worldSlug);
  if ("error" in gm) return gm.error;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("delete_manual_link", { p_link_id: id.data });
  if (error) return fail(error.code);
  return done(gm.world.slug, true);
}

/** Fija la posición de varios nodos. La base cuenta páginas distintas guardadas: no se compara con el lote. */
export async function pinGraphNodes(
  worldSlug: string,
  nodes: { id: string; x: number; y: number }[],
): Promise<Result> {
  const parsed = pinInput.safeParse(nodes);
  if (!parsed.success) return failure(errors.invalid);
  const gm = await gmWorld(worldSlug);
  if ("error" in gm) return gm.error;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("pin_graph_nodes", {
    p_world_id: gm.world.id,
    p_nodes: parsed.data,
  });
  if (error) return fail(error.code);
  return done(gm.world.slug, false);
}

/** Suelta nodos fijados (`null`: todos los del mundo). */
export async function unpinGraphNodes(
  worldSlug: string,
  pageIds: string[] | null,
): Promise<Result> {
  const parsed = unpinInput.safeParse(pageIds);
  if (!parsed.success) return failure(errors.invalid);
  const gm = await gmWorld(worldSlug);
  if ("error" in gm) return gm.error;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("unpin_graph_nodes", {
    p_world_id: gm.world.id,
    // sin p_page_ids la base suelta todos (su valor por defecto es null)
    ...(parsed.data ? { p_page_ids: parsed.data } : {}),
  });
  if (error) return fail(error.code);
  return done(gm.world.slug, false);
}
