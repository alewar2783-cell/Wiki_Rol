import "server-only";
import type { Visibility } from "@/server/queries/pages";
import { readOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";

/** Un bloque del lienzo, ya filtrado por permisos (get_page_blocks), con sus hijos. */
export type BlockNode = {
  id: string;
  type: string;
  content: Record<string, unknown>;
  props: Record<string, unknown>;
  position: string;
  knownByActive: boolean;
  /** Solo llegan al GM. */
  visibility: Visibility | null;
  visibleTo: string[];
  updatedAt: string;
  children: BlockNode[];
};

const asObject = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

/** Los bloques de una página que el usuario puede ver, ya anidados y en orden. */
/** `viewAs`: id de una participación para que el GM vea como ese personaje (ROLE-08). */
export async function getPageBlocks(pageId: string, viewAs?: string | null): Promise<BlockNode[]> {
  const supabase = await createSupabaseServerClient();
  const data = await readOrThrow(
    supabase.rpc("get_page_blocks", {
      p_page_id: pageId,
      ...(viewAs ? { p_as_participation: viewAs } : {}),
    }),
    "getPageBlocks",
  );

  const nodes = new Map<string, BlockNode & { parentId: string | null }>();
  for (const row of data ?? []) {
    nodes.set(row.id, {
      id: row.id,
      parentId: row.parent_block_id,
      type: row.type,
      content: asObject(row.content),
      props: asObject(row.props),
      position: row.block_position,
      knownByActive: row.known_by_active,
      visibility: row.visibility,
      visibleTo: row.visible_to ?? [],
      updatedAt: row.updated_at,
      children: [],
    });
  }
  const roots: BlockNode[] = [];
  for (const node of nodes.values()) {
    // Si el padre no llegó (está oculto), el bloque tampoco debería haber llegado: herencia.
    const parent = node.parentId ? nodes.get(node.parentId) : undefined;
    if (parent) parent.children.push(node);
    else if (!node.parentId) roots.push(node);
  }
  return roots;
}

/**
 * Las variables de la página que usan las fórmulas que el usuario ve pero que están ocultas para
 * él (F5.2, SHEET-07): esas fórmulas muestran 🔒. Los valores ocultos nunca llegan.
 */
export async function getLockedVariables(
  pageId: string,
  viewAs?: string | null,
): Promise<string[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("get_page_locked_variables", {
    p_page_id: pageId,
    ...(viewAs ? { p_as_participation: viewAs } : {}),
  });
  return data ?? [];
}

/** Todos los bloques de un árbol, en una lista (para reunir las variables de la página). */
export function flattenBlocks(nodes: BlockNode[]): BlockNode[] {
  return nodes.flatMap((node) => [node, ...flattenBlocks(node.children)]);
}
