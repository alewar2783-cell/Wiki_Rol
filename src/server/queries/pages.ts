import "server-only";
import { cache } from "react";
import type { Database } from "@/lib/database.types";
import { parsePageSegment } from "@/lib/page-path";
import { readAllOrThrow, readOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";

export type Visibility = Database["public"]["Enums"]["visibility_level"];
export type PageKind = Database["public"]["Enums"]["page_kind"];

/** Un nodo del árbol de páginas, ya filtrado por permisos (get_world_tree). */
export type TreeNode = {
  id: string;
  /** El ancestro visible más cercano (nunca el padre real si está oculto, PERMISSIONS §4). */
  parentId: string | null;
  kind: PageKind;
  title: string;
  icon: string | null;
  /** Clave de orden entre hermanos (índice fraccionario). */
  position: string;
  knownByActive: boolean;
  /** Solo llega al GM. */
  visibility: Visibility | null;
  /** Es una entrada de esta colección (F4). */
  collectionId: string | null;
  /** Es la carpeta de esta colección. */
  ownCollectionId: string | null;
  children: TreeNode[];
};

/** El árbol de páginas que el usuario puede ver en un mundo, ya anidado. */
/** `viewAs`: id de una participación para que el GM vea como ese personaje (ROLE-08). */
/** Una sola lectura por petición: el menú y la página piden el mismo árbol. No modificar lo que devuelve. */
export const getWorldTree = cache(readWorldTree);

/** Entre hermanos: la clave de orden, comparada letra por letra como en la base, y después el título. */
const byPosition = (a: TreeNode, b: TreeNode) =>
  a.position < b.position ? -1 : a.position > b.position ? 1 : a.title.localeCompare(b.title, "es");

async function readWorldTree(worldId: string, viewAs?: string | null): Promise<TreeNode[]> {
  const supabase = await createSupabaseServerClient();
  const [data, sections] = await Promise.all([
    // Por id, que no se repite: así ninguna fila se pierde entre una tanda y la otra. El orden se pone al final.
    readAllOrThrow(
      (from, to) =>
        supabase
          .rpc("get_world_tree", {
            p_world_id: worldId,
            ...(viewAs ? { p_as_participation: viewAs } : {}),
          })
          .order("id")
          .range(from, to),
      "getWorldTree",
    ),
    // FP.5: las secciones de un diario se leen en su cuaderno, no llenan el árbol
    readAllOrThrow(
      (from, to) =>
        supabase
          .from("pages")
          .select("id")
          .eq("world_id", worldId)
          .eq("kind", "page")
          .not("journal_participation_id", "is", null)
          .order("id")
          .range(from, to),
      "getWorldTree.diarios",
    ),
  ]);
  const hidden = new Set(sections.map((row) => row.id));

  const nodes = new Map<string, TreeNode>();
  for (const row of data) {
    if (hidden.has(row.id)) continue;
    nodes.set(row.id, {
      id: row.id,
      parentId: row.visible_parent_id,
      kind: row.kind,
      title: row.title,
      icon: row.icon,
      position: row.page_position,
      knownByActive: row.known_by_active,
      visibility: row.visibility,
      collectionId: row.collection_id,
      ownCollectionId: row.own_collection_id,
      children: [],
    });
  }
  const roots: TreeNode[] = [];
  for (const node of [...nodes.values()].sort(byPosition)) {
    const parent = node.parentId ? nodes.get(node.parentId) : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  return roots;
}

export type Breadcrumb = { id: string; title: string } | { hidden: true };

export type PageView = {
  id: string;
  worldId: string;
  kind: PageKind;
  title: string;
  icon: string | null;
  breadcrumbs: Breadcrumb[];
  knownByActive: boolean;
  /** Solo para el GM. */
  visibility: Visibility | null;
  visibleTo: string[];
};

/**
 * De la dirección de una página (/p/la-cueva-de-lyra-f5270756, o el id completo de antes) a
 * su id. Con el id corto se busca entre las páginas que ves de ese mundo; null si no hay.
 */
export async function resolvePageSegment(
  worldSlug: string,
  segment: string,
): Promise<string | null> {
  const parsed = parsePageSegment(segment);
  if (!parsed) return null;
  if ("fullId" in parsed) return parsed.fullId;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("resolve_page_short_id", {
    p_world_slug: worldSlug,
    p_short_id: parsed.shortId,
  });
  return data ?? null;
}

/** Una página con su ruta (los ancestros ocultos llegan como "???"). Null si no se puede ver. */
/** `viewAs`: id de una participación para que el GM vea como ese personaje (ROLE-08). */
export async function getPageView(
  pageId: string,
  viewAs?: string | null,
): Promise<PageView | null> {
  const supabase = await createSupabaseServerClient();
  const data = await readOrThrow(
    supabase.rpc("get_page_view", {
      p_page_id: pageId,
      ...(viewAs ? { p_as_participation: viewAs } : {}),
    }),
    "getPageView",
  );
  const row = data?.[0];
  if (!row) return null;
  return {
    id: row.id,
    worldId: row.world_id,
    kind: row.kind,
    title: row.title,
    icon: row.icon,
    breadcrumbs: Array.isArray(row.breadcrumbs) ? (row.breadcrumbs as Breadcrumb[]) : [],
    knownByActive: row.known_by_active,
    visibility: row.visibility,
    visibleTo: row.visible_to ?? [],
  };
}

/** Los alias de una página (NAV-04). Solo los pide el GM, para editarlos. */
export async function getPageAliases(pageId: string): Promise<string[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("pages").select("aliases").eq("id", pageId).maybeSingle();
  return data?.aliases ?? [];
}

export type AudienceOption = { id: string; label: string };
export type AudienceOptions = {
  campaigns: AudienceOption[];
  playthroughs: AudienceOption[];
  characters: AudienceOption[];
  participations: AudienceOption[];
};

/** Para el GM: a quién se puede revelar algo en este mundo (W-05). */
export async function getAudienceOptions(worldId: string): Promise<AudienceOptions> {
  const supabase = await createSupabaseServerClient();
  const [campaigns, playthroughs, characters, participations] = await Promise.all([
    supabase.from("campaigns").select("id, name").eq("world_id", worldId).order("name"),
    supabase
      .from("playthroughs")
      .select("id, name, campaigns(name)")
      .eq("world_id", worldId)
      .order("name"),
    supabase
      .from("characters")
      .select("id, name, profiles(display_name)")
      .eq("world_id", worldId)
      .order("name"),
    supabase
      .from("participations")
      .select("id, characters(name), playthroughs(name)")
      .eq("world_id", worldId),
  ]);

  return {
    campaigns: (campaigns.data ?? []).map((row) => ({ id: row.id, label: row.name })),
    playthroughs: (playthroughs.data ?? []).map((row) => ({
      id: row.id,
      label: row.campaigns ? `${row.name} (${row.campaigns.name})` : row.name,
    })),
    characters: (characters.data ?? []).map((row) => ({
      id: row.id,
      label: row.profiles ? `${row.name} (${row.profiles.display_name})` : row.name,
    })),
    participations: (participations.data ?? [])
      .map((row) => ({
        id: row.id,
        label: `${row.characters?.name ?? "—"} · ${row.playthroughs?.name ?? "—"}`,
      }))
      .sort((a, b) => a.label.localeCompare(b.label, "es")),
  };
}

export type TrashItem = {
  id: string;
  kind: PageKind;
  title: string;
  deletedAt: string;
  purgeAt: string;
  innerCount: number;
};

/** La papelera de un mundo (solo el GM recibe filas; F-11). */
export async function getTrash(worldId: string): Promise<TrashItem[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("list_trash", { p_world_id: worldId });
  return (data ?? []).map((row) => ({
    id: row.id,
    kind: row.kind,
    title: row.title,
    deletedAt: row.deleted_at,
    purgeAt: row.purge_at,
    innerCount: Number(row.inner_count),
  }));
}
