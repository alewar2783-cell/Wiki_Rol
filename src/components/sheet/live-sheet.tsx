"use client";

import { useRouter } from "@/components/panels/panel-context";
import { useEffect, useRef, useState } from "react";
import { getRealtimeClient } from "@/lib/supabase-browser";

let channelSeq = 0;

/**
 * Escucha los cambios de valor de los bloques de ficha de una página (SHEET-08) y llama a
 * `onChange` cuando llega uno. El aviso no trae datos (sheet_events): quien lo recibe vuelve a
 * pedir la página, y la base de datos le da solo lo que puede ver.
 */
export function useSheetEvents(
  pageId: string,
  onChange: () => void,
  onLive?: (live: boolean) => void,
) {
  // Los avisos llaman a lo último que se pasó, sin volver a suscribirse cada vez que cambia
  const handlers = useRef({ onChange, onLive });
  useEffect(() => {
    handlers.current = { onChange, onLive };
  });
  useEffect(() => {
    let stop = false;
    let unsubscribe = () => {};
    // Varios avisos seguidos (p. ej. − − −) se juntan en una sola recarga
    let timer: ReturnType<typeof setTimeout> | undefined;
    void getRealtimeClient().then((supabase) => {
      if (stop) return;
      // Un nombre propio por suscripción: el cliente devuelve el canal que ya existe si se repite el
      // nombre, y a uno ya suscrito no se le pueden agregar escuchas (pasaba al volver a montar)
      const channel = supabase
        .channel(`sheet:${pageId}:${++channelSeq}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "sheet_events",
            filter: `page_id=eq.${pageId}`,
          },
          () => {
            clearTimeout(timer);
            timer = setTimeout(() => handlers.current.onChange(), 300);
          },
        )
        // Conectado de verdad cuando la base de datos confirma la suscripción
        .on("system", {}, (message: { extension?: string; status?: string }) => {
          if (message.extension === "postgres_changes")
            handlers.current.onLive?.(message.status === "ok");
        })
        .subscribe((status) => {
          if (status !== "SUBSCRIBED") handlers.current.onLive?.(false);
        });
      unsubscribe = () => void supabase.removeChannel(channel);
    });
    return () => {
      stop = true;
      clearTimeout(timer);
      unsubscribe();
    };
  }, [pageId]);
}

/** En la página de un jugador (o del GM "viendo como"): vuelve a dibujarla cuando cambia un valor. */
export function LiveSheet({ pageId }: { pageId: string }) {
  const router = useRouter();
  const [live, setLive] = useState(false);
  useSheetEvents(pageId, router.refresh, setLive);
  // Marca invisible: los tests esperan a que el aviso esté conectado antes de cambiar nada
  return <span hidden data-live-sheet={live ? "on" : "off"} />;
}
