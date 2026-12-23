// «Para atender» del inicio: arma los renglones a partir de lo que la base ya dejó ver. Sin nada pendiente no hay renglones
// (ni bloque, ni un «0»). Función pura.
import { es } from "@/i18n/es";

export type AttentionItem = { kind: "request" | "delivery"; text: string; href: string };

/** Cuántos objetos están en camino en una ficha (ofrecidos por ella, o a ella). */
export type SheetPending = { sheetId: string; characterName: string; count: number };

const text = es.panels.attention;
const waiting = (sheets: SheetPending[]) => sheets.filter((sheet) => sheet.count > 0);

/** Del GM: solicitudes sin responder y entregas de objetos sin aceptar. */
export function gmAttention(
  worldSlug: string,
  pendingRequests: number,
  deliveries: SheetPending[],
): AttentionItem[] {
  const root = `/w/${worldSlug}`;
  const items: AttentionItem[] = [];
  if (pendingRequests > 0) {
    items.push({
      kind: "request",
      text: text.requests(pendingRequests),
      href: `${root}/solicitudes`,
    });
  }
  const open = waiting(deliveries);
  const total = open.reduce((sum, sheet) => sum + sheet.count, 0);
  if (total > 0) {
    const [first] = open;
    items.push({
      kind: "delivery",
      text: text.deliveries(total),
      href: open.length === 1 && first ? `${root}/fichas/${first.sheetId}` : `${root}/fichas`,
    });
  }
  return items;
}

/** De un jugador: solo lo que le ofrecieron a sus fichas. */
export function playerAttention(worldSlug: string, offers: SheetPending[]): AttentionItem[] {
  return waiting(offers).map((sheet) => ({
    kind: "delivery",
    text: text.offers(sheet.count, sheet.characterName),
    href: `/w/${worldSlug}/fichas/${sheet.sheetId}`,
  }));
}
