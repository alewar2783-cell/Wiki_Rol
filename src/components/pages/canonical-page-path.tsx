"use client";

import { useParams, usePathname } from "next/navigation";
import { useEffect } from "react";
import { useIsSidePanel } from "@/components/panels/panel-context";

// La barra muestra la dirección legible de una página o de una ficha (/fichas/los-lobos/lyra) sin recargar, aunque se haya
// abierto por su código.
//
// Solo cambia la BARRA: se pasa `window.history.state` tal cual (con la marca `__NA` de Next) para que el router
// no adopte la dirección nueva. Si la adoptara, la siguiente server action o `refresh()` pediría una dirección con
// otro parámetro `[pageId]`, Next la tomaría por otra página y volvería a montarla entera (paneles plegados,
// formularios vacíos). El router, a cambio, reescribe su dirección cada vez que se actualiza: por eso el efecto
// no lleva dependencias y corrige la barra tras cada render.
//
// Con «Atrás» el router sí toma lo que dice la barra. Ahí se le devuelve la dirección con la que se abrió la pantalla: un
// `replaceState` sin la marca de Next cambia su dirección sin pedir nada al servidor.

/** La página del centro, la de la barra. */
let shown: { id: string; code: string } | null = null;

/**
 * Antes de cambiarle el título o el ámbito a una página: deja en la barra su dirección con código, que no cambia. La linda
 * deja de existir apenas se guarda, y recargar antes de que llegue la nueva daría «no encontrada». Cuando la pantalla se
 * actualiza, la barra vuelve a mostrar la linda. Si la página de la barra es otra, no hace nada.
 */
export function holdPageCode(pageId: string): void {
  if (shown?.id !== pageId) return;
  const tail = `${window.location.search}${window.location.hash}`;
  window.history.replaceState(window.history.state, "", `${shown.code}${tail}`);
}

export function CanonicalPagePath({
  href,
  page,
}: {
  href: string;
  /** Solo en una página: su id y su dirección con código, para `holdPageCode`. */
  page?: { id: string; code: string };
}) {
  const aside = useIsSidePanel(); // un panel lateral no es lo que dice la barra de direcciones
  const pathname = usePathname();
  const params = useParams<{ pageId?: string; sheetId?: string }>();
  const segment = params.pageId ?? params.sheetId;
  // "/w/eldoria/fichas/los-lobos/lyra" → "/w/eldoria/fichas/<lo que se abrió>"
  const opened = segment ? [...href.split("/").slice(0, 4), segment].join("/") : null;
  const [id, code] = [page?.id, page?.code];
  useEffect(() => {
    if (aside || !id || !code) return;
    const mine = { id, code };
    shown = mine;
    return () => {
      if (shown === mine) shown = null;
    };
  }, [aside, id, code]);
  useEffect(() => {
    if (aside) return;
    // Un instante después: al montar, el router de Next vuelve a escribir su propia dirección
    // justo después de los efectos de la página, y taparía este cambio
    const timer = window.setTimeout(() => {
      const tail = `${window.location.search}${window.location.hash}`;
      if (opened && opened !== href && pathname === href) {
        window.history.replaceState(null, "", `${opened}${tail}`);
        return; // al cambiar la dirección del router esto corre de nuevo y arregla la barra
      }
      if (window.location.pathname === href) return;
      window.history.replaceState(window.history.state, "", `${href}${tail}`);
    }, 0);
    return () => window.clearTimeout(timer);
  });
  return null;
}
