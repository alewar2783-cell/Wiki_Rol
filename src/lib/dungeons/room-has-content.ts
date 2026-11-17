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
