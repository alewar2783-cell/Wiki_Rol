import { z } from "zod";

import { groupSchema, recipeSchema } from "./schema";
import {
  type BeastGroup,
  DEFAULT_PARTY,
  emptyGroup,
  emptyRecipe,
  MAX_COUNT,
  type Party,
  type Recipe,
} from "./types";

// Lo que queda a medio armar vive en este navegador, por mundo y por usuario: ir a la galería, cambiar de pantalla o
// recargar no lo pierde (draft-storage.ts). Lo que se lee de ahí se valida.

export const MAX_RECENTS = 5;

export type Draft = {
  recipe: Recipe;
  count: number;
  /** La combinación guardada que se está cambiando. */
  comboId: string | null;
  group: BeastGroup;
  groupId: string | null;
  recents: Recipe[];
  /** Cuándo se armó por última vez con cada especie. */
  usedAt: Record<string, number>;
  party: Party;
  savedAsList: boolean;
};

export const emptyDraft = (): Draft => ({
  recipe: emptyRecipe(),
  count: 1,
  comboId: null,
  group: emptyGroup(),
  groupId: null,
  recents: [],
  usedAt: {},
  party: DEFAULT_PARTY,
  savedAsList: false,
});

const whole = z.number().int().min(1).max(9999);
const draftSchema = z.object({
  recipe: recipeSchema,
  count: z.number().int().min(1).max(MAX_COUNT),
  comboId: z.uuid().nullable(),
  group: groupSchema,
  groupId: z.uuid().nullable(),
  recents: z.array(recipeSchema).max(MAX_RECENTS),
  usedAt: z.record(z.string(), z.number()),
  party: z.object({ count: whole, hp: whole, dmg: whole }),
  savedAsList: z.boolean(),
}) satisfies z.ZodType<Draft>;

/** Lo guardado; si no hay o no se entiende, vacío. Nunca tira. */
export function parseDraft(raw: string | null): Draft {
  if (!raw) return emptyDraft();
  try {
    const parsed = draftSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : emptyDraft();
  } catch {
    return emptyDraft();
  }
}

export const remember = (recents: readonly Recipe[], recipe: Recipe): Recipe[] => {
  const text = JSON.stringify(recipe);
  return [recipe, ...recents.filter((one) => JSON.stringify(one) !== text)].slice(0, MAX_RECENTS);
};
