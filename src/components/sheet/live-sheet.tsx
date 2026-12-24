"use client";

import { useRouter } from "@/components/panels/panel-context";
import { useEffect, useRef, useState } from "react";
import { getRealtimeClient } from "@/lib/supabase-browser";

let channelSeq = 0;

/** Un aviso así de reciente pudo llegar después de dibujar la página y antes de conectarse. */
const RECENT_MS = 60_000;

/**
 * Escucha los cambios de valor de los bloques de ficha de una página (SHEET-08) y llama a
 * `onChange` cuando llega uno. El aviso no trae datos (sheet_events): quien lo recibe vuelve a
 * pedir la página, y la base de datos le da solo lo que puede ver.
 *
 * Los avisos solo llegan mientras está conectado. Por eso cada vez que se conecta (al abrir, o al volver de un corte)
 * mira cuál fue el último: si se perdió alguno, recarga.
 */
export function useSheetEvents(
  /** Nulo: no escucha (otra pantalla abierta ya lo hace). */
  pageId: string | null,
  onChange: () => void,
  onLive?: (live: boolean) => void,
) {
  // Los avisos llaman a lo último que se pasó, sin volver a suscribirse cada vez que cambia
  const handlers = useRef({ onChange, onLive });
  useEffect(() => {
    handlers.current = { onChange, onLive };
  });
  useEffect(() => {
    if (!pageId) return;
    let stop = false;
    let unsubscribe = () => {};
    // Varios avisos seguidos (p. ej. − − −) se juntan en una sola recarga
    let timer: ReturnType<typeof setTimeout> | undefined;
    const changed = () => {
      clearTimeout(timer);
      timer = setTimeout(() => handlers.current.onChange(), 300);
    };
    // El último aviso que se vio; undefined, todavía no se conectó nunca
    let last: number | undefined;
    void getRealtimeClient().then((supabase) => {
      if (stop) return;
      const catchUp = async () => {
        const { data, error } = await supabase
          .from("sheet_events")
          .select("id, created_at")
          .eq("page_id", pageId)
          .order("id", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (stop || error) return;
        const id = data?.id ?? 0;
        const missed =
          last === undefined
            ? !!data && Date.now() - Date.parse(data.created_at) < RECENT_MS
            : id > last;
        last = Math.max(last ?? 0, id);
        if (missed) changed();
      };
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
          (payload) => {
            const id = Number((payload.new as { id?: unknown }).id);
            if (last !== undefined && id > last) last = id;
            changed();
          },
        )
        // Conectado de verdad cuando la base de datos confirma la suscripción
        .on("system", {}, (message: { extension?: string; status?: string }) => {
          if (message.extension !== "postgres_changes") return;
          handlers.current.onLive?.(message.status === "ok");
          if (message.status === "ok") void catchUp();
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
