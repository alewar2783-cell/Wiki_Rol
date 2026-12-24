"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLatest } from "./parts";
import { esLiveCombat } from "@/i18n/live-combat";
import { type FighterInput, makeFighter, startFight } from "@/lib/live-combat/fight";
import { applyInput } from "@/lib/live-combat/inputs";
import { same } from "@/lib/live-combat/same";
import { takeFromSheets } from "@/lib/live-combat/sync";
import type { Fight, FightOrigin } from "@/lib/live-combat/types";
import { getRealtimeClient } from "@/lib/supabase-browser";
import {
  closeCombat,
  refreshCombat,
  saveCombat,
  startCombat,
  undoCombat,
} from "@/server/actions/live-combat";
import type { CombatRead } from "@/server/queries/live-combat";

// La pelea en la pantalla del GM. Cada cambio se ve al instante y se guarda detrás, de a uno y en orden. Si falla la red
// no se pierde nada: queda en la fila y se reintenta. Si otra pestaña guardó antes, vale lo de la base.

type Pending = { fight: Fight; undo: string | null; consumed: string[] };
export type Commit = (
  undo: string | null,
  change: (fight: Fight) => void,
  consumed?: string[],
) => void;

const t = esLiveCombat;
const RETRY_MS = 4000;
/** Por si se perdió un aviso o alguien cambió su vida desde la ficha. */
const LOOK_MS = 20_000;
let channelSeq = 0;

export function useLiveCombat({
  worldSlug,
  playthroughId,
  initial,
}: {
  worldSlug: string;
  playthroughId: string;
  initial: CombatRead | null;
}) {
  const [combat, setCombat] = useState(initial);
  const [unsaved, setUnsaved] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const live = useRef(initial);
  const queue = useRef<Pending[]>([]);
  const running = useRef<Promise<void> | null>(null);
  /** Sube con cada cambio de acá: una lectura que salió antes ya no vale. */
  const changes = useRef(0);
  const applied = useRef(new Set<string>());

  const show = useCallback((next: CombatRead | null) => {
    live.current = next;
    setCombat(next);
  }, []);

  const read = useCallback(
    () => refreshCombat({ worldSlug, playthroughId }).catch(() => null),
    [worldSlug, playthroughId],
  );

  const flush = useCallback((): Promise<void> => {
    if (running.current) return running.current;
    // Con algo en la fila siempre espera al servidor: `running` queda puesto antes de llegar al final
    if (queue.current.length === 0 || !live.current) return Promise.resolve();
    const work = (async () => {
      while (queue.current.length > 0) {
        const head = queue.current[0]!;
        const now = live.current;
        if (!now) break;
        const saved = await saveCombat({
          worldSlug,
          id: now.id,
          version: now.version,
          ...head,
        }).catch(() => null);
        if (!saved?.ok) {
          if (saved) setNotice(saved.error);
          setUnsaved(true);
          break;
        }
        let version = saved.version;
        if (version === null) {
          // Otra pestaña guardó antes… o el guardado sí llegó y se perdió la respuesta
          const fresh = await read();
          if (!fresh?.ok) {
            setUnsaved(true);
            break;
          }
          if (fresh.combat?.id === now.id && same(fresh.combat.fight, head.fight)) {
            version = fresh.combat.version;
          } else {
            queue.current = [];
            changes.current += 1;
            show(fresh.combat);
            setNotice(t.sync.reloaded);
            break;
          }
        }
        queue.current.shift();
        setUnsaved(false);
        if (live.current) live.current = { ...live.current, version };
      }
      running.current = null;
    })();
    running.current = work;
    return work;
  }, [worldSlug, read, show]);

  const commit = useCallback<Commit>(
    (undo, change, consumed = []) => {
      const now = live.current;
      if (!now) return;
      const fight = structuredClone(now.fight);
      change(fight);
      changes.current += 1;
      queue.current.push({ fight, undo, consumed });
      show({ ...now, fight, undos: undo ? [...now.undos, undo] : now.undos });
      void flush();
    },
    [flush, show],
  );

  /** Trae lo último: otra pestaña, lo que mandaron los jugadores y lo que cambió en las fichas. */
  const looking = useRef(false);
  const again = useRef(false);
  const look = useCallback(async () => {
    if (looking.current) {
      again.current = true;
      return;
    }
    looking.current = true;
    try {
      do {
        again.current = false;
        await flush();
        if (queue.current.length > 0) return;
        const before = changes.current;
        const fresh = await read();
        if (!fresh?.ok) return;
        const quiet = changes.current === before;
        const now = live.current;
        if (
          quiet &&
          (fresh.combat?.id !== now?.id || (fresh.combat?.version ?? 0) !== (now?.version ?? 0))
        )
          show(fresh.combat);
        if (!live.current || live.current.fight.summary) return;
        if (quiet) {
          // Primero la ficha: los números se leyeron antes de aplicar lo del buzón
          const probe = structuredClone(live.current.fight);
          if (takeFromSheets(probe, fresh.numbers))
            commit(t.did.sheet, (fight) => void takeFromSheets(fight, fresh.numbers));
        }
        for (const row of fresh.inbox) {
          if (applied.current.has(row.id)) continue;
          applied.current.add(row.id);
          const labels = { hp: t.did.playerHp, used: t.did.playerUsed };
          const { undo } = applyInput(structuredClone(live.current.fight), row, labels);
          commit(undo, (fight) => void applyInput(fight, row, labels), [row.id]);
        }
      } while (again.current);
    } finally {
      looking.current = false;
    }
  }, [commit, flush, read, show]);

  const undoing = useRef(false);
  const undo = useCallback(async () => {
    if (undoing.current || !live.current?.undos.length) return;
    undoing.current = true;
    try {
      await flush();
      const now = live.current;
      if (queue.current.length > 0 || !now) return;
      const before = changes.current;
      const done = await undoCombat({ worldSlug, id: now.id, version: now.version }).catch(
        () => null,
      );
      if (!done?.ok) setNotice(done?.error ?? t.errors.generic);
      else if (changes.current === before) show(done.combat);
      else {
        // Se tocó algo mientras tanto: vale lo que quedó en la base
        queue.current = [];
        show(done.combat);
      }
    } finally {
      undoing.current = false;
    }
  }, [flush, show, worldSlug]);

  /** Arma la pelea, con la iniciativa ya tirada, sin empezarla. null si no pudo. */
  const prepare = useCallback(
    async (fighters: FighterInput[], origin: FightOrigin | null): Promise<Fight | null> => {
      // La vida, la de este momento: la pantalla pudo quedar abierta un rato
      const fresh = await read();
      if (!fresh?.ok) {
        setNotice(fresh?.error ?? t.errors.generic);
        return null;
      }
      if (fresh.combat) {
        show(fresh.combat);
        setNotice(t.sync.reloaded);
        return null;
      }
      const fight = startFight(
        fighters.map((input) => {
          const bars = input.pj ? fresh.numbers[input.pj] : undefined;
          return makeFighter({
            ...input,
            hp: input.sheetHp && bars?.hp ? Math.min(bars.hp.now, input.hpMax) : input.hp,
            mana: bars?.mana ? Math.min(bars.mana.now, input.manaMax) : input.mana,
          });
        }),
      );
      fight.origin = origin;
      return fight;
    },
    [read, show],
  );

  /** Empieza una pelea ya armada. Devuelve si pudo. */
  const begin = useCallback(
    async (fight: Fight): Promise<boolean> => {
      const started = await startCombat({ worldSlug, playthroughId, fight }).catch(() => null);
      if (!started?.ok) {
        setNotice(started?.error ?? t.errors.generic);
        return false;
      }
      changes.current += 1;
      show({ id: started.id, version: 1, fight, undos: [] });
      return true;
    },
    [playthroughId, show, worldSlug],
  );

  const close = useCallback(async (): Promise<boolean> => {
    await flush();
    const now = live.current;
    if (!now || queue.current.length > 0) return false;
    const done = await closeCombat({ worldSlug, id: now.id, version: now.version }).catch(
      () => null,
    );
    if (!done?.ok) {
      setNotice(done?.error ?? t.errors.generic);
      return false;
    }
    changes.current += 1;
    show(null);
    return true;
  }, [flush, show, worldSlug]);

  const lookNow = useLatest(look);
  const active = combat !== null && !combat.fight.summary;
  useEffect(() => {
    let stop = false;
    let unsubscribe = () => {};
    const run = () => {
      if (document.visibilityState === "visible") void lookNow.current();
    };
    run();
    window.addEventListener("focus", run);
    window.addEventListener("online", run);
    document.addEventListener("visibilitychange", run);
    const timer = active ? setInterval(run, LOOK_MS) : undefined;
    if (active)
      void getRealtimeClient().then((supabase) => {
        if (stop) return;
        channelSeq += 1;
        const channel = supabase
          .channel(`live-combat-gm:${playthroughId}:${channelSeq}`)
          .on(
            "postgres_changes",
            {
              event: "INSERT",
              schema: "public",
              table: "live_combat_inputs",
              filter: `playthrough_id=eq.${playthroughId}`,
            },
            // Aunque la pestaña esté atrás: el jugador está esperando
            () => void lookNow.current(),
          )
          .subscribe((status) => {
            if (status === "SUBSCRIBED") void lookNow.current();
          });
        unsubscribe = () => void supabase.removeChannel(channel);
      });
    return () => {
      stop = true;
      window.removeEventListener("focus", run);
      window.removeEventListener("online", run);
      document.removeEventListener("visibilitychange", run);
      clearInterval(timer);
      unsubscribe();
    };
  }, [active, lookNow, playthroughId]);

  useEffect(() => {
    if (!unsaved) return;
    const timer = setInterval(() => void flush(), RETRY_MS);
    return () => clearInterval(timer);
  }, [unsaved, flush]);

  // Con algo sin guardar, o guardándose en este momento, el navegador pregunta antes de recargar o cerrar
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (queue.current.length > 0) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  return {
    combat,
    unsaved,
    notice,
    setNotice,
    commit,
    undo,
    prepare,
    begin,
    close,
    retry: flush,
  };
}
export type LiveCombat = ReturnType<typeof useLiveCombat>;
