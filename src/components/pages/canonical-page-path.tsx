"use client";

import { useEffect } from "react";

// Al abrir una página por un enlace que solo trae el id (/p/f5270756, o el id completo de antes),
// la barra de direcciones pasa a la versión legible (/p/la-cueva-de-lyra-f5270756) sin recargar.
export function CanonicalPagePath({ href }: { href: string }) {
  useEffect(() => {
    // Un instante después: al montar, el router de Next vuelve a escribir su propia dirección
    // justo después de los efectos de la página, y taparía este cambio
    const timer = window.setTimeout(() => {
      if (window.location.pathname === href) return;
      window.history.replaceState(
        null,
        "",
        `${href}${window.location.search}${window.location.hash}`,
      );
    }, 0);
    return () => window.clearTimeout(timer);
  }, [href]);
  return null;
}
