import { z } from "zod";
import { type Answer, ask, type Deps, device, type Outcome, post } from "./ask";
import { UNSENT_EVENT, type UnsentDetail } from "./policy";
import { stampOf, type Unsent, withUnsentLock } from "./unsent";

// Enviar lo que se escribió en el diario sin conexión (T6b, NFR-04c), de a una cosa y en el orden en que se escribió. Una
// cosa sale de la lista SOLO cuando el servidor dijo que la guardó; si la respuesta se pierde, se repite con el mismo
// identificador y el servidor no la duplica.

/** Lo que el servidor no aceptó se vuelve a probar cada tanto: puede haber recuperado el acceso. */
export const REFUSED_EVERY_MS = 60 * 60 * 1000;

/** `sent`: cuántas llegaron ahora. `refused`: cuántas no aceptó el servidor y quedan para copiar. */
export type Send = { outcome: Exclude<Outcome, "gone">; sent: number; refused: number };

const sendSchema = z.object({ account: z.string(), saved: z.boolean() });

const bodyOf = (row: Unsent) => ({
  account: row.account,
  id: row.id,
  participation: row.participation,
  at: new Date(row.at).toISOString(),
  stamp: stampOf(row.at),
  title: row.title,
  chapter: row.chapter,
  block: row.block,
  text: row.text,
});

let sending: { account: string; send: Promise<Send> } | null = null;

/** Envía lo que esta cuenta escribió. Si en otra pestaña se está escribiendo, se deja para después. */
export function sendUnsent(account: string, deps: Deps = device): Promise<Send> {
  if (sending?.account === account) return sending.send;
  const send = withUnsentLock(false, () => sendAll(account, deps))
    .then((result) => {
      const { sent, refused, outcome } = result ?? { outcome: "ok", sent: 0, refused: 0 };
      if (sent + refused > 0) announce({ sent, refused });
      return { outcome, sent, refused };
    })
    .finally(() => {
      if (sending?.send === send) sending = null;
    });
  sending = { account, send };
  return send;
}

const announce = (detail: UnsentDetail) =>
  globalThis.dispatchEvent?.(new CustomEvent(UNSENT_EVENT, { detail }));

async function sendAll(account: string, deps: Deps): Promise<Send> {
  const { unsent } = deps;
  const now = deps.now();
  const mine = await unsent.run("readonly", async (rows) =>
    (await rows.all()).filter((row) => row.account === account),
  );
  mine.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
  let sent = 0;
  let refused = 0;
  for (const { id, refusedAt } of mine) {
    if (refusedAt !== undefined && Math.abs(now - refusedAt) < REFUSED_EVERY_MS) {
      refused += 1;
      continue;
    }
    // Desde acá puede haber llegado aunque no haya respuesta: ya no se cambia en el dispositivo
    const row = await unsent.run("readwrite", async (rows) => {
      const current = await rows.get(id);
      if (!current) return null;
      const next: Unsent = { ...current, tried: true };
      await rows.put(next);
      return next;
    });
    if (!row) continue;
    const answer: Answer<z.infer<typeof sendSchema>> = await ask(
      "/sin-internet/enviar",
      sendSchema,
      account,
      deps,
      post(bodyOf(row)),
    );
    if (answer.kind === "stop") return { outcome: "stop", sent, refused };
    if (answer.kind !== "ok") return { outcome: "failed", sent, refused };
    const { saved } = answer.data;
    await unsent.run("readwrite", async (rows) => {
      if (saved) await rows.delete(id);
      else await rows.put({ ...row, refusedAt: now });
    });
    if (saved) sent += 1;
    else refused += 1;
  }
  return { outcome: "ok", sent, refused };
}
