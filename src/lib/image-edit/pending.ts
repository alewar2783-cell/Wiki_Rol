import { create } from "zustand";

// F9a: mensaje en memoria «este bloque ya tiene imagen nueva». Cuando el editor aplica una edición, la pantalla
// de la página (que Activity deja montada y oculta) todavía muestra la imagen vieja; al volver, el bloque
// recoge acá la nueva sin esperar a que el servidor vuelva a pintar. No se guarda en ningún lado.

export type AppliedImage = {
  /** La imagen que el bloque tiene ahora en el servidor. */
  assetId: string;
  /**
   * La imagen que tenía el bloque ANTES del cambio (`null`: ninguna). La pantalla de la página solo cambia su
   * puntero si el bloque sigue apuntando a ella: un aviso desfasado (p. ej. la pantalla se montó después con
   * datos ya frescos) no pisa nada.
   */
  fromAssetId: string | null;
  /**
   * URLs y medidas. Pueden faltar si no se pudieron pedir: el puntero se cambia igual (si no, el siguiente
   * autoguardado mandaría el contenido con la imagen vieja) y la página las resuelve después.
   */
  url?: string | null;
  thumbUrl?: string | null;
  width?: number | null;
  height?: number | null;
  /**
   * La original de la que sale esta imagen (si es el resultado de una edición), o `null` si ella misma es la
   * original. Ausente: quien publicó no lo sabe y el bloque se queda con lo que ya sabía.
   */
  sourceAssetId?: string | null;
};

type AppliedState = {
  /** Por id de bloque. */
  applied: Record<string, AppliedImage>;
  publish: (blockId: string, info: AppliedImage) => void;
  /** Devuelve las imágenes nuevas de esos bloques y las borra del mensaje. */
  take: (blockIds: string[]) => Record<string, AppliedImage>;
};

export const useAppliedImages = create<AppliedState>((set, get) => ({
  applied: {},
  publish: (blockId, info) =>
    set((s) => {
      // Si ya había un aviso sin recoger de ese bloque y este sale de donde llegó aquel, se encadenan:
      // A→B y luego B→C es A→C (y A→B→A queda en A→A, que no cambia nada).
      const earlier = s.applied[blockId];
      const chained =
        earlier && earlier.assetId === info.fromAssetId
          ? { ...info, fromAssetId: earlier.fromAssetId }
          : info;
      return { applied: { ...s.applied, [blockId]: chained } };
    }),
  take: (blockIds) => {
    const current = get().applied;
    const taken: Record<string, AppliedImage> = {};
    const rest = { ...current };
    for (const id of blockIds) {
      const found = rest[id];
      if (found) {
        taken[id] = found;
        delete rest[id];
      }
    }
    if (Object.keys(taken).length > 0) set({ applied: rest });
    return taken;
  },
}));
