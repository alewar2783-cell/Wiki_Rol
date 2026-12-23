"use client";

import { useEffect, useRef, useState } from "react";
import { esDungeons } from "@/i18n/dungeons";
import {
  draftAfterGenerate,
  pruneDraft,
  roomValues,
  sameValues,
  type RoomDraft,
  type RoomField,
  type RoomValues,
} from "@/lib/dungeons/room-draft";
import type { Room } from "@/lib/dungeons/types";
import { updateRoom } from "@/server/actions/dungeons";

// Lo escrito en las fichas de sala. Vive en la pantalla y no en el formulario: si un guardado falla cuando ya se está
// mirando otra sala (u otro piso), el texto sigue acá y se puede reintentar. Cada guardado manda la sala entera con todo
// lo escrito, así que el que sale bien también arrastra lo que había fallado antes.

type Entry = {
  room: Room;
  draft: RoomDraft;
  /** Por qué falló el último guardado (`null` = no falló). */
  error: string | null;
  saving: number;
};
type Entries = Record<string, Entry>;

/** Suelta de cada sala lo que el servidor ya trae igual, y las salas que quedaron sin nada pendiente. */
function reconcile(entries: Entries, rooms: readonly Room[]): Entries {
  const next: Entries = {};
  for (const [id, entry] of Object.entries(entries)) {
    const room = rooms.find((one) => one.id === id) ?? entry.room;
    const draft = pruneDraft(entry.draft, roomValues(room));
    const left = Object.keys(draft).length > 0;
    if (left || entry.saving > 0)
      next[id] = { ...entry, room, draft, error: left ? entry.error : null };
  }
  return next;
}

export function useRoomDrafts(worldSlug: string, rooms: readonly Room[]) {
  const [entries, setEntries] = useState<Entries>({});
  const [seen, setSeen] = useState(rooms);
  if (seen !== rooms) {
    setSeen(rooms);
    setEntries((current) => reconcile(current, rooms));
  }
  /** Lo último que se mandó de cada sala y todavía no volvió en los datos: salir de un campo sin cambios no guarda. */
  const sent = useRef<Record<string, RoomValues>>({});
  useEffect(() => {
    sent.current = {};
  }, [rooms]);

  const change = (id: string, update: (entry: Entry) => Entry, room?: Room) =>
    setEntries((current) => {
      const entry = current[id] ?? (room ? { room, draft: {}, error: null, saving: 0 } : null);
      return entry ? { ...current, [id]: update(entry) } : current;
    });

  const edit = (room: Room, field: RoomField, value: string) =>
    change(room.id, (entry) => ({ ...entry, draft: { ...entry.draft, [field]: value } }), room);

  /** Guarda la sala con todo lo escrito. `last` es el campo que se deja, con su valor ya recortado. */
  const save = async (room: Room, last: RoomDraft = {}, retry = false) => {
    const saved = roomValues(room);
    const values = { ...saved, ...entries[room.id]?.draft, ...last };
    if (!retry && sameValues(values, sent.current[room.id] ?? saved)) return;
    sent.current[room.id] = values;
    change(
      room.id,
      (entry) => ({
        ...entry,
        draft: { ...entry.draft, ...last },
        error: null,
        saving: entry.saving + 1,
      }),
      room,
    );
    let error: string | null = null;
    try {
      const result = await updateRoom({ worldSlug, roomId: room.id, ...values });
      if (!result.ok) error = result.error;
    } catch {
      error = esDungeons.errors.failed;
    }
    if (error) delete sent.current[room.id];
    change(room.id, (entry) => ({ ...entry, error, saving: entry.saving - 1 }));
  };

  /** «Generar contenido» reemplazó los textos de la sala: lo que estaba escrito encima ya no vale. */
  const generated = (roomId: string) => {
    delete sent.current[roomId];
    change(roomId, (entry) => ({ ...entry, draft: draftAfterGenerate(entry.draft) }));
  };

  /** La sala se borró: no queda nada que guardar. */
  const forget = (roomId: string) =>
    setEntries((current) => {
      const next = { ...current };
      delete next[roomId];
      return next;
    });

  const failed = Object.values(entries).filter(
    (entry) => entry.error !== null && Object.keys(entry.draft).length > 0,
  );

  // Cerrar o recargar perdería lo que no se pudo guardar: el navegador pregunta
  const unsaved = failed.length > 0;
  useEffect(() => {
    if (!unsaved) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [unsaved]);

  return {
    /** Los campos de la sala tal como se ven: lo guardado con lo escrito encima. */
    valuesOf: (room: Room): RoomValues => ({ ...roomValues(room), ...entries[room.id]?.draft }),
    failed: failed.map(({ room, error }) => ({ room, error: error ?? "" })),
    saving: Object.values(entries).some((entry) => entry.saving > 0),
    edit,
    save,
    retry: () => failed.forEach((entry) => void save(entry.room, {}, true)),
    generated,
    forget,
  };
}
