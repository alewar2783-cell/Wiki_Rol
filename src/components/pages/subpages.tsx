import type { ReactNode } from "react";
import { FolderContents } from "@/components/pages/folder-contents";
import { pageHref } from "@/lib/page-path";
import { findNode } from "@/lib/panels/menu";
import { pageCount } from "@/lib/wiki/sections";
import type { TreeNode } from "@/server/queries/pages";
import { getPageDates, getPageImages } from "@/server/queries/wiki-sections";

/** Lo que cuelga de una página o carpeta. Espera al árbol por su cuenta, sin demorar el texto (T8). */
export async function Subpages({
  tree,
  pageId,
  worldSlug,
  viewAs,
  asGm,
  title,
  showEmpty,
  action,
}: {
  tree: Promise<TreeNode[]>;
  pageId: string;
  worldSlug: string;
  viewAs: string | null;
  asGm: boolean;
  title: string;
  /** Una carpeta vacía lo dice; una página sin subpáginas no muestra nada. */
  showEmpty: boolean;
  action: ReactNode;
}) {
  const node = findNode(await tree, pageId);
  // Una carpeta que es colección muestra su tabla; sus entradas no se listan como subpáginas
  const collectionId = node?.ownCollectionId ?? null;
  const children = (node?.children ?? []).filter(
    (child) => !collectionId || child.collectionId !== collectionId,
  );
  if (children.length === 0 && !showEmpty) return null;
  const ids = children.map((child) => child.id);
  const [images, dates] = await Promise.all([
    getPageImages(ids, viewAs),
    asGm ? getPageDates(ids) : Promise.resolve<Record<string, string>>({}),
  ]);
  return (
    <FolderContents
      worldSlug={worldSlug}
      title={title}
      asGm={asGm}
      items={children.map((child) => ({
        id: child.id,
        title: child.title,
        href: pageHref(worldSlug, child.id, child.title),
        kind: child.ownCollectionId ? "collection" : child.kind === "folder" ? "folder" : "page",
        icon: child.icon,
        image: images[child.id] ?? null,
        inside: pageCount(child.children),
        visibility: asGm ? child.visibility : null,
        updatedAt: dates[child.id] ?? null,
        unknown: !child.knownByActive,
      }))}
      action={action}
    />
  );
}
