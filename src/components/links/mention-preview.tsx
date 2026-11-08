"use client";

import { AlertTriangle, FileText } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { es } from "@/i18n/es";
import { crumbsLabel } from "@/lib/links/mentions";
import { getPagePreview, type PagePreview } from "@/server/actions/links";
import { pageHref } from "@/lib/page-path";
import { PageIconView } from "@/components/pages/page-icon-view";
import { hasPageIcon } from "@/lib/theme/page-icon";

const SHOW_DELAY_MS = 350; // pasar el ratón de largo por un enlace no abre nada
const HIDE_DELAY_MS = 200; // margen para mover el ratón del enlace a la tarjeta
const LONG_PRESS_MS = 500; // en el móvil: mantener pulsado
const CARD_WIDTH = 320;
const CARD_HEIGHT = 280; // aproximado, para decidir si cabe debajo

type Card = {
  pageId: string;
  /** La pantalla donde se abrió: al navegar a otra, la tarjeta deja de mostrarse. */
  path: string;
  rect: DOMRect;
  preview: PagePreview | null | "loading";
};

const mentionOf = (target: EventTarget | null) =>
  target instanceof Element ? target.closest<HTMLElement>("[data-mention-id]") : null;

// Tarjeta de vista previa de las menciones (NAV-02): al pasar el ratón por un enlace a otra
// página (o al mantenerlo pulsado en el móvil) muestra su imagen, ruta, resumen y propiedades.
// Escucha en todo el documento, así sirve para el editor, la vista del jugador y los backlinks.
// Los "???" no tienen id: nunca tienen tarjeta (F-19).
export function MentionPreview({ worldSlug }: { worldSlug: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [card, setCard] = useState<Card | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const openFor = useRef<string | null>(null);
  const cache = useRef(new Map<string, Promise<PagePreview | null>>());
  const showTimer = useRef<number | undefined>(undefined);
  const hideTimer = useRef<number | undefined>(undefined);
  const pressTimer = useRef<number | undefined>(undefined);
  const suppressClick = useRef(false);
  const pathRef = useRef(pathname);
  const lastPath = useRef(pathname);
  useEffect(() => {
    pathRef.current = pathname;
  }, [pathname]);

  const close = useCallback(() => {
    window.clearTimeout(showTimer.current);
    window.clearTimeout(hideTimer.current);
    openFor.current = null;
    setCard(null);
  }, []);

  const open = useCallback(
    (anchor: HTMLElement) => {
      const pageId = anchor.dataset.mentionId;
      if (!pageId) return;
      window.clearTimeout(hideTimer.current);
      // En otra pantalla se olvida lo cargado (un título pudo cambiar)
      const path = pathRef.current;
      if (lastPath.current !== path) {
        cache.current.clear();
        lastPath.current = path;
      }
      openFor.current = pageId;
      setCard({ pageId, path, rect: anchor.getBoundingClientRect(), preview: "loading" });
      let request = cache.current.get(pageId);
      if (!request) {
        request = getPagePreview(worldSlug, pageId).catch(() => null);
        cache.current.set(pageId, request);
      }
      void request.then((preview) => {
        if (openFor.current === pageId) setCard((current) => current && { ...current, preview });
      });
    },
    [worldSlug],
  );

  useEffect(() => {
    const hideSoon = () => {
      window.clearTimeout(showTimer.current);
      window.clearTimeout(hideTimer.current);
      hideTimer.current = window.setTimeout(close, HIDE_DELAY_MS);
    };
    const onOver = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const anchor = mentionOf(event.target);
      if (!anchor) return;
      window.clearTimeout(hideTimer.current);
      if (openFor.current === anchor.dataset.mentionId) return;
      window.clearTimeout(showTimer.current);
      showTimer.current = window.setTimeout(() => open(anchor), SHOW_DELAY_MS);
    };
    const onOut = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const anchor = mentionOf(event.target);
      if (!anchor || anchor.contains(event.relatedTarget as Node | null)) return;
      if (cardRef.current?.contains(event.relatedTarget as Node | null)) return;
      hideSoon();
    };
    // Móvil: mantener pulsado abre la tarjeta (y el toque ya no navega)
    const onTouchStart = (event: TouchEvent) => {
      const anchor = mentionOf(event.target);
      if (!anchor) return;
      window.clearTimeout(pressTimer.current);
      pressTimer.current = window.setTimeout(() => {
        suppressClick.current = true;
        open(anchor);
      }, LONG_PRESS_MS);
    };
    const cancelPress = () => window.clearTimeout(pressTimer.current);
    const onContextMenu = (event: MouseEvent) => {
      if (suppressClick.current && mentionOf(event.target)) event.preventDefault();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (cardRef.current?.contains(event.target as Node)) return;
      if (event.pointerType !== "mouse" && !mentionOf(event.target)) close();
    };
    // Los enlaces de las menciones navegan dentro de la app (sin recargar). Va en la fase de
    // burbuja: si el clic ya lo manejó un <Link>, no se toca. En el editor no navegan.
    const onClick = (event: MouseEvent) => {
      const anchor = mentionOf(event.target);
      if (!anchor) return;
      if (suppressClick.current) {
        suppressClick.current = false;
        event.preventDefault();
        return;
      }
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        anchor.closest("[contenteditable='true']")
      )
        return;
      const href = anchor.getAttribute("href");
      if (!href) return;
      event.preventDefault();
      close();
      router.push(href);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };

    document.addEventListener("pointerover", onOver);
    document.addEventListener("pointerout", onOut);
    document.addEventListener("touchstart", onTouchStart, { passive: true });
    document.addEventListener("touchend", cancelPress);
    document.addEventListener("touchmove", cancelPress, { passive: true });
    document.addEventListener("touchcancel", cancelPress);
    document.addEventListener("contextmenu", onContextMenu);
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, { passive: true });
    return () => {
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("pointerout", onOut);
      document.removeEventListener("touchstart", onTouchStart);
      document.removeEventListener("touchend", cancelPress);
      document.removeEventListener("touchmove", cancelPress);
      document.removeEventListener("touchcancel", cancelPress);
      document.removeEventListener("contextmenu", onContextMenu);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close);
    };
  }, [open, close, router]);

  if (!card || card.path !== pathname) return null;

  // Debajo del enlace si cabe; si no, encima. Sin salirse por los lados.
  const below = card.rect.bottom + CARD_HEIGHT < window.innerHeight;
  const left = Math.max(8, Math.min(card.rect.left, window.innerWidth - CARD_WIDTH - 8));
  const preview = card.preview;

  return (
    <div
      ref={cardRef}
      role="dialog"
      aria-label={preview && preview !== "loading" ? preview.title : es.mentions.previewLoading}
      onPointerEnter={() => window.clearTimeout(hideTimer.current)}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse")
          hideTimer.current = window.setTimeout(close, HIDE_DELAY_MS);
      }}
      className="border-wiki-border bg-wiki-panel rounded-wiki fixed z-50 flex max-w-[calc(100vw-1rem)] flex-col overflow-hidden border shadow-lg"
      style={{
        width: CARD_WIDTH,
        left,
        ...(below
          ? { top: card.rect.bottom + 6 }
          : { bottom: window.innerHeight - card.rect.top + 6 }),
      }}
    >
      {preview === "loading" && (
        <p className="text-wiki-muted p-3 text-sm">{es.mentions.previewLoading}</p>
      )}
      {preview === null && (
        <p className="text-wiki-muted p-3 text-sm">{es.mentions.previewUnavailable}</p>
      )}
      {preview && preview !== "loading" && (
        <>
          {preview.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- URL firmada que caduca
            <img src={preview.imageUrl} alt="" className="h-32 w-full object-cover" />
          )}
          <div className="flex flex-col gap-2 p-3">
            <div>
              <Link
                href={pageHref(worldSlug, preview.id, preview.title)}
                className="font-display text-wiki-accent flex items-center gap-2 text-lg font-bold hover:underline"
              >
                {hasPageIcon(preview.icon) ? (
                  <PageIconView icon={preview.icon} worldSlug={worldSlug} />
                ) : (
                  <FileText size={16} />
                )}
                <span className="min-w-0 truncate">{preview.title}</span>
              </Link>
              {preview.crumbs.length > 0 && (
                <p className="text-wiki-muted truncate text-xs">{crumbsLabel(preview.crumbs)}</p>
              )}
            </div>
            {!preview.knownByActive && (
              <p className="flex items-center gap-1 text-xs text-[var(--vis-unknown)]">
                <AlertTriangle size={12} /> {es.pages.unknownBanner}
              </p>
            )}
            {preview.summary && <p className="line-clamp-4 text-sm">{preview.summary}</p>}
            {preview.properties.length > 0 && (
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
                {preview.properties.map((property) => (
                  <div key={property.label} className="contents">
                    <dt className="text-wiki-muted">{property.label}</dt>
                    <dd className="truncate">{property.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            <Link
              href={pageHref(worldSlug, preview.id, preview.title)}
              className="text-wiki-link self-start text-xs hover:underline"
            >
              {es.mentions.previewOpen} →
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
