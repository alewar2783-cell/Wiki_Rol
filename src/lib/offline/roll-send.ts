import { z } from "zod";
import { type Answer, ask, type Deps, device, post } from "./ask";
import { ROLLS_EVENT } from "./policy";
import { listRolls, type OfflineRoll } from "./rolls";
import { REFUSED_EVERY_MS } from "./send";

// Enviar las tiradas hechas sin conexión (T6d, NFR-04c), en el orden en que se tiraron. Una sale de la lista SOLO cuando el
// servidor dijo que la guardó; si la respuesta se pierde, se repite con el mismo identificador y el servidor no la duplica.

const answerSchema = z.object({ account: z.string(), saved: z.array(z.string()) });

/** Cuántas van por pedido (la ruta acepta 100). */
const BATCH = 50;

const bodyOf = ({ id, participation, at, label, formula, ...row }: OfflineRoll) => ({
  id,
  participation,
  at: new Date(at).toISOString(),
  label,
  formula,
  expression: row.expression,
  modifiers: row.modifiers,
  dice: row.dice,
  visibility: row.visibility,
});

/** `refused`: cuántas no aceptó el servidor y siguen en el dispositivo. */
export type SentRolls = { outcome: "ok" | "failed" | "stop"; refused: number };

export async function sendRolls(account: string, deps: Deps = device): Promise<SentRolls> {
  const { rolls } = deps;
  const now = deps.now();
  const mine = await listRolls(account, rolls);
  const resting = (row: OfflineRoll) =>
    row.refusedAt !== undefined && Math.abs(now - row.refusedAt) < REFUSED_EVERY_MS;
  const waiting = mine.filter((row) => !resting(row));
  let refused = mine.length - waiting.length;
  let outcome: SentRolls["outcome"] = "ok";
  for (let from = 0; from < waiting.length && outcome === "ok"; from += BATCH) {
    const batch = waiting.slice(from, from + BATCH);
    const answer: Answer<z.infer<typeof answerSchema>> = await ask(
      "/sin-internet/tiradas",
      answerSchema,
      account,
      deps,
      post({ account, rolls: batch.map(bodyOf) }),
    );
    if (answer.kind === "stop") return { outcome: "stop", refused };
    if (answer.kind !== "ok") outcome = "failed";
    else {
      const saved = new Set(answer.data.saved);
      refused += batch.filter((row) => !saved.has(row.id)).length;
      await rolls.run("readwrite", async (rows) => {
        for (const row of batch)
          if (saved.has(row.id)) await rows.delete(row.id);
          // (si mientras tanto se borró al cerrar sesión, no vuelve)
          else if (await rows.get(row.id)) await rows.put({ ...row, refusedAt: now });
      });
    }
  }
  if (waiting.length > 0) globalThis.dispatchEvent?.(new CustomEvent(ROLLS_EVENT));
  return { outcome, refused };
}
