"use client";

import { useRouter } from "@/components/panels/panel-context";
import { useRef, useState } from "react";
import { es } from "@/i18n/es";
import {
  applyOverrides,
  dropOverrides,
  dropSettled,
  EMPTY_OVERRIDES,
  putOverride,
  settleOverrides,
  type OverrideGroup,
  type PlayOverrides,
} from "@/lib/dungeons/play-optimistic";
import type { FloorRevealMode } from "@/lib/dungeons/play-schema";
import type { PlayState, RoomState } from "@/lib/dungeons/play-types";
import {
  doorKey,
  floorRevealKeys,
  nextDoorState,
  NO_ROOM_STATE,
  partyKeys,
  roomKey,
} from "@/lib/dungeons/play-view";
import type { Door, Room } from "@/lib/dungeons/types";
import {
  setDoorState,
  setFloorReveal,
  setParty,
  setPinResolved,
  setRoomState,
  type PlayOutcome,
} from "@/server/actions/dungeon-play";

// Las acciones de «Dirigir» con estado optimista y vuelta atrás. Cada cambio se muestra ya mientras la acción
// responde (por id, así varias salas, puertas o pines pueden estar en vuelo a la vez); si el servidor lo
// rechaza se vuelve a lo que había y el error queda a la vista. Un id con una acción en vuelo ignora toques
// nuevos (dos pedidos sobre lo mismo podrían llegar al revés). Hay un contador de acciones en vuelo por grupo
// de controles para deshabilitar los botones que corresponden.

type Pending = Record<"rooms" | "doors" | "pins" | "party" | "floor" | "tokens", number>;
const NO_PENDING: Pending = { rooms: 0, doors: 0, pins: 0, party: 0, floor: 0, tokens: 0 };

type Options = {
  worldSlug: string;
  dungeonId: string;
  floorId: string;
  /** Las salas del piso tal como se ven (para «Revelar piso»). */
  rooms: readonly Room[];
  /** Las puertas del piso (ocultar el piso las devuelve a su estado de fábrica). */
  doors: readonly Pick<Door, "id">[];
  /** El estado que llega del servidor (`null` = sin partida en curso). Uno con `failed` no pisa el que ya había. */
  state: PlayState | null;
  setError: (error: string | null) => void;
};

/** Un cambio a pedir: qué mostrar ya (`apply`), a qué ids bloquea y cuál es la acción. */
export type Job = {
  group: keyof Pending;
  /** Claves que quedan ocupadas mientras dura (por ejemplo `room:<id>`). */
  keys: string[];
  /** Los cambios optimistas, por grupo del estado y por id. */
  changes: {
    group: OverrideGroup;
    ids: string[];
    apply: (overrides: PlayOverrides) => PlayOverrides;
  }[];
  call: () => Promise<PlayOutcome>;
  /** Si falla, vuelve a pedir los datos al servidor (cambios que pueden haber quedado a medias). */
  resyncOnError?: boolean;
};

export function usePlayRun({
  worldSlug,
  dungeonId,
  floorId,
  rooms,
  doors,
  state,
  setError,
}: Options) {
  const router = useRouter();
  const [revealOnEnter, setRevealOnEnter] = useState(true);
  const [overrides, setOverrides] = useState<PlayOverrides>(EMPTY_OVERRIDES);
  const [pending, setPending] = useState<Pending>(NO_PENDING);
  const inFlight = useRef(new Set<string>());

  // El estado del servidor que se muestra: el último que se leyó bien (una lectura fallida no borra lo que había)
  const [server, setServer] = useState<PlayState | null>(state);
  const [seen, setSeen] = useState<PlayState | null>(state);
  const [seenFloor, setSeenFloor] = useState(floorId);
  if (state !== seen) {
    setSeen(state);
    if (state === null) setServer(null);
    else if (!state.failed || !server) setServer(state);
    // llegaron datos nuevos: lo que ya había salido bien deja de hacer falta (lo que sigue en vuelo, no).
    // Si la lectura falló se sigue mostrando el estado viejo: soltar lo resuelto lo haría «volver atrás»
    if (!state?.failed) setOverrides((current) => dropSettled(current));
  }
  if (seenFloor !== floorId) {
    // Otro piso: lo pedido sobre las salas del anterior ya no se dibuja
    setSeenFloor(floorId);
    setOverrides(EMPTY_OVERRIDES);
  }

  const shown = server ? applyOverrides(server, overrides) : null;

  const perform = async (job: Job): Promise<boolean> => {
    if (job.keys.some((key) => inFlight.current.has(key))) return false;
    for (const key of job.keys) inFlight.current.add(key);
    setError(null);
    setPending((current) => ({ ...current, [job.group]: current[job.group] + 1 }));
    setOverrides((current) =>
      job.changes.reduce((next, one) => one.apply(next), dropSettled(current)),
    );
    let result: PlayOutcome;
    try {
      result = await job.call();
    } catch {
      // Una excepción (respuesta perdida) se trata como un fallo: más abajo vuelve a leer si el job lo pide
      result = { ok: false, error: es.dungeons.errors.failed };
    }
    setOverrides((current) =>
      job.changes.reduce(
        (next, one) =>
          result.ok
            ? settleOverrides(next, one.group, one.ids)
            : dropOverrides(next, one.group, one.ids),
        current,
      ),
    );
    if (!result.ok) {
      setError(result.error);
      if (job.resyncOnError) router.refresh();
    }
    for (const key of job.keys) inFlight.current.delete(key);
    setPending((current) => ({ ...current, [job.group]: current[job.group] - 1 }));
    return result.ok;
  };

  const baseRoom = (roomId: string): RoomState => server?.rooms[roomId] ?? NO_ROOM_STATE;
  const roomChange = (roomId: string, value: RoomState) => ({
    group: "rooms" as const,
    ids: [roomId],
    apply: (o: PlayOverrides) => putOverride(o, "rooms", roomId, { base: baseRoom(roomId), value }),
  });

  const toggleRoom = (roomId: string) => {
    if (!shown) return;
    const current = shown.rooms[roomId] ?? NO_ROOM_STATE;
    const revealed = !current.revealed;
    return perform({
      group: "rooms",
      keys: [roomKey(roomId)],
      changes: [roomChange(roomId, { ...current, revealed })],
      call: () => setRoomState({ worldSlug, roomId, revealed }),
    });
  };

  const cycleDoor = (door: Pick<Door, "id" | "kind">) => {
    if (!shown) return;
    const next = nextDoorState(door.kind, shown.doors[door.id]);
    return perform({
      group: "doors",
      keys: [doorKey(door.id)],
      changes: [
        {
          group: "doors",
          ids: [door.id],
          apply: (o) =>
            putOverride(o, "doors", door.id, {
              base: server?.doors[door.id] ?? "hidden",
              value: next,
            }),
        },
      ],
      call: () => setDoorState({ worldSlug, doorId: door.id, state: next }),
    });
  };

  const togglePin = (pinId: string) => {
    if (!shown) return;
    const resolved = !(shown.pins[pinId]?.resolved === true);
    return perform({
      group: "pins",
      keys: [`pin:${pinId}`],
      changes: [
        {
          group: "pins",
          ids: [pinId],
          apply: (o) =>
            putOverride(o, "pins", pinId, {
              base: server?.pins[pinId] ?? { resolved: false },
              value: { resolved },
            }),
        },
      ],
      call: () => setPinResolved({ worldSlug, pinId, resolved }),
    });
  };

  /** Mueve al grupo a una sala (o lo saca con `null`). Con «Revelar al entrar», la sala queda revelada y visitada. */
  const moveParty = (roomId: string | null) => {
    if (!shown) return;
    const reveal = revealOnEnter && roomId !== null;
    const changes: Job["changes"] = [
      {
        group: "party",
        ids: ["party"],
        apply: (o) =>
          putOverride(o, "party", "party", { base: server?.party?.roomId ?? null, value: roomId }),
      },
    ];
    if (reveal && roomId) changes.push(roomChange(roomId, { revealed: true, visited: true }));
    return perform({
      group: "party",
      keys: partyKeys(roomId, reveal),
      changes,
      call: () => setParty({ worldSlug, dungeonId, roomId, revealOnEnter }),
    });
  };

  /**
   * Revela u oculta TODAS las salas del piso. Revelar no toca las puertas; ocultar sí borra el estado de las
   * puertas del piso (así lo hace la acción), y se muestra igual.
   */
  const setFloor = (mode: FloorRevealMode) => {
    if (!shown) return;
    const revealed = mode === "all";
    const ids = rooms.map((room) => room.id);
    const doorIds = doors.map((door) => door.id);
    return perform({
      group: "floor",
      keys: floorRevealKeys(mode, ids, doorIds),
      changes: [
        {
          group: "rooms",
          ids,
          apply: (o) =>
            ids.reduce(
              (next, id) =>
                putOverride(next, "rooms", id, {
                  base: baseRoom(id),
                  value: { ...(shown.rooms[id] ?? NO_ROOM_STATE), revealed },
                }),
              o,
            ),
        },
        ...(revealed
          ? []
          : [
              {
                group: "doors" as const,
                ids: doorIds,
                apply: (o: PlayOverrides) =>
                  doorIds.reduce(
                    (next, id) =>
                      putOverride(next, "doors", id, {
                        base: server?.doors[id] ?? "hidden",
                        value: "hidden",
                      }),
                    o,
                  ),
              },
            ]),
      ],
      call: () => setFloorReveal({ worldSlug, floorId, mode }),
      // no es atómica: si falla a mitad, parte de las salas pudo cambiar; se vuelve a leer lo que quedó
      resyncOnError: true,
    });
  };

  return {
    shown,
    readFailed: state?.failed === true,
    /** El estado del servidor sin cambios optimistas (la base de cada cambio pedido). */
    server,
    /** Pide un cambio con su vuelta atrás (lo usan las fichas, que viven en su propio archivo). */
    perform,
    roomChange,
    revealOnEnter,
    setRevealOnEnter,
    pending,
    anyPending: Object.values(pending).some((count) => count > 0),
    toggleRoom,
    cycleDoor,
    togglePin,
    moveParty,
    setFloor,
  };
}
