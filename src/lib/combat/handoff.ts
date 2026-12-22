import { z } from "zod";
import { combatantSchema } from "./saved-fights";

// Pasarle combatientes ya armados al simulador desde otra pantalla (el bestiario). Viajan por la memoria de esta pestaña:
// nada se escribe en la base. El simulador los toma una sola vez.

const PREFIX = "wiki:sim-handoff:";
const CHANGED = "wiki:sim-handoff";
/** Si el simulador no llegó a abrirse, al rato ya no vale. */
const EXPIRES = 5 * 60_000;

const handoffSchema = z.object({
  at: z.number(),
  replace: z.boolean(),
  sideName: z.string().min(1).max(40),
  entries: z
    .array(
      z.object({
        template: combatantSchema.omit({ id: true, side: true, mods: true }),
        count: z.number().int().min(1).max(100),
      }),
    )
    .min(1)
    .max(50),
});
export type Handoff = Omit<z.infer<typeof handoffSchema>, "at">;

/** false si el navegador no lo permite. */
export function sendHandoff(worldId: string, handoff: Handoff): boolean {
  try {
    globalThis.sessionStorage.setItem(
      PREFIX + worldId,
      JSON.stringify({ ...handoff, at: Date.now() }),
    );
  } catch {
    return false;
  }
  globalThis.dispatchEvent?.(new Event(CHANGED));
  return true;
}

export function takeHandoff(worldId: string): Handoff | null {
  try {
    const raw = globalThis.sessionStorage?.getItem(PREFIX + worldId);
    if (!raw) return null;
    globalThis.sessionStorage.removeItem(PREFIX + worldId);
    const parsed = handoffSchema.safeParse(JSON.parse(raw));
    return parsed.success && Date.now() - parsed.data.at < EXPIRES ? parsed.data : null;
  } catch {
    return null;
  }
}

export function subscribeHandoff(onArrive: () => void): () => void {
  window.addEventListener(CHANGED, onArrive);
  return () => window.removeEventListener(CHANGED, onArrive);
}
