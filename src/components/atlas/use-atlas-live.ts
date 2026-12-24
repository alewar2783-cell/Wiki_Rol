"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { coalesce } from "@/lib/dungeons/coalesce";
import { getRealtimeClient } from "@/lib/supabase-browser";

// El atlas de los jugadores, al día mientras el GM descubre. El aviso (`atlas_events`) no trae datos y le llega solo a
// quien le cambió algo: se vuelve a pedir la pantalla, y la base manda lo que esa persona ve. Si ya no ve el mapa, la
// página dice que no existe. También se pide al volver a la pestaña y al reconectar.

// Cada suscripción lleva su propio nombre de canal (ver `use-fog-live.ts`)
let channelSeq = 0;
/** Descubrir una ciudad son dos avisos seguidos (el lugar y su mapa): se juntan en una sola lectura. */
const GATHER_MS = 400;

export function useAtlasLive(worldId: string, enabled: boolean) {
  const router = useRouter();
  const everSubscribed = useRef(false);

  useEffect(() => {
    if (!enabled) return;
    let stop = false;
    let unsubscribe = () => {};
    const gathered = coalesce(async () => router.refresh(), GATHER_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") gathered.ask();
    };
    const onOnline = () => gathered.ask();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);

    void getRealtimeClient().then((supabase) => {
      if (stop) return;
      channelSeq += 1;
      const channel = supabase
        .channel(`atlas:${worldId}:${channelSeq}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "atlas_events",
            filter: `world_id=eq.${worldId}`,
          },
          () => gathered.ask(),
        )
        .subscribe((status) => {
          if (status !== "SUBSCRIBED") return;
          // Reconexión: pudo perderse algún aviso mientras tanto
          if (everSubscribed.current) gathered.ask();
          everSubscribed.current = true;
        });
      unsubscribe = () => void supabase.removeChannel(channel);
    });

    return () => {
      stop = true;
      gathered.stop();
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      unsubscribe();
    };
  }, [worldId, enabled, router]);
}
