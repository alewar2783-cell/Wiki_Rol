import type { ReactNode } from "react";
import { BookOpenTextIcon } from "@/components/icons/book-open-text";
import { offlineAppText as t } from "@/i18n/sin-conexion";
import { copyImages, journalImages } from "@/lib/offline/copy-images";
import type { JournalCopy } from "@/lib/offline/own-copy";
import type { SavedCopy } from "@/lib/offline/store";
import { isWhole } from "@/lib/offline/wiki-sections";
import { useImage } from "./blocks";
import type { Saved } from "./data";
import { lookFor } from "./look";

// Las tarjetas del inicio: las fichas, los diarios y las secciones de la wiki, cada una con una imagen suya que esté guardada.

/** Una imagen de adorno; sin ella (o si no se guardó), el fondo de siempre. */
export function Art({ id, className }: { id: string | null | undefined; className: string }) {
  const url = useImage(id ?? null);
  return (
    <span aria-hidden className={className}>
      {url && <img src={url} alt="" />}
    </span>
  );
}

export function Card({
  title,
  detail,
  image,
  icon,
  onOpen,
}: {
  title: string;
  detail: string;
  image: string | null | undefined;
  /** Lo que se ve si no hay imagen. */
  icon: ReactNode;
  onOpen: () => void;
}) {
  return (
    <li>
      <button type="button" className="tarjeta" onClick={onOpen}>
        {!image && (
          <span aria-hidden className="simbolo">
            {icon}
          </span>
        )}
        <Art id={image} className="fondo" />
        <strong>{title}</strong>
        <span>{detail}</span>
      </button>
    </li>
  );
}

const byTitle = (a: { title: string }, b: { title: string }) =>
  a.title.localeCompare(b.title, "es");

export type PageGroup = { key: string; title: string; pages: SavedCopy[] };

/** Las páginas guardadas, por sección; las que se guardaron al visitarlas, al final. */
export function pageGroups(saved: Saved, pages: readonly SavedCopy[]): PageGroup[] {
  const sections = saved.state?.sections ?? [];
  const known = new Set(sections.map((section) => section.id));
  return [
    ...sections.flatMap((section) => {
      const mine = pages.filter((page) => page.section === section.id).sort(byTitle);
      if (!isWhole(section.id)) return [{ key: section.id, title: section.title, pages: mine }];
      // «Toda la wiki» se lee por secciones, con las sueltas al final
      const inside = new Map(
        mine.flatMap((page) => (page.group ? [[page.group.id, page.group]] : [])),
      );
      return [
        ...[...inside.values()].sort(byTitle).map(({ id, title }) => ({
          key: id,
          title,
          pages: mine.filter((page) => page.group?.id === id),
        })),
        { key: section.id, title: t.wikiList.loose, pages: mine.filter((page) => !page.group) },
      ];
    }),
    {
      key: "visited",
      title: t.wikiList.visited,
      pages: pages
        .filter((page) => !page.section || !known.has(page.section))
        .sort((a, b) => b.openedAt - a.openedAt),
    },
  ].filter((group) => group.pages.length > 0);
}

/** La primera imagen guardada de una página. Las que el personaje no conoce, o no ven todos, no son para una tapa. */
export function pageCover(saved: Saved, page: SavedCopy): string | undefined {
  const free = <T extends { unknown?: boolean; secret?: boolean }>(all: readonly T[]) =>
    all.filter((one) => !one.unknown && !one.secret);
  if (page.unknown || page.secret) return undefined;
  return [
    ...free(page.pictures ?? []).map((picture) => picture.asset),
    ...copyImages(free(page.blocks).map((block) => ({ ...block, children: [] }))),
  ].find((id) => saved.images.has(id));
}

/** La de una sección: la de su primera página que tenga; si ninguna, la del mundo. */
export const groupCover = (saved: Saved, group: PageGroup): string | null => {
  for (const page of group.pages) {
    const found = pageCover(saved, page);
    if (found) return found;
  }
  const scene = lookFor(saved, group.pages[0]!.worldSlug)?.scene;
  return scene && saved.images.has(scene) ? scene : null;
};

/** La de un diario: su última foto; si no tiene, la cara de su personaje. */
export const journalCover = (saved: Saved, copy: JournalCopy): string | undefined => {
  const sheet = saved.sheets.find((row) => row.copy.participation === copy.participation)?.copy;
  return [...journalImages(copy), sheet?.cover, sheet?.portrait].find(
    (id): id is string => typeof id === "string" && saved.images.has(id),
  );
};

export const PageIcon = () => <BookOpenTextIcon size={28} />;
