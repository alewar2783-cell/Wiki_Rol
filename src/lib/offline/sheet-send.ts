import { z } from "zod";
import { type Answer, ask, type Deps, device, post } from "./ask";
import { CHANGES_EVENT, sizeOf } from "./policy";
import { editChanges, listChanges, type SheetChange, withChangesLock } from "./sheet-changes";

// Enviar los cambios de la ficha que el jugador confirmó (T6c, NFR-04c). Desde que se confirman quedan marcados: si la
// respuesta se pierde se repiten solos, con los mismos identificadores, y el servidor no aplica ninguno dos veces.

const answerSchema = z.object({
  account: z.string(),
  results: z.array(
    z.object({ id: z.string(), result: z.enum(["applied", "changed", "confirm", "failed"]) }),
  ),
});

/** Cuántos van por pedido: el servidor acepta 500 cambios y 1 MB. */
const BATCH = 200;
const BATCH_BYTES = 400_000;

const bodyOf = (row: SheetChange) => ({
  id: row.id,
  do: row.do,
  ...(row.do === "add-item" || row.do === "add-ability"
    ? { name: row.label, patch: row.patch ?? {} }
    : { target: row.target }),
  ...(row.do === "use" ? { maxes: row.maxes ?? {}, confirm: row.confirm ?? false } : {}),
  ...(row.part ? { part: row.part } : {}),
  ...(row.delta === undefined
    ? row.part
      ? { value: row.value ?? null, seen: row.seen ?? null }
      : {}
    : { delta: row.delta }),
});

/** `stop`: se perdió la sesión. `failed`: no hubo respuesta, y se repite solo más tarde. */
export type SentChanges = "ok" | "failed" | "stop";

/** Envía lo confirmado, en el orden en que se hizo: `ids`, o si no lo que quedó a medio enviar. */
export const sendChanges = (
  account: string,
  ids: ReadonlySet<string> = new Set(),
  deps: Deps = device,
): Promise<SentChanges> =>
  withChangesLock(async () => {
    const { changes } = deps;
    const confirmed = ids.size
      ? await editChanges(
          account,
          (rows) => rows.map((row) => (ids.has(row.id) ? { ...row, state: "sending" } : row)),
          changes,
        )
      : await listChanges(account, changes);
    const waiting = confirmed.filter((row) => row.state === "sending");
    for (const batch of batches(waiting)) {
      const answer: Answer<z.infer<typeof answerSchema>> = await ask(
        "/sin-internet/cambios",
        answerSchema,
        account,
        deps,
        post({ account, sheet: batch[0]!.sheet, changes: batch.map(bodyOf) }),
      );
      if (answer.kind === "stop") return "stop";
      if (answer.kind !== "ok") return "failed";
      const results = new Map(answer.data.results.map((one) => [one.id, one.result]));
      await editChanges(
        account,
        (rows) =>
          rows.map((row) => {
            const result = results.get(row.id);
            return result ? { ...row, state: result === "applied" ? "done" : result } : row;
          }),
        changes,
      );
      globalThis.dispatchEvent?.(new Event(CHANGES_EVENT));
    }
    return "ok";
  });

/** De a una ficha, y sin pasarse de lo que entra en un pedido. */
function batches(rows: readonly SheetChange[]): SheetChange[][] {
  const all: SheetChange[][] = [];
  let bytes = 0;
  for (const row of [...rows].sort((a, b) => a.sheet.localeCompare(b.sheet))) {
    const last = all.at(-1);
    const size = sizeOf(row);
    if (
      last &&
      last[0]!.sheet === row.sheet &&
      last.length < BATCH &&
      bytes + size <= BATCH_BYTES
    ) {
      last.push(row);
      bytes += size;
    } else {
      all.push([row]);
      bytes = size;
    }
  }
  return all;
}
