"use server";

import { generateKeyBetween } from "fractional-indexing";
import { refresh } from "next/cache";
import { z } from "zod";
import { es } from "@/i18n/es";
import { type BlockOption, type Crumb, type PageOption, parseAliases } from "@/lib/links/mentions";
import type { LinkTarget } from "@/lib/links/suggest";
import { getWorldTree, type TreeNode } from "@/server/queries/pages";
import { readAllOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";

const id = z.uuid();
const title = z.string().trim().min(1).max(200);

/** Selector de menciones (NAV-01): páginas que quien escribe puede ver, por título y alias. */
export async function findPagesForMention(worldId: string, query: string): Promise<PageOption[]> {
  if (!id.safeParse(worldId).success) return [];
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("find_pages", {
    p_world_id: worldId,
    p_query: query.slice(0, 200),
    p_limit: 8,
  });
  return (data ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    icon: row.icon,
    pageKind: row.kind === "folder" ? "folder" : "page",
    matchedAlias: row.matched_alias,
    crumbs: (Array.isArray(row.crumbs) ? row.crumbs : []) as Crumb[],
  }));
}

/**
 * «Linkear páginas»: todo lo que quien escribe puede enlazar, o null si no se pudo leer. Sale del árbol que la base ya filtró
 * para esa persona: de una página oculta no llega ni el título ni que existe.
 */
export async function listLinkTargets(worldId: string): Promise<LinkTarget[] | null> {
  if (!id.safeParse(worldId).success) return null;
  const supabase = await createSupabaseServerClient();
  try {
    const [tree, rows] = await Promise.all([
      getWorldTree(worldId),
      readAllOrThrow(
        (from, to) =>
          supabase
            .from("pages")
            .select("id, aliases")
            .eq("world_id", worldId)
            .not("aliases", "eq", "{}")
            .order("id")
            .range(from, to),
        "listLinkTargets",
      ),
    ]);
    const aliases = new Map(rows.map((row) => [row.id, row.aliases]));
    const flat = (nodes: readonly TreeNode[], folder: string | null): LinkTarget[] =>
      nodes.flatMap((node) => [
        {
          id: node.id,
          title: node.title,
          icon: node.icon,
          aliases: aliases.get(node.id) ?? [],
          folder,
          // (la visibilidad solo le llega al GM)
          restricted: node.visibility !== null && node.visibility !== "all",
        },
        ...flat(node.children, node.title),
      ]);
    return flat(tree, null);
  } catch {
    return null;
  }
}

/**
 * Menciones a bloques (NAV-09): la página que mejor coincide con `pageQuery` y, en ella, los
 * bloques que quien escribe ve y coinciden con `blockQuery` (los títulos primero).
 */
export async function findBlocksForMention(
  worldId: string,
  pageQuery: string,
  blockQuery: string,
): Promise<BlockOption[]> {
  if (!id.safeParse(worldId).success) return [];
  const supabase = await createSupabaseServerClient();
  const { data: pages } = await supabase.rpc("find_pages", {
    p_world_id: worldId,
    p_query: pageQuery.slice(0, 200),
    p_limit: 1,
  });
  const page = pages?.[0];
  if (!page || page.kind !== "page") return [];
  const { data } = await supabase.rpc("find_page_blocks", {
    p_page_id: page.id,
    p_query: blockQuery.slice(0, 200),
    p_limit: 8,
  });
  return (data ?? []).map((row) => ({
    pageId: page.id,
    pageTitle: page.title,
    pageIcon: page.icon,
    blockId: row.id,
    label: row.label.slice(0, 60),
  }));
}

/**
 * "Crear página «X»" desde una mención: el GM crea la página en la misma carpeta que la página
 * que está editando. Nace oculta (R-06), como todas.
 */
export async function createPageFromMention(
  worldId: string,
  nearPageId: string,
  rawTitle: string,
): Promise<{ id: string; title: string } | { error: string }> {
  const parsed = z.object({ worldId: id, nearPageId: id, title }).safeParse({
    worldId,
    nearPageId,
    title: rawTitle,
  });
  if (!parsed.success) return { error: es.worlds.errors.missingName };

  const supabase = await createSupabaseServerClient();
  const { data: near } = await supabase
    .from("pages")
    .select("parent_id")
    .eq("id", parsed.data.nearPageId)
    .eq("world_id", parsed.data.worldId)
    .maybeSingle();
  const parentId = near?.parent_id ?? null;

  let last = supabase
    .from("pages")
    .select("position")
    .eq("world_id", parsed.data.worldId)
    .order("position", { ascending: false })
    .limit(1);
  last = parentId ? last.eq("parent_id", parentId) : last.is("parent_id", null);
  const { data: siblings } = await last;

  const newId = crypto.randomUUID();
  const { error } = await supabase.from("pages").insert({
    id: newId,
    world_id: parsed.data.worldId,
    parent_id: parentId,
    title: parsed.data.title,
    position: generateKeyBetween(siblings?.[0]?.position ?? null, null),
  });
  if (error) {
    return { error: error.code === "42501" ? es.worlds.errors.onlyGm : es.worlds.errors.generic };
  }
  refresh(); // la página nueva aparece en el árbol
  return { id: newId, title: parsed.data.title };
}

/** El GM cambia los alias de una página (NAV-04), escritos separados por comas. */
export async function setPageAliases(
  pageId: string,
  text: string,
): Promise<{ error: string | null; aliases?: string[] }> {
  if (!id.safeParse(pageId).success) return { error: es.worlds.errors.generic };
  const aliases = parseAliases(text);
  if (aliases.length > 20 || aliases.some((alias) => alias.length > 100)) {
    return { error: es.mentions.aliasesTooMany };
  }
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("pages")
    .update({ aliases })
    .eq("id", pageId)
    .select("aliases")
    .maybeSingle();
  if (error || !data) return { error: es.worlds.errors.generic };
  refresh();
  return { error: null, aliases: data.aliases };
}
