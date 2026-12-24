import { pageHref } from "@/lib/page-path";
import type { Card, Section } from "@/lib/panels/cards";
import type { LooseExtras } from "@/lib/panels/loose";
import type { TreeNode } from "@/server/queries/pages";

// El menú del mundo (el árbol y lo que cuelga de él) viaja aparte de la página: con miles de páginas pesa mucho más que el
// texto que se vino a leer (T8, NFR-02). El servidor ya mandó solo lo que la persona ve.

export type WorldMenu = {
  /** Para quién se armó (`menuKey`): si ahora se mira como otro, no sirve. */
  key: string;
  tree: TreeNode[];
  diaries: TreeNode[];
  apart: TreeNode[];
  loose: LooseExtras;
};

/** Cómo se está mirando el mundo. Si cambia, el menú anterior no se muestra ni un instante. */
export function menuKey(look: {
  worldId: string;
  isGm: boolean;
  viewAs: string | null;
  scope: string | null;
  participation: string | null;
}): string {
  return [
    look.worldId,
    look.isGm ? "gm" : "player",
    look.viewAs ?? "",
    look.scope ?? "",
    look.participation ?? "",
  ].join("|");
}

export function findNode(nodes: readonly TreeNode[], id: string): TreeNode | undefined {
  for (const node of nodes) {
    if (node.id === id) return node;
    const found = findNode(node.children, id);
    if (found) return found;
  }
  return undefined;
}

/** Las páginas que contienen a esta, de afuera hacia adentro. Vacío si está suelta o no se ve. */
export function ancestorsOf(nodes: readonly TreeNode[], id: string): TreeNode[] {
  for (const node of nodes) {
    if (node.children.some((child) => child.id === id)) return [node];
    const inside = ancestorsOf(node.children, id);
    if (inside.length > 0) return [node, ...inside];
  }
  return [];
}

/** Las páginas que se ven en el árbol (con «Ver como…», las que ve ese personaje). */
export function treeIds(tree: readonly TreeNode[]): Set<string> {
  const seen = new Set<string>();
  const walk = (nodes: readonly TreeNode[]) =>
    nodes.forEach((node) => {
      seen.add(node.id);
      walk(node.children);
    });
  walk(tree);
  return seen;
}

/** Las páginas del árbol, en orden, con su carpeta como línea chica. */
export function pageCards(worldSlug: string, nodes: readonly TreeNode[]): Card[] {
  const cards: Card[] = [];
  const walk = (list: readonly TreeNode[], path: string) => {
    for (const node of list) {
      cards.push({
        href: pageHref(worldSlug, node.id, node.title),
        id: node.id,
        title: node.title,
        kind: node.ownCollectionId ? "collection" : node.kind === "folder" ? "folder" : "page",
        ...(path ? { note: path } : {}),
        icon: node.icon,
        visibility: node.visibility,
        unknown: !node.knownByActive,
      });
      walk(node.children, path ? `${path} / ${node.title}` : node.title);
    }
  };
  walk(nodes, "");
  return cards;
}

/** Las tarjetas del marco más las del menú: las páginas primero, como en la lista. */
export function withMenu(
  worldSlug: string,
  menu: WorldMenu,
  cards: readonly Card[],
  sections: readonly Section[],
): { cards: Card[]; sections: Section[] } {
  // Los diarios son páginas (se abren como cualquier otra), pero se listan en Personajes y no en la Wiki
  const diaries = pageCards(worldSlug, menu.diaries).map((card): Card => ({
    ...card,
    kind: "journal",
    apart: true,
  }));
  const apart = pageCards(worldSlug, menu.apart).map((card): Card => ({ ...card, apart: true }));
  return {
    cards: [...pageCards(worldSlug, menu.tree), ...diaries, ...apart, ...cards],
    sections: sections.map((section) => ({
      ...section,
      groups: section.groups.map((group) =>
        group.fill === "diaries" ? { ...group, cards: diaries } : group,
      ),
    })),
  };
}
