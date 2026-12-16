import { es } from "@/i18n/es";
import type { TimelineOutcome } from "@/server/actions/timelines";

/**
 * Guarda el evento propuesto y, recién después, cambia el estado de la misión con su id. Si el estado falla el evento
 * ya está guardado: se recuerda su id (`remember`) para que reintentar lo actualice en vez de crear otro.
 */
export async function writeProposed(input: {
  write: () => Promise<TimelineOutcome>;
  /** El id del evento que ya existía o que este formulario ya creó. */
  knownId: string | null;
  remember: (id: string) => void;
  after: (eventId: string) => Promise<string | null>;
}): Promise<TimelineOutcome> {
  const outcome = await input.write();
  if (!outcome.ok) return outcome;
  const eventId = outcome.id ?? input.knownId;
  // sin id no hay con qué enlazar la misión: mejor avisar que cambiar el estado a medias
  if (!eventId) return { ok: false, error: es.quests.errors.generic };
  input.remember(eventId);
  const failed = await input.after(eventId);
  return failed ? { ok: false, error: failed } : outcome;
}
