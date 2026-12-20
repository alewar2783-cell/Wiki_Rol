"use client";

import { XIcon } from "@/components/icons/x";
import Link from "next/link";
import { useRouter } from "@/components/panels/panel-context";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { PagePreviewCardView } from "@/components/pages/page-preview-card-view";
import { es } from "@/i18n/es";
import type { GraphNode } from "@/lib/graph/types";
import { pageHref } from "@/lib/page-path";
import { getPagePreview, type PagePreview } from "@/server/actions/links";

// La vista previa de los nodos del grafo (F10a). En escritorio, el ratón sobre un nodo abre (con retraso)
// una tarjeta junto a él y el clic abre la página. En una pantalla táctil, el toque abre una tarjeta fija
// abajo con el botón «Abrir página». Las dos partes de vista no usan hooks (se prueban con
// `renderToStaticMarkup`); el hook `useGraphPreview` junta el estado.

const SHOW_DELAY_MS = 350; // pasar el ratón de largo por un nodo no abre nada
const CARD_WIDTH = 320;
const CARD_HEIGHT = 280; // aproximado, para decidir si cabe
const NODE_GAP = 28; // separación entre el centro del nodo y la tarjeta
const EDGE_MARGIN = 8;

type Preview = PagePreview | null | "loading";

/** Dónde va la tarjeta de hover: a la derecha del nodo si cabe, si no a la izquierda; sin salirse de la ventana. */
export function hoverCardPosition(
  point: { x: number; y: number },
  viewport: { width: number; height: number },
): { left: number; top: number } {
  const fitsRight = point.x + NODE_GAP + CARD_WIDTH + EDGE_MARGIN <= viewport.width;
  const left = fitsRight
    ? point.x + NODE_GAP
    : Math.max(EDGE_MARGIN, point.x - NODE_GAP - CARD_WIDTH);
  const maxTop = Math.max(EDGE_MARGIN, viewport.height - CARD_HEIGHT - EDGE_MARGIN);
  const top = Math.min(Math.max(point.y - 24, EDGE_MARGIN), maxTop);
  return { left, top };
}

/** La tarjeta de hover (ratón): no recibe el puntero, así que nunca roba el `mouseout` del nodo. */
export function GraphHoverCardView({
  preview,
  worldSlug,
  position,
}: {
  preview: Preview;
  worldSlug: string;
  position: { left: number; top: number };
}) {
  return (
    <div
      role="tooltip"
      className="border-wiki-border bg-wiki-panel rounded-wiki pointer-events-none fixed z-50 flex max-w-[calc(100vw-1rem)] flex-col overflow-hidden border shadow-lg"
      style={{ width: CARD_WIDTH, left: position.left, top: position.top }}
    >
      <PagePreviewCardView preview={preview} worldSlug={worldSlug} />
    </div>
  );
}

/** La tarjeta del toque (celular): fija abajo, con «Abrir página» y un botón para cerrarla. */
export function GraphTouchCardView({
  preview,
  worldSlug,
  pageId,
  title,
  onClose,
}: {
  preview: Preview;
  worldSlug: string;
  pageId: string;
  title: string;
  onClose(): void;
}) {
  return (
    <div
      role="dialog"
      aria-label={es.graph.cardLabel}
      className="border-wiki-border bg-wiki-panel rounded-wiki fixed inset-x-2 bottom-20 z-50 mx-auto flex max-h-[60vh] max-w-md flex-col overflow-y-auto border shadow-lg"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label={es.graph.closeCard}
        className="text-wiki-muted hover:text-wiki-accent absolute top-1 right-1 z-10 rounded-full p-2"
      >
        <XIcon size={16} aria-hidden />
      </button>
      <PagePreviewCardView preview={preview} worldSlug={worldSlug} />
      <div className="border-wiki-border border-t p-3">
        <Link
          href={pageHref(worldSlug, pageId, title)}
          className="bg-wiki-accent text-wiki-bg rounded-wiki inline-block px-3 py-2 text-sm font-bold"
        >
          {es.graph.openPage}
        </Link>
      </div>
    </div>
  );
}

type Hover = { id: string; x: number; y: number; preview: Preview };
type TouchCard = { id: string; preview: Preview };

/**
 * El estado de las tarjetas del grafo. `onHover`/`onSelect` se le pasan al lienzo (que los lee siempre en su
 * última versión, así que no hace falta que tengan identidad estable). `layer` es lo que hay que dibujar.
 * `nodes` solo sirve para saber el título de un nodo al abrir su página.
 */
export function useGraphPreview(worldSlug: string, nodes: GraphNode[]) {
  const router = useRouter();
  const [hover, setHover] = useState<Hover | null>(null);
  const [touchCard, setTouchCard] = useState<TouchCard | null>(null);
  const showTimer = useRef<number | undefined>(undefined);
  const hoverId = useRef<string | null>(null);
  const cardId = useRef<string | null>(null);
  const cache = useRef(new Map<string, Promise<PagePreview | null>>());
  const nodesRef = useRef(nodes);
  useEffect(() => {
    nodesRef.current = nodes;
  });
  // Llegó otro grafo (p. ej. cambió «Ver como…»): lo cargado antes pudo ser de otra persona
  useEffect(() => {
    cache.current.clear();
  }, [nodes]);

  const fetchPreview = useCallback(
    (pageId: string) => {
      let request = cache.current.get(pageId);
      if (!request) {
        const pending = getPagePreview(worldSlug, pageId)
          .catch(() => null)
          .then((preview) => {
            // Un fallo no se recuerda: la próxima vez se vuelve a intentar
            if (preview === null && cache.current.get(pageId) === pending)
              cache.current.delete(pageId);
            return preview;
          });
        request = pending;
        cache.current.set(pageId, request);
      }
      return request;
    },
    [worldSlug],
  );

  const closeHover = useCallback(() => {
    window.clearTimeout(showTimer.current);
    hoverId.current = null;
    setHover(null);
  }, []);

  const closeCard = useCallback(() => {
    cardId.current = null;
    setTouchCard(null);
  }, []);

  const onHover = useCallback(
    (node: { id: string; x: number; y: number } | null) => {
      window.clearTimeout(showTimer.current);
      if (!node) {
        closeHover();
        return;
      }
      showTimer.current = window.setTimeout(() => {
        hoverId.current = node.id;
        setHover({ ...node, preview: "loading" });
        void fetchPreview(node.id).then((preview) => {
          if (hoverId.current === node.id) {
            setHover((current) =>
              current && current.id === node.id ? { ...current, preview } : current,
            );
          }
        });
      }, SHOW_DELAY_MS);
    },
    [closeHover, fetchPreview],
  );

  const onSelect = useCallback(
    (node: { id: string; touch: boolean }) => {
      closeHover();
      if (!node.touch) {
        const title = nodesRef.current.find((current) => current.id === node.id)?.title;
        router.push(pageHref(worldSlug, node.id, title));
        return;
      }
      cardId.current = node.id;
      setTouchCard({ id: node.id, preview: "loading" });
      void fetchPreview(node.id).then((preview) => {
        if (cardId.current === node.id) {
          setTouchCard((current) =>
            current && current.id === node.id ? { ...current, preview } : current,
          );
        }
      });
    },
    [closeHover, fetchPreview, router, worldSlug],
  );

  // Escape cierra las tarjetas; al desmontar se cancela el retraso pendiente
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      closeHover();
      closeCard();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(showTimer.current);
    };
  }, [closeHover, closeCard]);

  /** Olvida lo cargado (al volver el foco: un título o un resumen pudo cambiar). */
  const clearCache = useCallback(() => cache.current.clear(), []);

  const touchNode = touchCard ? nodes.find((node) => node.id === touchCard.id) : null;
  const layer: ReactNode = (
    <>
      {hover && (
        <GraphHoverCardView
          preview={hover.preview}
          worldSlug={worldSlug}
          position={hoverCardPosition(hover, {
            width: window.innerWidth,
            height: window.innerHeight,
          })}
        />
      )}
      {touchCard && (
        <GraphTouchCardView
          preview={touchCard.preview}
          worldSlug={worldSlug}
          pageId={touchCard.id}
          title={touchNode?.title ?? ""}
          onClose={closeCard}
        />
      )}
    </>
  );

  return { onHover, onSelect, layer, clearCache };
}
