"use client";

import { esDungeons } from "@/i18n/dungeons";
import { putOverride } from "@/lib/dungeons/play-optimistic";
import type { PlayState, RoomState, RosterEntry } from "@/lib/dungeons/play-types";
import {
  isNewTokenId,
  newTokenId,
  partyPlace,
  tokenKey,
  tokenMoveKeys,
} from "@/lib/dungeons/play-view";
import { placeMissing, tokenLabel } from "@/lib/dungeons/token-view";
import { moveEffect, planPlace, planPut, type TokenPlan } from "@/lib/dungeons/token-plan";
import type { Token } from "@/lib/dungeons/tokens";
import type { Room } from "@/lib/dungeons/types";
import { addToken, moveToken, removeToken } from "@/server/actions/dungeon-tokens";
import type { Job } from "./use-play-run";

// Las acciones de las fichas de jugadores de «Dirigir» (poner, mover, quitar), con el mismo estado optimista y
// vuelta atrás que el resto (el trabajo lo hace `perform` de `usePlayRun`). Cada ficha ocupa su clave mientras
// su acción está en vuelo: un toque nuevo sobre la misma se ignora. Una ficha recién puesta tiene un id
// provisorio y no se puede mover ni quitar hasta que llega la de verdad.
//
// Si una acción se ignora porque su clave ya está en vuelo (un segundo toque sobre la misma ficha), no hace falta
// avisar: la primera sigue en curso y el resultado de esa es el que cuenta (dos pedidos sobre lo mismo podrían
// llegar al revés). Ante un fallo (otra pestaña ya la puso o la quitó, una respuesta perdida) los tres cambios
// vuelven a leer el servidor (`resyncOnError`): no queda una ficha fantasma ni una que falte.

type Options = {
  worldSlug: string;
  floorId: string;
  cols: number;
  rows: number;
  /** Las salas del piso tal como se ven ahora. */
  rooms: Room[];
  /** Los jugadores de la partida (de ahí salen los nombres de las fichas). */
  roster: readonly RosterEntry[];
  /** El estado que se muestra (con lo optimista) y el del servidor (la base de cada cambio). */
  shown: PlayState | null;
  server: PlayState | null;
  revealOnEnter: boolean;
  perform: (job: Job) => Promise<boolean>;
  roomChange: (roomId: string, value: RoomState) => Job["changes"][number];
  /** Cómo se ven ahora estas salas (para que «Deshacer» vuelva a ocultar la que reveló una ficha). */
  roomsNow: (ids: readonly string[]) => Record<string, RoomState>;
  setError: (error: string | null) => void;
};

export function useTokenRun({
  worldSlug,
  floorId,
  cols,
  rows,
  rooms,
  roster,
  shown,
  server,
  revealOnEnter,
  perform,
  roomChange,
  roomsNow,
  setError,
}: Options) {
  const allTokens = (): Token[] => Object.values(shown?.tokens ?? {});
  // Las fichas nuevas se ponen cerca del grupo si está en este piso; si no, en la primera sala
  const nearRoom = () => {
    const place = partyPlace(rooms, shown?.party ?? null);
    return place.kind === "here" ? place.room : null;
  };

  const add = (entry: RosterEntry, col: number, row: number) => {
    const label = tokenLabel(entry.name);
    const value: Token = {
      id: newTokenId(entry.participationId),
      participationId: entry.participationId,
      label,
      floorId,
      col,
      row,
    };
    return perform({
      group: "tokens",
      keys: [tokenKey(value.id)],
      changes: [
        {
          group: "tokens",
          ids: [value.id],
          apply: (o) => putOverride(o, "tokens", value.id, { base: null, value }),
        },
      ],
      call: () =>
        addToken({ worldSlug, floorId, participationId: entry.participationId, label, col, row }),
      resyncOnError: true,
    });
  };

  /** Mueve una ficha a una casilla de este piso (con `reveal` revela la sala de llegada). */
  const move = (tokenId: string, col: number, row: number, reveal: boolean) => {
    const base = server?.tokens[tokenId];
    const current = shown?.tokens[tokenId];
    if (!base || !current || isNewTokenId(tokenId)) return;
    const effect = moveEffect(current, floorId, col, row, rooms, reveal);
    if (!effect) return;
    const { value, revealRoomId } = effect;
    return perform({
      group: "tokens",
      keys: tokenMoveKeys(tokenId, revealRoomId),
      changes: [
        {
          group: "tokens",
          ids: [tokenId],
          apply: (o) => putOverride(o, "tokens", tokenId, { base, value }),
        },
        ...(revealRoomId ? [roomChange(revealRoomId, { revealed: true, visited: true })] : []),
      ],
      call: () => moveToken({ worldSlug, tokenId, floorId, col, row, revealOnEnter: reveal }),
      resyncOnError: true,
      step: {
        label: esDungeons.play.undo.token(current.label),
        token: { tokenId, floorId: current.floorId, col: current.col, row: current.row },
        ...(revealRoomId ? { rooms: roomsNow([revealRoomId]) } : {}),
      },
    });
  };

  const remove = (tokenId: string) => {
    const base = server?.tokens[tokenId];
    if (!base || isNewTokenId(tokenId)) return;
    return perform({
      group: "tokens",
      keys: [tokenKey(tokenId)],
      changes: [
        {
          group: "tokens",
          ids: [tokenId],
          apply: (o) => putOverride(o, "tokens", tokenId, { base, value: null }),
        },
      ],
      call: () => removeToken({ worldSlug, tokenId }),
      resyncOnError: true,
    });
  };

  const run = (plan: TokenPlan | null) => {
    if (!plan) return;
    if (plan.kind === "full") return setError(esDungeons.play.players.floorFull);
    if (plan.kind === "add") return add(plan.entry, plan.col, plan.row);
    return move(plan.tokenId, plan.col, plan.row, plan.reveal);
  };

  /** Una casilla del plano tocada con un jugador elegido: pone su ficha ahí, o la mueve si ya tiene una. */
  const placeAt = (participationId: string, col: number, row: number) =>
    run(planPlace(participationId, col, row, roster, allTokens(), revealOnEnter));

  /** «Poner»: la ficha del jugador en la primera casilla libre cerca del grupo (la trae de otro piso si estaba ahí). */
  const put = (participationId: string) =>
    run(planPut(participationId, roster, allTokens(), floorId, rooms, cols, rows, nearRoom()));

  /** «Poner a todos»: a los que no tienen ficha, en casillas libres distintas; avisa si el piso no alcanza. */
  const putAll = () => {
    const { placements, full } = placeMissing(
      roster,
      allTokens(),
      floorId,
      rooms,
      cols,
      rows,
      nearRoom(),
    );
    for (const one of placements) {
      void add({ participationId: one.participationId, name: one.name }, one.col, one.row);
    }
    if (full) setError(esDungeons.play.players.floorFull);
  };

  return { placeAt, move, remove, put, putAll };
}
