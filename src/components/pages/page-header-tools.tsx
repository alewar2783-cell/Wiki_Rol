"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { CrownSimpleIcon } from "@/components/icons/crown-simple";
import { EyeIcon } from "@/components/icons/eye";
import { EyeSlashIcon } from "@/components/icons/eye-slash";
import { ImageIcon } from "@/components/icons/image";
import { ShareNetworkIcon } from "@/components/icons/share-network";
import { SlidersHorizontalIcon } from "@/components/icons/sliders-horizontal";
import { menuIconTrigger } from "@/components/shell/ui";
import { es } from "@/i18n/es";
import { type AudienceGroups, describeVisibility } from "@/lib/visibility";
import type { ImageInfo } from "@/server/queries/assets";
import type { Visibility } from "@/server/queries/pages";
import { HeaderPopover } from "./header-popover";
import { PageIconForm } from "./page-icon-form";
import { PageImageForm, type PageImageTab } from "./page-image-form";
import { shareHref, ShareLink } from "./share-link";
import { VisibilityEditor } from "./visibility-editor";

// Los controles del GM en una página. La pantalla solo los dibuja si el GM está editando: un jugador, o el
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
    visibility: Visibility;
    visibleTo: string[];
  };
  audiences: AudienceGroups;
  currentPlaythrough: { id: string; name: string } | null;
  /** Las imágenes de la Infobox; null en una carpeta, que no tiene. */
  imageTabs: PageImageTab[] | null;
  images: Record<string, ImageInfo>;
  /** Si la página es una ficha: su retrato y su portada se eligen allá. */
  sheetHref: string | null;
  /** Lo que va primero en la cápsula («Editar» / «Listo»). */
  lead?: ReactNode;
  /** Lo que va en el cajón. */
  children: ReactNode;
};

/**
 * La cápsula del GM, pegada abajo de la página: quién la ve, su imagen, compartir y el cajón con todo lo demás. Queda fuera
 * del texto para que la página se lea igual que la lee un jugador. En el celular va a la izquierda: a la derecha está el dado.
 */
export function PageCapsule(props: Props) {
  const { worldId, worldSlug, page, audiences, currentPlaythrough, imageTabs, images, children } =
    props;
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
    <div
      role="group"
      aria-label={t.tools}
      className="wiki-float bg-wiki-bg! border-wiki-gm-line sticky bottom-2 z-20 mt-auto flex items-center self-center rounded-[14px] p-1.5 max-md:-ml-2 max-md:self-start max-md:p-1 md:gap-0.5"
    >
      <CrownSimpleIcon size={18} aria-hidden className="text-wiki-gm mx-1.5 hidden pane-sm:block" />
      {props.lead}
      <HeaderPopover
        label={t.visibilityButton(who)}
        title={es.pages.visibilityTitle}
        trigger={
          <>
            <Eye size={15} aria-hidden /> {badgeText[page.visibility]}
          </>
        }
        triggerClass={`flex min-h-8 items-center gap-1.5 rounded-full border px-2 text-xs md:mr-1 md:px-3 font-semibold whitespace-nowrap [@media(pointer:coarse)]:min-h-11 ${badge.className}`}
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
        drawer
        label={es.pages.gmTools}
        title={t.drawerTitle(page.title)}
        trigger={
          <>
            <SlidersHorizontalIcon size={16} aria-hidden />
            <span className="hidden pane-sm:inline">{t.toolsShort}</span>
          </>
        }
        triggerClass="btn btn-sm btn-quiet text-wiki-text px-2.5 pointer-coarse:min-w-11"
      >
        <div>{children}</div>
      </HeaderPopover>
    </div>
  );
}
