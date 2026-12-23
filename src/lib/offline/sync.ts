import { z } from "zod";
import { toEvict } from "./policy";
import type { ReadingCopy } from "./reading-copy";
import { type CopyStore, deviceStore, type SavedCopy } from "./store";

// Guardar y comprobar las copias para leer sin internet (T4). Dos reglas mandan:
// - perder el acceso a una página, la sesión o la cuenta BORRA;
// - no poder averiguarlo (sin red, un 5xx, una respuesta que no se entiende) no borra nada: para eso está el vencimiento.

type Deps = { store: CopyStore; fetch: typeof fetch; now: () => number };
const device: Deps = {
  store: deviceStore,
  fetch: (...args) => globalThis.fetch(...args),
  now: () => Date.now(),
};

// Lo mínimo para confiar en la respuesta; el resto lo arma el servidor y el lector lo dibuja como texto
const copySchema = z.looseObject({
  account: z.string(),
  id: z.string(),
  version: z.string(),
  title: z.string(),
  worldName: z.string(),
  worldSlug: z.string(),
  facts: z.array(z.unknown()),
  blocks: z.array(z.unknown()),
});
const checkSchema = z.object({
  account: z.string(),
  valid: z.array(z.string()),
  changed: z.array(z.object({ id: z.string(), worldSlug: z.string() })),
  gone: z.array(z.string()),
});

type Download = { kind: "ok"; copy: ReadingCopy } | { kind: "gone" | "signedOut" | "failed" };

async function download(worldSlug: string, id: string, deps: Deps): Promise<Download> {
  try {
    const response = await deps.fetch(`/w/${encodeURIComponent(worldSlug)}/copia/${id}`, {
      cache: "no-store",
      credentials: "same-origin",
    });
    if (response.status === 401) return { kind: "signedOut" };
    if (response.status === 404) return { kind: "gone" };
    if (!response.ok) return { kind: "failed" };
    const parsed = copySchema.safeParse(await response.json());
    if (!parsed.success || parsed.data.id !== id) return { kind: "failed" };
    // `as`: el esquema comprobó la forma general y el resto viene de nuestro servidor
    return { kind: "ok", copy: parsed.data as unknown as ReadingCopy };
  } catch {
    return { kind: "failed" };
  }
}

const sizeOf = (copy: ReadingCopy) => new TextEncoder().encode(JSON.stringify(copy)).length;

/** Aplica lo que se bajó. Devuelve false si hay que parar (se perdió la sesión o es otra cuenta). */
async function apply(
  result: Download,
  owner: string,
  id: string,
  keep: Pick<SavedCopy, "path" | "openedAt">,
  checkedAt: number,
  { store }: Deps,
): Promise<boolean> {
  switch (result.kind) {
    case "failed":
      return true;
    case "gone":
      await store.remove([id]);
      return true;
    case "signedOut":
      await store.clear(false);
      return false;
    case "ok":
      if (result.copy.account !== owner) {
        await store.clear(true);
        return false;
      }
      await store.put({
        ...result.copy,
        path: keep.path,
        openedAt: keep.openedAt,
        bytes: sizeOf(result.copy),
        checkedAt,
      });
      return true;
  }
}

/** Guarda la página que se está visitando, si la opción está prendida. */
export async function saveVisit(
  page: { id: string; worldSlug: string; path: string },
  deps: Deps = device,
): Promise<void> {
  const owner = await deps.store.owner();
  if (!owner) return;
  const now = deps.now();
  const result = await download(page.worldSlug, page.id, deps);
  await apply(result, owner, page.id, { path: page.path, openedAt: now }, now, deps);
  if (result.kind === "ok") await deps.store.remove(toEvict(await deps.store.list(), now));
}

/**
 * Comprueba todas las copias: borra las vencidas y las que ya no se pueden ver, y vuelve a bajar las que cambiaron.
 * Devuelve false si no se pudo preguntar (conviene reintentar).
 */
export async function syncCopies(deps: Deps = device): Promise<boolean> {
  const { store } = deps;
  const owner = await store.owner();
  if (!owner) return true;
  const now = deps.now();
  const all = await store.list();
  const dropped = new Set(toEvict(all, now));
  await store.remove([...dropped]);
  const copies = all.filter((copy) => !dropped.has(copy.id));
  if (copies.length === 0) return true;

  let check: z.infer<typeof checkSchema>;
  try {
    const response = await deps.fetch("/sin-internet/comprobar", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ copies: copies.map(({ id, version }) => ({ id, version })) }),
      cache: "no-store",
      credentials: "same-origin",
    });
    if (response.status === 401) {
      await store.clear(false);
      return true;
    }
    if (!response.ok) return false;
    check = checkSchema.parse(await response.json());
  } catch {
    return false;
  }
  if (check.account !== owner) {
    await store.clear(true);
    return true;
  }

  const saved = new Map(copies.map((copy) => [copy.id, copy]));
  await store.remove(check.gone);
  await store.confirm(
    check.valid.flatMap((id) => saved.get(id) ?? []),
    now,
  );
  // De a una: no compiten con lo que la persona está abriendo. Si una falla, queda la copia anterior con su fecha vieja
  let complete = true;
  for (const { id, worldSlug } of check.changed) {
    const before = saved.get(id);
    if (!before) continue;
    const result = await download(worldSlug, id, deps);
    if (result.kind === "failed") complete = false;
    if (!(await apply(result, owner, id, before, now, deps))) return true;
  }
  return complete;
}

/** Entró esta cuenta: si lo guardado es de otra, se borra (y la opción vuelve a estar apagada). */
export async function claimDevice(account: string, { store }: Deps = device): Promise<void> {
  const owner = await store.owner();
  if (owner && owner !== account) await store.clear(true);
}

/** Se avisa en la ventana al prender la opción: la página abierta se guarda en el momento. */
export const OFFLINE_CHANGED = "wiki:sin-internet";

export async function isOfflineOn(account: string, { store }: Deps = device): Promise<boolean> {
  return (await store.owner()) === account;
}

/** Prende la opción para esta cuenta en este dispositivo, o la apaga y borra todo lo guardado. */
export async function setOffline(account: string, on: boolean, { store }: Deps = device) {
  if (!on) return store.clear(true);
  await store.start(account);
  window.dispatchEvent(new Event(OFFLINE_CHANGED));
}
