// Filtro de VISTA por partida (no es un permiso: la seguridad sigue en RLS).
// Con una partida elegida, el GM ve solo lo de esa partida y lo heredado: lo del mundo (sin campaña ni partida)
// y lo de su campaña. Lo de otras partidas u otras campañas queda fuera de las listas. Un jugador ya recibe así
// los datos por RLS; el modo «Todas las partidas» es solo del GM y está apagado por defecto.

/** La partida que se mira: su id y la de su campaña (lo de la campaña se hereda). */
export type PlaythroughScope = { playthroughId: string; campaignId: string };

/** A qué ámbito pertenece una página: mundo (ambos nulos), campaña o partida. */
export type PageScope = { campaignId: string | null; playthroughId: string | null };

/** Sin filtro (`null`) todo entra. */
export function pageInScope(scope: PlaythroughScope | null, page: PageScope): boolean {
  if (!scope) return true;
  if (page.playthroughId) return page.playthroughId === scope.playthroughId;
  if (page.campaignId) return page.campaignId === scope.campaignId;
  return true;
}

/** ¿Es de esta partida (fichas, sesiones...)? Sin filtro, todo entra. */
export function playthroughInScope(scope: PlaythroughScope | null, playthroughId: string): boolean {
  return !scope || scope.playthroughId === playthroughId;
}

/** Los ámbitos de las páginas por id. Una página que no aparece (no se conoce) se deja pasar. */
export type PageScopes = ReadonlyMap<string, PageScope>;

export function pageIdInScope(
  scope: PlaythroughScope | null,
  scopes: PageScopes,
  pageId: string,
): boolean {
  const page = scopes.get(pageId);
  return page ? pageInScope(scope, page) : true;
}

/**
 * Saca del árbol lo que queda fuera. Si un nodo sale pero tiene hijos que sí entran (por ejemplo una
 * página del mundo dentro de una carpeta de otra partida), esos hijos suben al lugar del nodo.
 */
export function filterTree<T extends { id: string; children: T[] }>(
  nodes: T[],
  scope: PlaythroughScope | null,
  scopes: PageScopes,
): T[] {
  if (!scope) return nodes;
  return nodes.flatMap((node) => {
    const children = filterTree(node.children, scope, scopes);
    if (!pageIdInScope(scope, scopes, node.id)) return children;
    return [{ ...node, children }];
  });
}

/** Los ids que quedan en un árbol ya filtrado. */
export function treeIdSet(nodes: { id: string; children: unknown[] }[]): Set<string> {
  const ids = new Set<string>();
  const walk = (list: { id: string; children: unknown[] }[]) => {
    for (const node of list) {
      ids.add(node.id);
      walk(node.children as { id: string; children: unknown[] }[]);
    }
  };
  walk(nodes);
  return ids;
}
