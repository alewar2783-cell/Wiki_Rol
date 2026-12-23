import { z } from "zod";

// Las notas secretas del GM sobre una ficha. Solo viajan a la pantalla del GM.

export const MAX_NOTE_TITLE = 120;
export const MAX_NOTE_TEXT = 8000;

export const gmNoteSchema = z.object({ id: z.uuid(), title: z.string(), text: z.string() });
export type GmNote = z.infer<typeof gmNoteSchema>;
export const gmNotesSchema = z.array(gmNoteSchema);
