"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { esLiveCombat } from "@/i18n/live-combat";
import type { PlayerInput } from "@/lib/live-combat/inputs";
import { getRealtimeClient } from "@/lib/supabase-browser";
import { fetchPlayerCombat, sendCombatInput } from "@/server/actions/live-combat";
import type { PlayerCombat } from "@/server/queries/live-combat";

// Lo que ve un jugador, en vivo. El aviso solo dice «cambió tu fila»: lo que se muestra se vuelve a pedir al servidor.
// Si la lectura falla se conserva lo último y la pantalla lo dice.

let channelSeq = 0;

export function usePlayerCombat({
  worldSlug,
  participationId,
  initial,
}: {
  worldSlug: string;
  participationId: string;
  initial: PlayerCombat;
}) {
  const [data, setData] = useState(initial);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const last = useRef(0);

  const reload = useCallback(async () => {
    last.current += 1;
    const mine = last.current;
    const fresh = await fetchPlayerCombat(worldSlug).catch(() => null);
    if (mine !== last.current) return; // ya se pidió otra después
    setStale(fresh === null);
    if (fresh) setData(fresh);
  }, [worldSlug]);

  /** Devuelve si salió. */
  const send = useCallback(
    async (input: PlayerInput): Promise<boolean> => {
      setSending(true);
      setError(null);
      const sent = await sendCombatInput({ worldSlug, input }).catch(() => null);
      setSending(false);
      if (!sent?.ok) {
        setError(sent?.error ?? esLiveCombat.errors.send);
        return false;
      }
      await reload();
      return true;
    },
    [reload, worldSlug],
  );

  useEffect(() => {
    let stop = false;
    let unsubscribe = () => {};
    const run = () => {
      if (document.visibilityState === "visible") void reload();
    };
    window.addEventListener("focus", run);
    window.addEventListener("online", run);
    document.addEventListener("visibilitychange", run);
    void getRealtimeClient().then((supabase) => {
      if (stop) return;
      channelSeq += 1;
      const channel = supabase
        .channel(`live-combat:${participationId}:${channelSeq}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "live_combat_views",
            filter: `participation_id=eq.${participationId}`,
          },
          () => void reload(),
        )
        .subscribe((status) => {
          if (status === "SUBSCRIBED") void reload();
        });
      unsubscribe = () => void supabase.removeChannel(channel);
    });
    return () => {
      stop = true;
      window.removeEventListener("focus", run);
      window.removeEventListener("online", run);
      document.removeEventListener("visibilitychange", run);
      unsubscribe();
    };
  }, [participationId, reload]);

  // Mientras espera al GM: si el aviso se perdió, no queda «Enviado» para siempre
  const waiting = data.waiting.length > 0;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => void reload(), 4000);
    return () => clearInterval(timer);
  }, [waiting, reload]);

  return { data, stale, error, sending, send };
}
