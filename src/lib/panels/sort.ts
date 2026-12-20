import type { TreeNode } from "@/server/queries/pages";
import type { Workspace } from "./workspace";

type Sort = Workspace["sort"];

/** El árbol con otro orden. «Recientes»: lo último que abrió esta persona arriba, y cada carpeta según lo de adentro. */
export function sortTree(nodes: TreeNode[], sort: Sort, rank: (id: string) => number): TreeNode[] {
  if (sort === "manual") return nodes;
  const best = (node: TreeNode): number => Math.min(rank(node.id), ...node.children.map(best));
  return [...nodes]
    .sort((a, b) =>
      sort === "az"
        ? Number(b.kind === "folder") - Number(a.kind === "folder") ||
          a.title.localeCompare(b.title, "es")
        : best(a) - best(b),
    )
    .map((node) => ({ ...node, children: sortTree(node.children, sort, rank) }));
}

/** Para buscar sin tildes ni mayúsculas. */
export const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
