import { z } from "zod";

// El historial de vida y maná: quién sumó o restó cuánto, y cuándo. Sale de la auditoría de la base.

const amount = z.number().nullable().catch(null);

export const resourceChangeSchema = z.object({
  fieldId: z.uuid(),
  label: z.string(),
  at: z.string(),
  who: z.string().nullable(),
  from: amount,
  to: amount,
  maxFrom: amount,
  maxTo: amount,
});
export type ResourceChange = z.infer<typeof resourceChangeSchema>;
export const resourceHistorySchema = z.array(resourceChangeSchema);

/** Cuánto puede pasar entre dos toques para contarlos como un solo cambio. */
const TOGETHER_MS = 60_000;

/**
 * Restar 10 tocando diez veces «−» es un solo cambio: se juntan los seguidos de la misma persona sobre el
 * mismo recurso. Lo que al final quedó igual (sumar uno y sacarlo) no se muestra. Vienen de nuevo a viejo.
 */
export function mergeChanges(changes: readonly ResourceChange[]): ResourceChange[] {
  const merged: { change: ResourceChange; oldest: number }[] = [];
  for (const change of changes) {
    const at = Date.parse(change.at);
    const last = merged.at(-1);
    if (
      last &&
      last.change.fieldId === change.fieldId &&
      last.change.who === change.who &&
      last.change.from === change.to &&
      last.change.maxFrom === change.maxTo &&
      last.oldest - at <= TOGETHER_MS
    ) {
      last.change = { ...last.change, from: change.from, maxFrom: change.maxFrom };
      last.oldest = at;
    } else {
      merged.push({ change: { ...change }, oldest: at });
    }
  }
  return merged
    .map((one) => one.change)
    .filter((one) => one.from !== one.to || one.maxFrom !== one.maxTo);
}
