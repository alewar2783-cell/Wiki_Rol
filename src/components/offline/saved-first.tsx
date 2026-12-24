"use client";

import { type ReactNode, useEffect, useState } from "react";
import { useOptionalWorkspace } from "@/components/panels/workspace";
import { loadQuick } from "@/lib/offline/load";

/**
 * Lo que se ve mientras llega una página: si está guardada en este dispositivo, su copia al instante; si no, el aviso de
 * siempre. Con «Ver como…» no se usa: la copia es lo que ve el GM. `href`: la de un panel lateral; sin ella, la de la barra.
 */
export function SavedFirst({ href, children }: { href?: string; children: ReactNode }) {
  const account = useOptionalWorkspace()?.savedFor ?? null;
  const [copy, setCopy] = useState<ReactNode>(null);
  useEffect(() => {
    if (!account) return;
    let gone = false;
    loadQuick()
      .then((quick) => quick?.quickView(account, href ?? window.location.pathname))
      .then(
        (view) => {
          if (!gone && view) setCopy(view);
        },
        () => {}, // sin lo guardado se espera la página, como siempre
      );
    return () => {
      gone = true;
    };
  }, [account, href]);
  return copy ?? children;
}
