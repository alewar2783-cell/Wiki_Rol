// Arrastrar una tarjeta de la lista a un panel, a la barra o a los accesos. Viaja solo su dirección, con un tipo propio:
// como "text/plain", el editor la pegaría como texto.
export const CARD_DRAG = "application/x-wiki-card";

type Dragged = { dataTransfer: DataTransfer | null };

export const dragsCard = (event: Dragged) => !!event.dataTransfer?.types.includes(CARD_DRAG);
export const cardFromDrag = (event: Dragged) => event.dataTransfer?.getData(CARD_DRAG) || null;

export function startCardDrag(event: Dragged, href: string) {
  if (!event.dataTransfer) return;
  event.dataTransfer.effectAllowed = "copyMove";
  event.dataTransfer.setData(CARD_DRAG, href);
}
