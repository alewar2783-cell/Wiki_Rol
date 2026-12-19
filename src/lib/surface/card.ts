/** Tipo de arrastre con el que la lista y otros paneles sueltan una tarjeta en una superficie. */
export const CARD_DRAG_TYPE = "application/x-wiki-card";

/** Solo direcciones internas de un mundo: lo arrastrado desde otra pestaña no entra. */
export const isCardAddress = (value: string) =>
  /^\/w\/[^/\\?#\s]+\/[^\s\\]+$/.test(value) && !value.includes("//") && !value.includes("..");

/** Id para algo nuevo. `randomUUID` no existe al probar por IP en la red local (sin https). */
export function newId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = [...b].map((n) => n.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
