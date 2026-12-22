"use client";

import { useEffect } from "react";
import { getRealtimeClient } from "@/lib/supabase-browser";

let channelSeq = 0;

/** Avisa cuando cambia una fila (y al volver a la pestaña o recuperar la conexión). Los datos se piden aparte. */
export function useLiveRow(table: string, column: string, id: string, reload: () => void) {
  useEffect(() => {
    let stop = false;
    let unsubscribe = () => {};
    const run = () => {
      if (document.visibilityState === "visible") reload();
    };
    window.addEventListener("focus", run);
    window.addEventListener("online", run);
    document.addEventListener("visibilitychange", run);
    void getRealtimeClient().then((supabase) => {
      if (stop) return;
      channelSeq += 1;
      const channel = supabase
        .channel(`${table}:${id}:${channelSeq}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table, filter: `${column}=eq.${id}` },
          reload,
        )
        .subscribe((status) => {
          if (status === "SUBSCRIBED") reload();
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
  }, [table, column, id, reload]);
}
