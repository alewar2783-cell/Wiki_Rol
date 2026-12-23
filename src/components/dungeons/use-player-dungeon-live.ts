"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { acceptResponse } from "@/components/maps/fog-state";
import { coalesce } from "@/lib/dungeons/coalesce";
import {
  applyRead,
  floorToRequest,
  type LiveState,
  liveStart,
  shouldReload,
} from "@/lib/dungeons/player-live";
import type { PlayerDungeon } from "@/lib/dungeons/player-types";
import { getRealtimeClient } from "@/lib/supabase-browser";
import { fetchPlayerDungeon } from "@/server/actions/dungeon-player";

// La vista de jugadores en tiempo real (mazmorras, etapa 3). El aviso (`dungeon_events`, un INSERT por cada cambio del
// GM) no trae datos: ante cada uno se vuelve a pedir la vista al servidor, que da solo lo que la partida puede ver.
// Los avisos seguidos se juntan en una sola lectura («Revelar piso» manda uno por sala). Si el grupo cambia de piso, la
// pantalla lo sigue; el piso que alguien eligió a mano se queda hasta el próximo cambio del grupo.
// También se vuelve a pedir al recuperar el foco y al reconectar. Si la lectura falla se CONSERVA lo que se veía y
// `stale` pasa a `true` (la pantalla avisa «Sin conexión, mostrando lo último»). Mismo patrón que `useFogLive`.

// Cada suscripción lleva su propio nombre de canal (ver `use-fog-live.ts`): `supabase.channel(nombre)` devuelve el
// canal que ya existe con ese nombre, y dos montajes seguidos compartirían objeto y se pisarían.
let channelSeq = 0;

/** Cuánto se espera a que lleguen los avisos de un mismo cambio antes de leer. */
const GATHER_MS = 200;

type Args = {
  worldSlug: string;
  dungeonId: string;
  /** La partida desde la que se mira (solo para filtrar los avisos; la lectura la vuelve a resolver el servidor). */
  playthroughId: string;
  /** Lo que dibujó el servidor; cuando llega uno nuevo (otra navegación) reemplaza lo que se ve. */
  initial: PlayerDungeon;
  /** En qué piso está el grupo según el servidor (`null` = no se lo ve; `undefined` = no se sabe). */
  initialPartyFloorId?: string | null | undefined;
  enabled?: boolean;
};

export type PlayerDungeonLive = {
  /** Lo que se ve ahora; `null` = el GM volvió a ocultar todo (no hay nada que mostrar). */
  data: PlayerDungeon | null;
  /** La última lectura falló: se muestra lo último que se supo. */
  stale: boolean;
  /** Cambia de piso (vuelve a pedir ese piso; a partir de ahí los avisos siguen ese piso). */
  selectFloor: (floorId: string) => Promise<void>;
  reload: () => Promise<void>;
};

export function usePlayerDungeonLive({
  worldSlug,
  dungeonId,
  playthroughId,
  initial,
  initialPartyFloorId,
  enabled = true,
}: Args): PlayerDungeonLive {
  const [state, setState] = useState<LiveState>(() => liveStart(initial));
  const [seenInitial, setSeenInitial] = useState(initial);
  if (seenInitial !== initial) {
    setSeenInitial(initial);
    setState(liveStart(initial));
  }

  // Lo más reciente, para que `reload` (estable) no dependa del estado
  const shown = useRef<PlayerDungeon | null>(state.data);
  useEffect(() => {
    shown.current = state.data;
  }, [state.data]);
  const chosenFloor = useRef<string | null>(null);
  const latestRequest = useRef(0);
  const partyFloor = useRef(initialPartyFloorId);

  const read = useCallback(
    async (floorId: string | null) => {
      latestRequest.current += 1;
      const request = latestRequest.current;
      let outcome: Awaited<ReturnType<typeof fetchPlayerDungeon>> | "error";
      try {
        outcome = await fetchPlayerDungeon({
          worldSlug,
          dungeonId,
          floorId,
          lastPartyFloorId: partyFloor.current,
        });
      } catch {
        outcome = "error";
      }
      // Fuera de orden: ya se pidió otra después, que es la que vale
      if (!acceptResponse(latestRequest.current, request)) return;
      // El servidor puede haber cambiado de piso (el pedido ya no tenía nada visible): se sigue el suyo
      if (outcome !== "error" && outcome.status === "ok") {
        chosenFloor.current = outcome.data.floorId;
        // Si el grupo deja de verse se recuerda dónde estaba: que reaparezca en el mismo piso no es un cambio
        partyFloor.current = outcome.partyFloorId ?? partyFloor.current ?? null;
      }
      setState((current) => applyRead(current, outcome));
    },
    [worldSlug, dungeonId],
  );

  const reload = useCallback(
    () => read(floorToRequest(chosenFloor.current, shown.current)),
    [read],
  );

  const selectFloor = useCallback(
    (floorId: string) => {
      chosenFloor.current = floorId;
      return read(floorId);
    },
    [read],
  );

  // Una respuesta que sale ya no puede pisar lo que acaba de llegar del servidor con la página
  useEffect(() => {
    latestRequest.current += 1;
    chosenFloor.current = null;
    partyFloor.current = initialPartyFloorId;
  }, [initial, initialPartyFloorId]);

  // Para refrescar cuando el canal vuelve tras una caída, y no en la primera conexión (que ya viene con el estado
  // del servidor)
  const everSubscribed = useRef(false);

  useEffect(() => {
    if (!enabled) return;
    let stop = false;
    let unsubscribe = () => {};
    const gathered = coalesce(reload, GATHER_MS);

    // Lo que se perdió mientras la pestaña estaba escondida, sin foco o sin red
    const onVisible = () => {
      if (document.visibilityState === "visible") gathered.ask();
    };
    const onFocus = () => gathered.ask();
    const onOnline = () => gathered.ask();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onOnline);

    void getRealtimeClient().then((supabase) => {
      if (stop) return;
      channelSeq += 1;
      const channel = supabase
        .channel(`dungeon:${dungeonId}:${channelSeq}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "dungeon_events",
            filter: `playthrough_id=eq.${playthroughId}`,
          },
          (payload) => {
            if (
              shouldReload((payload.new as { dungeon_id?: unknown } | null)?.dungeon_id, dungeonId)
            ) {
              gathered.ask();
            }
          },
        )
        .subscribe((status) => {
          if (status !== "SUBSCRIBED") return;
          // Reconexión (o pantalla que vuelve a verse): pudo perderse algún aviso mientras tanto
          if (everSubscribed.current) gathered.ask();
          everSubscribed.current = true;
        });
      unsubscribe = () => void supabase.removeChannel(channel);
    });

    return () => {
      stop = true;
      gathered.stop();
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onOnline);
      unsubscribe();
    };
  }, [dungeonId, playthroughId, enabled, reload]);

  return { data: state.data, stale: state.stale, selectFloor, reload };
}
