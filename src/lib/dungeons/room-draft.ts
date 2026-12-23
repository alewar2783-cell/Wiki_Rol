import type { Room } from "./types";

// Lo escrito en la ficha de una sala que todavía no volvió guardado, como funciones puras. Un campo con borrador
// muestra el borrador; sin borrador, lo guardado. Un guardado fallido no toca los borradores: el texto sigue ahí.

/** Los campos de una sala tal como los espera `updateRoom`. */
export type RoomValues = {
  name: string;
  room_type: Room["roomType"];
  danger: Room["danger"];
  light: Room["light"];
  length_text: string;
  width_text: string;
  height_text: string;
  read_aloud: string;
  description: string;
  gm_notes: string;
};
export type RoomField = keyof RoomValues;
export type RoomDraft = Partial<RoomValues>;

export const roomValues = (room: Room): RoomValues => ({
  name: room.name,
  room_type: room.roomType,
  danger: room.danger,
  light: room.light,
  length_text: room.lengthText,
  width_text: room.widthText,
  height_text: room.heightText,
  read_aloud: room.readAloud,
  description: room.description,
  gm_notes: room.gmNotes,
});

export const sameValues = (a: RoomValues, b: RoomValues): boolean =>
  (Object.keys(a) as RoomField[]).every((field) => a[field] === b[field]);

/** Suelta los campos que el servidor ya trae iguales; devuelve el mismo objeto si no cambió nada. */
export function pruneDraft(draft: RoomDraft, saved: RoomValues): RoomDraft {
  const left = Object.entries(draft).filter(
    ([field, value]) => saved[field as RoomField] !== value,
  );
  return left.length === Object.keys(draft).length ? draft : Object.fromEntries(left);
}

/** Lo que queda del borrador tras «Generar contenido», que no toca el nombre, el tipo ni las notas del GM. */
export function draftAfterGenerate(draft: RoomDraft): RoomDraft {
  const kept: RoomField[] = ["name", "room_type", "gm_notes"];
  return Object.fromEntries(
    Object.entries(draft).filter(([field]) => kept.includes(field as RoomField)),
  );
}
