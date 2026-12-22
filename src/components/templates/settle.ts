import { SETTLE_AUTOSAVE_EVENT } from "@/components/editor/editor-events";

/** Espera a que el editor termine de autoguardar. Falso si algo no llegó a guardarse. */
export async function settleAutosave(): Promise<boolean> {
  const waits: Promise<unknown>[] = [];
  window.dispatchEvent(new CustomEvent(SETTLE_AUTOSAVE_EVENT, { detail: waits }));
  return (await Promise.all(waits)).every((saved) => saved !== false);
}
