"use client";

import { useEffect } from "react";
import { isSheetPart, parsePanelHref, samePanel } from "@/lib/panels/routes";
import { useWorkspace } from "./workspace";

const DRAG = 6; // píxeles: más que eso fue un arrastre, no un clic

/**
 * Dónde se abre un enlace del mundo: el de un panel, en ese panel; el de la lista o la barra, en el activo. Escucha antes
 * que los <Link> y solo interviene cuando hay algo al lado: con un solo panel, navega Next como siempre. Con Ctrl, rueda o
 * «abrir en otra pestaña» no se mete.
 */
export function PanelLinks() {
  const { worldSlug, main, isHome, state, open, openBeside } = useWorkspace();
  const { side, active } = state;

  useEffect(() => {
    let down = { x: 0, y: 0 };
    const onDown = (event: PointerEvent) => {
      down = { x: event.clientX, y: event.clientY };
    };
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
        return;
      const anchor = (event.target as Element | null)?.closest<HTMLAnchorElement>("a[href]");
      if (!anchor || anchor.target || anchor.hasAttribute("download")) return;
      // En el editor y al editar un mapa, los enlaces no navegan; tampoco los que se mantuvieron pulsados o se arrastraron
      if (anchor.closest("[contenteditable='true'], .wiki-map--editing, .wiki-map--fog-painting"))
        return;
      if (anchor.dataset.held || Math.hypot(event.clientX - down.x, event.clientY - down.y) > DRAG)
        return;
      const href = anchor.getAttribute("href") ?? "";
      const resolved = new URL(href, anchor.baseURI);
      if (resolved.origin !== window.location.origin) return;

      const inside = anchor.closest<HTMLElement>("[data-panel]")?.dataset.panel;
      const at = inside === undefined ? active : Number(inside);
      // "?x=1" o "#y" en un panel lateral son relativos a ese panel, no a la barra del navegador
      const base = at > 0 && inside !== undefined ? (side[at - 1] ?? main) : main;
      const target = /^[?#]/.test(href)
        ? `${base.split(href.startsWith("?") ? /[?#]/ : "#")[0]}${href}`
        : `${resolved.pathname}${resolved.search}${resolved.hash}`;
      const route = parsePanelHref(worldSlug, target);
      if (!route || route.kind === "home" || isHome) return;

      // Un objeto o una habilidad va al lado de su ficha, no en su lugar
      if (isSheetPart(route)) {
        event.preventDefault();
        openBeside(target, at);
        return;
      }
      const alreadyAside = side.some((one) => samePanel(worldSlug, one, target));
      if (at === 0 && !alreadyAside) return; // lo hace Next
      event.preventDefault();
      open(target, at);
    };
    window.addEventListener("pointerdown", onDown, { capture: true, passive: true });
    window.addEventListener("click", onClick, { capture: true });
    return () => {
      window.removeEventListener("pointerdown", onDown, { capture: true });
      window.removeEventListener("click", onClick, { capture: true });
    };
  }, [worldSlug, main, isHome, side, active, open, openBeside]);

  return null;
}
