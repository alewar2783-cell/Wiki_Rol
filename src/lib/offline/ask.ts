import type { z } from "zod";
import { type Letter, readLetter } from "./letters";
import { shrinkImage } from "./shrink-image";
import { type ChangesStore, deviceChanges } from "./sheet-changes";
import { deviceRolls, type RollsStore } from "./rolls";
import { deviceStore, type OfflineStore, wipe } from "./store";
import { deviceUnsent, type UnsentStore } from "./unsent";

// Hablar con el servidor desde lo que se guarda sin internet: lo usan bajar (sync.ts) y enviar (send.ts).

export type Deps = {
  store: OfflineStore;
  fetch: typeof fetch;
  now: () => number;
  shrink: (blob: Blob) => Promise<Blob | null>;
  /** El archivo de una letra del tema; sin esto no se guardan. */
  letter?: (font: string) => Promise<Letter | null>;
  /** Lo escrito sin conexión (T6b): está en otra base y nada de acá lo borra. */
  unsent: UnsentStore;
  /** Los cambios de la ficha hechos sin conexión (T6c): tampoco. */
  changes: ChangesStore;
  /** Las tiradas hechas sin conexión (T6d): tampoco. */
  rolls: RollsStore;
};
export const device: Deps = {
  store: deviceStore,
  fetch: (...args) => globalThis.fetch(...args),
  now: () => Date.now(),
  shrink: shrinkImage,
  letter: readLetter,
  unsent: deviceUnsent,
  changes: deviceChanges,
  rolls: deviceRolls,
};

/** Cómo terminó: `failed` = no se pudo averiguar (conviene reintentar); `stop` = se perdió la sesión o es otra cuenta. */
export type Outcome = "ok" | "gone" | "failed" | "stop";

export type Answer<T> =
  { kind: "ok"; data: T } | { kind: "same" } | { kind: Exclude<Outcome, "ok"> };

/** Pregunta algo al servidor. Una sesión perdida o la respuesta de otra cuenta borran lo guardado acá mismo. */
export async function ask<T extends { account: string }>(
  url: string,
  schema: z.ZodType<T>,
  account: string,
  { store, fetch }: Deps,
  init: RequestInit = {},
): Promise<Answer<T>> {
  let data: T;
  try {
    const response = await fetch(url, { cache: "no-store", credentials: "same-origin", ...init });
    if (response.status === 401) {
      await forget(store);
      return { kind: "stop" };
    }
    if (response.status === 304) return { kind: "same" };
    if (response.status === 404) return { kind: "gone" };
    if (!response.ok) return { kind: "failed" };
    data = schema.parse(await response.json());
  } catch {
    return { kind: "failed" };
  }
  if (data.account !== account) {
    await wipe(store);
    return { kind: "stop" };
  }
  return { kind: "ok", data };
}

export const post = (body: object): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

/**
 * Se cerró la sesión: no queda nada guardado, pero se recuerda qué había elegido por si vuelve a entrar. Lo que no se envió
 * sigue en su base, sin mostrarse, hasta entonces.
 */
const forget = (store: OfflineStore) =>
  store.run("readwrite", async (tx) => {
    const state = await tx.state();
    if (state)
      await tx.setState({ ...state, wikiAt: 0, ownAt: 0, tags: {}, partial: false, closed: true });
    await Promise.all([tx.copies.clear(), tx.own.clear(), tx.images.clear()]);
  });
