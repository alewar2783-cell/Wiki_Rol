"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getRealtimeClient } from "@/lib/supabase-browser";
import { fetchFog } from "@/server/actions/map-fog";
import type { FogData, FogViewer } from "@/server/queries/map-fog";
import {
  acceptResponse,
  type FogRender,
  fogHiddenAlpha,
  fogToMask,
  mergeInitial,
  nextView,
} from "./fog-state";

// F9b (niebla de guerra): la niebla de un mapa puesta al día en tiempo real. El aviso
// (`map_fog_events`, un INSERT por cada cambio) no trae datos: ante cada uno se vuelve a pedir la
// niebla al servidor, que da solo lo que quien mira puede ver. Mismo patrón que el registro de dados.

// Cada suscripción lleva su propio nombre de canal: `supabase.channel(nombre)` devuelve el canal que ya
// existe con ese nombre, así que dos bloques del mismo mapa en una página (o un canal que todavía se
// está cerrando al volver a mostrarse la pantalla) compartirían objeto y se pisarían.
let channelSeq = 0;

type Args = {
  worldSlug: string;
  mapId: string;
  /** Lo que dibujó el servidor; cuando llega uno nuevo (p. ej. tras `router.refresh()`) se mezcla con el estado (ver `mergeInitial`). */
  initial: FogViewer;
  enabled?: boolean;
};

export function useFogLive({ worldSlug, mapId, initial, enabled = true }: Args): {
  view: FogViewer;
  reload: () => Promise<void>;
} {
  const [view, setView] = useState(initial);
  const [seenInitial, setSeenInitial] = useState(initial);
  if (seenInitial !== initial) {
    setSeenInitial(initial);
    // Un `initial` fallido no borra lo que ya se ve, y uno más viejo no pisa lo que llegó en directo
    setView(mergeInitial(view, initial));
  }

  const latestRequest = useRef(0);

  const reload = useCallback(async () => {
    latestRequest.current += 1;
    const request = latestRequest.current;
    let next: FogViewer | "error";
    try {
      next = await fetchFog(worldSlug, mapId);
    } catch {
      next = "error";
    }
    // Fuera de orden: ya se pidió otra después, que es la que vale
    if (!acceptResponse(latestRequest.current, request)) return;
    setView((current) => nextView(current, next));
  }, [worldSlug, mapId]);

  // Una respuesta que sale ya no puede pisar lo que acaba de llegar del servidor con la página. Y si
  // el servidor no pudo leer la niebla (`failed`) se pide otra vez, una sola vez por cada `initial`
  // fallido: si la reconsulta también falla se conserva lo que había y solo reintentan los avisos, el
  // foco y la reconexión (el efecto no depende de `view`, así que no hay bucle).
  useEffect(() => {
    latestRequest.current += 1;
    if (initial.failed === true) void reload();
  }, [initial, reload]);

  // Para refrescar cuando el canal vuelve tras una caída o la pantalla se vuelve a mostrar, y no en la
  // primera conexión (que ya viene con el estado del servidor)
  const everSubscribed = useRef(false);

  useEffect(() => {
    if (!enabled) return;
    let stop = false;
    let unsubscribe = () => {};

    // Lo que se perdió mientras la pestaña estaba escondida o sin foco
    const onVisible = () => {
      if (document.visibilityState === "visible") void reload();
    };
    const onFocus = () => void reload();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);

    void getRealtimeClient().then((supabase) => {
      if (stop) return;
      channelSeq += 1;
      const channel = supabase
        .channel(`fog:${mapId}:${channelSeq}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "map_fog_events",
            filter: `map_id=eq.${mapId}`,
          },
          () => void reload(),
        )
        .subscribe((status) => {
          if (status !== "SUBSCRIBED") return;
          // Reconexión (o pantalla que vuelve a verse): pudo perderse algún aviso mientras tanto
          if (everSubscribed.current) void reload();
          everSubscribed.current = true;
        });
      unsubscribe = () => void supabase.removeChannel(channel);
    });

    return () => {
      stop = true;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
      unsubscribe();
    };
  }, [mapId, enabled, reload]);

  return { view, reload };
}

/**
 * Lo que el visor necesita para dibujar la niebla (`undefined` si no hay niebla). La máscara se lee una
 * sola vez por niebla nueva. `asPlayer`: el GM mira como la vería un jugador (opaca).
 */
export function useFogRender(fog: FogData | null, asPlayer = false): FogRender | undefined {
  const mask = useMemo(() => fogToMask(fog), [fog]);
  const mode = fog?.mode;
  return useMemo(
    () => (mode ? { mask, alpha: fogHiddenAlpha(mode, asPlayer) } : undefined),
    [mask, mode, asPlayer],
  );
}
