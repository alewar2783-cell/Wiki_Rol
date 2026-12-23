import { esDungeons } from "@/i18n/dungeons";
import type { Room } from "./types";

// Lo usa la ficha de la sala (en el navegador): va aparte de room-content.ts para no cargar las tablas de frases.

/** ¿La sala ya tiene algo que «Generar contenido» pisaría? (pines, textos o medidas) */
export function roomHasContent(
  room: Pick<Room, "lengthText" | "widthText" | "heightText" | "readAloud" | "description">,
  pinCount: number,
): boolean {
  const texts = [
    room.lengthText,
    room.widthText,
    room.heightText,
    room.readAloud,
    room.description,
  ];
  return pinCount > 0 || texts.some((text) => text.trim() !== "");
}

/** ¿Se pierde algo escrito o colocado al borrar la sala? Además de lo anterior mira el nombre y las notas del GM. */
export function roomHasAnything(
  room: Parameters<typeof roomHasContent>[0] & Pick<Room, "name" | "gmNotes">,
  pinCount: number,
): boolean {
  return (
    roomHasContent(room, pinCount) || [room.name, room.gmNotes].some((text) => text.trim() !== "")
  );
}

/**
 * ¿Se puede generar el contenido de la sala? Una sala con algo pregunta antes (`ask` recibe el texto del aviso,
 * que también cuenta lo que se pierde del estado por partida); una vacía se genera sin preguntar.
 */
export function confirmGenerate(hasContent: boolean, ask: (text: string) => boolean): boolean {
  return !hasContent || ask(esDungeons.roomForm.generateConfirm);
}
