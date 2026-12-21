// Capas de un NPC (campaña / partida) y notas de jugador: la forma de lo que devuelve la base y de
// lo que aceptan las acciones. La base ya filtró por visibilidad; acá solo se valida la forma.
import { z } from "zod";

const uuid = z.uuid();

export const layerSchema = z.object({
  id: uuid,
  scope: z.enum(["campaign", "playthrough"]),
  scopeId: uuid,
  scopeName: z.string(),
  body: z.string(),
  revealedToMeOnly: z.boolean(),
  knownByActive: z.boolean(),
  /** Solo para el GM (sin «Ver como…»). */
  manage: z
    .object({ visibility: z.enum(["gm", "all", "custom"]), visibleTo: z.array(uuid) })
    .optional(),
});
export type PageLayer = z.infer<typeof layerSchema>;
export const layersSchema = z.array(layerSchema);

export const noteSchema = z.object({
  id: uuid,
  body: z.string(),
  mine: z.boolean(),
  playthroughId: uuid,
  playthroughName: z.string(),
  authorName: z.string(),
  authorPlayer: z.string(),
  createdAt: z.string(),
  sharedWith: z.array(z.object({ participationId: uuid, name: z.string(), player: z.string() })),
});
export type PageNote = z.infer<typeof noteSchema>;
export const notesSchema = z.array(noteSchema);

export const saveLayerInput = z.object({
  pageId: uuid,
  scope: z.enum(["campaign", "playthrough"]),
  scopeId: uuid,
  body: z.string().max(8000),
  visibility: z.enum(["gm", "all", "custom"]).optional(),
  visibleTo: z.array(uuid).max(50).default([]),
});

export const saveNoteInput = z.object({
  pageId: uuid,
  noteId: uuid.optional(),
  body: z.string().trim().min(1).max(4000),
  sharedWith: z.array(uuid).max(50).default([]),
});

export const idInput = uuid;
