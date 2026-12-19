"use client";

import { useEffect } from "react";
import { useIsSidePanel } from "@/components/panels/panel-context";

// Al abrir una página por un enlace que solo trae el id (/p/f5270756, o el id completo de antes),
// la barra de direcciones pasa a la versión legible (/p/la-cueva-de-lyra-f5270756) sin recargar.
//
// Solo cambia la BARRA: se pasa `window.history.state` tal cual (con la marca `__NA` de Next) para que el router
// no adopte la dirección nueva. Si la adoptara, la siguiente server action o `refresh()` pediría una dirección con
// otro parámetro `[pageId]`, Next la tomaría por otra página y volvería a montarla entera (paneles plegados,
// formularios vacíos). El router, a cambio, reescribe su dirección cada vez que se actualiza: por eso el efecto
// no lleva dependencias y corrige la barra tras cada render.
export function CanonicalPagePath({ href }: { href: string }) {
  const aside = useIsSidePanel(); // un panel lateral no es lo que dice la barra de direcciones
  useEffect(() => {
    if (aside) return;
    // Un instante después: al montar, el router de Next vuelve a escribir su propia dirección
    // justo después de los efectos de la página, y taparía este cambio
    const timer = window.setTimeout(() => {
      if (window.location.pathname === href) return;
      window.history.replaceState(
        window.history.state,
        "",
        `${href}${window.location.search}${window.location.hash}`,
      );
    }, 0);
    return () => window.clearTimeout(timer);
  });
  return null;
}
