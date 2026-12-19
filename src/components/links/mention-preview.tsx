"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { es } from "@/i18n/es";
import { getPagePreview, type PagePreview } from "@/server/actions/links";
import { PagePreviewCardView } from "@/components/pages/page-preview-card-view";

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
        anchor.dataset.held = "true"; // los paneles tampoco lo siguen (panel-links.tsx)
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
        delete anchor.dataset.held;
        event.preventDefault();
        return;
      }
      if (event.defaultPrevented) close(); // ya lo abrió un panel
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
    window.addEventListener("scroll", close, { passive: true, capture: true }); // cada panel se desplaza solo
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
      window.removeEventListener("scroll", close, { capture: true });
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
      <PagePreviewCardView preview={preview} worldSlug={worldSlug} />
    </div>
  );
}
