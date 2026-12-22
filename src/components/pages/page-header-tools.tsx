"use client";

import Link from "next/link";
import { type ReactNode, useState } from "react";
import { ArrowsLeftRightIcon } from "@/components/icons/arrows-left-right";
import { CaretLeftIcon } from "@/components/icons/caret-left";
import { DotsThreeIcon } from "@/components/icons/dots-three";
import { EyeIcon } from "@/components/icons/eye";
import { EyeSlashIcon } from "@/components/icons/eye-slash";
import { FileTextIcon } from "@/components/icons/file-text";
import { FolderIcon } from "@/components/icons/folder";
import { ImageIcon } from "@/components/icons/image";
import { PencilSimpleIcon } from "@/components/icons/pencil-simple";
import { ShareNetworkIcon } from "@/components/icons/share-network";
import { MenuOption, menuIconTrigger, MenuSeparator } from "@/components/shell/ui";
import { es } from "@/i18n/es";
import { type AudienceGroups, describeVisibility } from "@/lib/visibility";
import { setPageKind } from "@/server/actions/pages";
import type { ImageInfo } from "@/server/queries/assets";
import type { PageKind, Visibility } from "@/server/queries/pages";
import { HeaderPopover } from "./header-popover";
import { MovePageForm } from "./move-page-form";
import { PageIconForm } from "./page-icon-form";
import { PageImageForm, type PageImageTab } from "./page-image-form";
import { RenamePageForm } from "./rename-page-form";
import { shareHref, ShareLink } from "./share-link";
import { TrashPageButton } from "./trash-page-button";
import { VisibilityEditor } from "./visibility-editor";

// Los controles del GM en la cabecera de una página. La pantalla solo los dibuja si el GM está editando: un jugador, o el
// GM con «Ver como…», no los recibe.

/** El ícono de la página como botón: abre el selector. */
export function PageIconButton({
  worldId,
  worldSlug,
  pageId,
  icon,
  children,
}: {
  worldId: string;
  worldSlug: string;
  pageId: string;
  icon: string | null;
  /** El ícono dibujado (el de la página o el de su tipo). */
  children: ReactNode;
}) {
  return (
    <HeaderPopover
      label={es.pageHeader.iconChange}
      title={es.theme.pageIcon.title}
      closeOn={icon ?? ""}
      trigger={children}
      triggerClass="hover:border-wiki-border aria-expanded:border-wiki-border rounded-wiki -ml-1.5 grid size-12 shrink-0 place-items-center border border-dashed border-transparent [@media(pointer:coarse)]:border-wiki-border"
    >
      <PageIconForm worldId={worldId} worldSlug={worldSlug} pageId={pageId} icon={icon} />
    </HeaderPopover>
  );
}

const BADGES = {
  gm: { icon: EyeSlashIcon, className: "border-[var(--vis-gm)] text-[var(--vis-gm)]" },
  private: {
    icon: EyeSlashIcon,
    className: "border-[var(--vis-private)] text-[var(--vis-private)]",
  },
  custom: { icon: EyeIcon, className: "border-[var(--vis-custom)] text-[var(--vis-custom)]" },
  all: { icon: EyeIcon, className: "border-wiki-border text-wiki-muted" },
} as const;

const badgeText: Record<Visibility, string> = {
  gm: es.pages.badgeGm,
  private: es.pageHeader.badgePrivate,
  custom: es.pages.badgeCustom,
  all: es.pageHeader.badgeAll,
};

type Props = {
  worldId: string;
  worldSlug: string;
  page: {
    id: string;
    title: string;
    kind: PageKind;
    visibility: Visibility;
    visibleTo: string[];
    parentId: string | null;
  };
  audiences: AudienceGroups;
  currentPlaythrough: { id: string; name: string } | null;
  /** Las imágenes de la Infobox; null en una carpeta, que no tiene. */
  imageTabs: PageImageTab[] | null;
  images: Record<string, ImageInfo>;
  /** Si la página es una ficha: su retrato y su portada se eligen allá. */
  sheetHref: string | null;
  moveTargets: { id: string; label: string }[];
  /** Página grande o con subpáginas: borrarla pide escribir su nombre (ROLL-03). */
  protectTrash: boolean;
};

/** Visibilidad, imagen, compartir y los tres puntos. */
export function PageHeaderTools(props: Props) {
  const { worldId, worldSlug, page, audiences, currentPlaythrough, imageTabs, images } = props;
  const t = es.pageHeader;
  const badge = BADGES[page.visibility];
  const Eye = badge.icon;
  const who =
    page.visibility === "custom"
      ? describeVisibility({ visibility: "custom", visibleTo: page.visibleTo }, audiences, {
          hidden: es.visibility.hidden,
          inherited: t.badgeAll,
          revealedTo: es.visibility.revealedTo,
          nobody: es.visibility.nobody,
        })
      : badgeText[page.visibility];
  const visibilityEditor = (hideTitle: boolean) => (
    <VisibilityEditor
      // Al guardar, lo nuevo llega del servidor y el formulario empieza de nuevo
      key={`${page.visibility}-${page.visibleTo.join(",")}`}
      pageId={page.id}
      visibility={page.visibility}
      visibleTo={page.visibleTo}
      options={audiences}
      currentPlaythrough={currentPlaythrough}
      hideTitle={hideTitle}
    />
  );

  return (
    <div role="group" aria-label={t.tools} className="flex items-center gap-1">
      <HeaderPopover
        label={t.visibilityButton(who)}
        title={es.pages.visibilityTitle}
        trigger={
          <>
            <Eye size={15} aria-hidden /> {badgeText[page.visibility]}
          </>
        }
        triggerClass={`mr-1 flex min-h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold whitespace-nowrap [@media(pointer:coarse)]:min-h-11 ${badge.className}`}
      >
        {visibilityEditor(true)}
      </HeaderPopover>
      {imageTabs && (
        <HeaderPopover
          label={t.image}
          title={t.image}
          trigger={<ImageIcon size={20} />}
          triggerClass={menuIconTrigger()}
        >
          <PageImageForm
            worldId={worldId}
            pageId={page.id}
            tabs={imageTabs}
            images={images}
            audiences={audiences}
          />
          {props.sheetHref && (
            <Link href={props.sheetHref} className="text-wiki-link text-sm hover:underline">
              {t.sheetImages}
            </Link>
          )}
        </HeaderPopover>
      )}
      <HeaderPopover
        label={t.share}
        title={t.share}
        trigger={<ShareNetworkIcon size={20} />}
        triggerClass={menuIconTrigger()}
      >
        {visibilityEditor(false)}
        <ShareLink
          href={shareHref(worldSlug, page.id, page.title, page.visibility)}
          visibility={page.visibility}
        />
      </HeaderPopover>
      <HeaderPopover
        label={t.more}
        title={t.more}
        closeOn={`${page.title}|${page.parentId ?? ""}|${page.kind}`}
        trigger={<DotsThreeIcon size={22} />}
        triggerClass={menuIconTrigger()}
      >
        <QuickSettings {...props} />
      </HeaderPopover>
    </div>
  );
}

/** Los ajustes rápidos: la lista y, al elegir, su formulario en la misma ventanita. */
function QuickSettings({ worldId, worldSlug, page, moveTargets, protectTrash }: Props) {
  const t = es.pageHeader;
  const [view, setView] = useState<"list" | "rename" | "move">("list");

  if (view !== "list") {
    return (
      <div className="flex flex-col items-start gap-2">
        <button type="button" onClick={() => setView("list")} className="btn btn-sm">
          <CaretLeftIcon size={14} aria-hidden /> {t.back}
        </button>
        <div className="w-full">
          {view === "rename" ? (
            <RenamePageForm pageId={page.id} title={page.title} />
          ) : (
            <MovePageForm
              worldId={worldId}
              pageId={page.id}
              currentParentId={page.parentId}
              targets={moveTargets}
            />
          )}
        </div>
      </div>
    );
  }

  const isFolder = page.kind === "folder";
  return (
    <div className="flex flex-col text-[15px]">
      <MenuOption icon={PencilSimpleIcon} onClick={() => setView("rename")}>
        {es.pages.rename}
      </MenuOption>
      <MenuOption icon={ArrowsLeftRightIcon} onClick={() => setView("move")}>
        {t.move}
      </MenuOption>
      <form action={setPageKind} className="contents">
        <input type="hidden" name="pageId" value={page.id} />
        <input type="hidden" name="kind" value={isFolder ? "page" : "folder"} />
        <button
          type="submit"
          className="hover:bg-wiki-hover flex min-h-11 w-full items-center gap-2.5 rounded px-2.5 text-left md:min-h-9"
        >
          {isFolder ? (
            <FileTextIcon size={18} className="text-wiki-muted shrink-0" />
          ) : (
            <FolderIcon size={18} className="text-wiki-muted shrink-0" />
          )}
          {isFolder ? es.pages.toPage : es.pages.toFolder}
        </button>
      </form>
      <MenuSeparator />
      <div className="px-2.5 [&_button]:min-h-11 [&_button]:gap-2.5 [&_button]:text-[15px] md:[&_button]:min-h-9 [&_svg]:size-[18px]">
        <TrashPageButton
          pageId={page.id}
          worldSlug={worldSlug}
          title={page.title}
          protect={protectTrash}
        />
      </div>
    </div>
  );
}
