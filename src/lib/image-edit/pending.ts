import { create } from "zustand";

// F9a: mensaje en memoria «este bloque ya tiene imagen nueva». Cuando el editor aplica una edición, la pantalla
// de la página (que Activity deja montada y oculta) todavía muestra la imagen vieja; al volver, el bloque
// recoge acá la nueva sin esperar a que el servidor vuelva a pintar. No se guarda en ningún lado.

export type AppliedImage = {
  assetId: string;
  url: string;
  thumbUrl: string;
  width: number;
  height: number;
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
  publish: (blockId, info) => set((s) => ({ applied: { ...s.applied, [blockId]: info } })),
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
