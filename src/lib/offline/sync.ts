import { z } from "zod";
import { type Answer, ask, type Deps, device, type Outcome, post } from "./ask";
import { type ImageWeight, journalImages, pageImages, sheetImages } from "./copy-images";
import { letterId, letterOf } from "./letters";
import type { JournalCopy, SheetCopy } from "./own-copy";
import {
  anythingOn,
  CHECK_BATCH,
  emptyState,
  isExpired,
  MAX_BYTES,
  MAX_COPIES,
  MAX_IMAGE_BYTES,
  type OfflineState,
  type SavedSection,
  sizeOf,
  toEvict,
} from "./policy";
import type { ReadingCopy } from "./reading-copy-shape";
import { sendRolls } from "./roll-send";
import { sendUnsent } from "./send";
import { editChanges, listChanges, pendingChanges, withChangesLock } from "./sheet-changes";
import { sendChanges } from "./sheet-send";
import { type OfflineStore, type OwnKind, type SavedCopy, type Tx, wipe } from "./store";
import { isWhole } from "./wiki-sections";

// Guardar y comprobar lo que se usa sin internet (T4 y T6a). Dos reglas mandan:
// - perder el acceso a algo, la sesión o la cuenta BORRA;
// - no poder averiguarlo (sin red, un 5xx, una respuesta que no se entiende) no borra nada: para eso está el vencimiento.

/** Cada cuánto se vuelve a comprobar toda la wiki guardada, y la ficha y el diario, si no se usó sin conexión. */
export const WIKI_EVERY_MS = 60 * 60 * 1000;
export const OWN_EVERY_MS = 5 * 60 * 1000;
/** Desde acá no hay lugar para otra imagen: se deja de probar, o cada comprobación bajaría una para tirarla. */
const FULL_BYTES = MAX_IMAGE_BYTES * 0.97;

// Lo mínimo para confiar en la respuesta; el resto lo arma el servidor y la app sin conexión lo dibuja como texto
const copySchema = z.looseObject({
  account: z.string(),
  id: z.string(),
  version: z.string(),
  title: z.string(),
  worldName: z.string(),
  worldSlug: z.string(),
  facts: z.array(z.unknown()),
  blocks: z.array(z.unknown()),
  path: z.string().optional(),
});
const checkSchema = z.object({
  account: z.string(),
  valid: z.array(z.string()),
  changed: z.array(z.object({ id: z.string(), worldSlug: z.string() })),
  gone: z.array(z.string()),
});
const lostSchema = z.object({ account: z.string(), gone: z.array(z.string()) });
const imagesSchema = z.array(z.object({ id: z.string(), bytes: z.number() }));
const weighSchema = z.object({ account: z.string(), images: imagesSchema });
const sectionSchema = z.object({
  account: z.string(),
  pages: z.array(
    z.object({
      id: z.string(),
      version: z.string(),
      bytes: z.number(),
      group: z.object({ id: z.string(), title: z.string() }).optional(),
      images: imagesSchema.optional(),
    }),
  ),
  copies: z.array(copySchema).optional(),
  next: z.string().nullable(),
});
const ownSchema = z.object({
  account: z.string(),
  format: z.number(),
  version: z.string(),
  copies: z.array(z.looseObject({ id: z.string(), worldSlug: z.string() })),
});

type Served = ReadingCopy & { path?: string };
const readDevice = (store: OfflineStore) => store.run("readonly", (tx) => tx.state());

/** Cambia lo elegido, solo si sigue siendo de esta cuenta. Sin nada prendido no queda ni el registro. */
const change = (
  account: string,
  store: OfflineStore,
  work: (state: OfflineState, tx: Tx) => Promise<OfflineState> | OfflineState,
) =>
  store.run("readwrite", async (tx) => {
    const state = await tx.state();
    if (state?.account !== account) return;
    const next = await work(state, tx);
    if (anythingOn(next)) await tx.setState(next);
    else
      await Promise.all([tx.setState(null), tx.copies.clear(), tx.own.clear(), tx.images.clear()]);
  });

const isVisited = (copy: SavedCopy) => copy.visited ?? copy.section === undefined;

/** Lo que ocupan la ficha y el diario: se descuenta del lugar de la wiki. */
const ownBytes = async (tx: Tx) => (await tx.own.all()).reduce((sum, row) => sum + row.bytes, 0);

// ——— Las páginas de la wiki ———

type Keep = Pick<SavedCopy, "openedAt"> & Partial<Pick<SavedCopy, "path" | "section" | "visited">>;

/**
 * Guarda copias recién bajadas, si lo que las pidió sigue prendido. Las de una sección que no entran por los topes se saltean
 * (devuelve false); las visitadas desplazan a las que hace más que no se abren, como en la T4.
 */
async function saveCopies(
  account: string,
  served: Served[],
  keepOf: (id: string, before: SavedCopy | undefined) => Keep,
  checkedAt: number,
  { store }: Deps,
): Promise<boolean> {
  return store.run("readwrite", async (tx) => {
    const state = await tx.state();
    if (state?.account !== account) return true;
    const saved = new Map((await tx.copies.all()).map((copy) => [copy.id, copy]));
    let bytes = [...saved.values()].reduce((sum, copy) => sum + copy.bytes, await ownBytes(tx));
    let count = saved.size;
    let fits = true;
    for (const copy of served) {
      const before = saved.get(copy.id);
      const keep = keepOf(copy.id, before);
      const inSection = state.sections.some((section) => section.id === keep.section);
      if (!inSection && !(keep.visited && state.visits)) continue;
      const size = sizeOf(copy);
      const nextBytes = bytes - (before?.bytes ?? 0) + size;
      const nextCount = count + (before ? 0 : 1);
      if (inSection && (nextBytes > MAX_BYTES || nextCount > MAX_COPIES)) {
        fits = false;
        continue;
      }
      await tx.copies.put({
        ...copy,
        path: keep.path ?? copy.path ?? `/w/${copy.worldSlug}/p/${copy.id}`,
        openedAt: keep.openedAt,
        ...(inSection && keep.section ? { section: keep.section } : {}),
        ...(inSection && before?.group ? { group: before.group } : {}),
        visited: keep.visited ?? false,
        bytes: size,
        checkedAt,
      });
      bytes = nextBytes;
      count = nextCount;
    }
    return fits;
  });
}

const evict = ({ store }: Deps, now: number) =>
  store.run("readwrite", async (tx) => {
    const taken = await ownBytes(tx);
    const drop = toEvict(await tx.copies.all(), now, taken);
    for (const id of drop) await tx.copies.delete(id);
    const old = (await tx.own.all()).filter((row) => isExpired(row, now));
    for (const row of old) await tx.own.delete(row.id);
    if (drop.length > 0 || old.length > 0) await pruneImages(tx);
    if (old.length === 0) return;
    // Sin la versión anterior el servidor las manda de nuevo, aunque no hayan cambiado
    const state = await tx.state();
    if (state) await tx.setState({ ...state, ownAt: 0, tags: {} });
  });

const removeCopies = (ids: readonly string[], { store }: Deps) =>
  store.run("readwrite", async (tx) => {
    for (const id of ids) await tx.copies.delete(id);
    // Lo que ya no puede ver, tampoco en imágenes
    if (ids.length > 0) await pruneImages(tx);
  });

const confirmCopies = (
  pages: Pick<SavedCopy, "id" | "version" | "group">[],
  now: number,
  { store }: Deps,
) =>
  store.run("readwrite", async (tx) => {
    for (const { id, version, group } of pages) {
      const saved = await tx.copies.get(id);
      if (saved?.version !== version) continue;
      const kept: SavedCopy = { ...saved, checkedAt: now };
      // La sección puede cambiar de nombre, o la página de sección, sin que cambie la página
      if (group) kept.group = group;
      else delete kept.group;
      await tx.copies.put(kept);
    }
  });

/** Vuelve a bajar una página guardada y la reemplaza (o la borra, si ya no está). */
async function refresh(
  account: string,
  page: { id: string; worldSlug: string },
  keepOf: (id: string, before: SavedCopy | undefined) => Keep,
  now: number,
  deps: Deps,
): Promise<{ outcome: Outcome; fits: boolean }> {
  const url = `/w/${encodeURIComponent(page.worldSlug)}/copia/${page.id}`;
  const answer = await ask(url, copySchema, account, deps);
  if (answer.kind === "gone") await removeCopies([page.id], deps);
  if (answer.kind !== "ok")
    return { outcome: answer.kind === "same" ? "ok" : answer.kind, fits: true };
  if (answer.data.id !== page.id) return { outcome: "failed", fits: true };
  // `as`: el esquema comprobó la forma general y el resto viene de nuestro servidor
  const served = answer.data as unknown as Served;
  return { outcome: "ok", fits: await saveCopies(account, [served], keepOf, now, deps) };
}

/** Guarda la página que se está visitando, si tiene prendido «Páginas visitadas» (la opción de la T4). */
export async function saveVisit(
  page: { id: string; worldSlug: string; path: string },
  deps: Deps = device,
): Promise<void> {
  const state = await readDevice(deps.store);
  if (!state?.visits) return;
  const now = deps.now();
  const { outcome } = await refresh(
    state.account,
    page,
    (_id, before) => ({
      path: page.path,
      openedAt: now,
      visited: true,
      ...(before?.section ? { section: before.section } : {}),
    }),
    now,
    deps,
  );
  if (outcome === "ok") await evict(deps, now);
}

/** Baja o pone al día una sección, de a tandas. `fits`: entró entera. */
async function pullSection(
  account: string,
  section: SavedSection,
  now: number,
  deps: Deps,
  onProgress?: (done: number) => void,
): Promise<{ outcome: Outcome; fits: boolean }> {
  const base = `/w/${encodeURIComponent(section.worldSlug)}/copia/seccion/${section.id}`;
  const saved = new Map(
    (await deps.store.run("readonly", (tx) => tx.copies.all())).map((copy) => [copy.id, copy]),
  );
  const fresh = ![...saved.values()].some((copy) => copy.section === section.id);
  const keepOf = (_id: string, before: SavedCopy | undefined): Keep => ({
    openedAt: before?.openedAt ?? 0,
    section: section.id,
    visited: before ? isVisited(before) : false,
  });
  const seen = new Set<string>();
  let after: string | null = null;
  let fits = true;
  do {
    const query = (copies: boolean) =>
      `${base}?${new URLSearchParams({ ...(after ? { desde: after } : {}), ...(copies ? { copias: "1" } : {}) })}`;
    let answer = await ask(query(fresh), sectionSchema, account, deps);
    if (answer.kind !== "ok") return { outcome: answer.kind === "same" ? "ok" : answer.kind, fits };
    const current = (page: { id: string; version: string }) => {
      const copy = saved.get(page.id);
      return copy?.section === section.id && copy.version === page.version;
    };
    const wanted = answer.data.pages.filter((page) => !current(page));
    // Pocas cambiadas se piden de a una; muchas, la tanda entera otra vez con sus copias
    if (!answer.data.copies && wanted.length > 5) {
      answer = await ask(query(true), sectionSchema, account, deps);
      if (answer.kind !== "ok")
        return { outcome: answer.kind === "same" ? "ok" : answer.kind, fits };
    }
    const { pages, copies, next }: z.infer<typeof sectionSchema> = answer.data;
    for (const page of pages) seen.add(page.id);
    if (copies) {
      const served = copies as unknown as Served[];
      fits = (await saveCopies(account, served, keepOf, now, deps)) && fits;
    } else {
      for (const page of wanted) {
        const result = await refresh(
          account,
          { id: page.id, worldSlug: section.worldSlug },
          keepOf,
          now,
          deps,
        );
        fits = result.fits && fits;
        if (result.outcome === "failed" || result.outcome === "stop") return { ...result, fits };
      }
    }
    await confirmCopies(pages, now, deps);
    onProgress?.(seen.size);
    after = next;
  } while (after);
  // Lo que salió de la sección (se movió, se borró o se ocultó) se va
  await dropSection(section.id, (id) => !seen.has(id), deps);
  return { outcome: "ok", fits };
}

/** Saca de una sección las páginas que elija `leaves`: se borran, salvo las que además visitó. */
const dropSection = (section: string, leaves: (id: string) => boolean, { store }: Deps) =>
  store.run("readwrite", async (tx) => {
    const visits = (await tx.state())?.visits ?? false;
    for (const copy of await tx.copies.all()) {
      if (copy.section !== section || !leaves(copy.id)) continue;
      if (visits && isVisited(copy)) {
        const kept: SavedCopy = { ...copy, visited: true };
        delete kept.section;
        delete kept.group;
        await tx.copies.put(kept);
      } else await tx.copies.delete(copy.id);
    }
    await pruneImages(tx);
  });

/** Las visitadas que no son de una sección: se borran las que ya no se pueden ver y se vuelven a bajar las que cambiaron. */
async function checkVisits(state: OfflineState, now: number, deps: Deps): Promise<Outcome> {
  const all = await deps.store.run("readonly", (tx) => tx.copies.all());
  const copies = all.filter((copy) => copy.section === undefined);
  const saved = new Map(copies.map((copy) => [copy.id, copy]));
  let outcome: Outcome = "ok";
  for (let from = 0; from < copies.length; from += CHECK_BATCH) {
    const part = copies.slice(from, from + CHECK_BATCH).map(({ id, version }) => ({ id, version }));
    const answer = await ask(
      "/sin-internet/comprobar",
      checkSchema,
      state.account,
      deps,
      post({ copies: part }),
    );
    if (answer.kind !== "ok") return answer.kind === "stop" ? "stop" : "failed";
    const { valid, changed, gone } = answer.data;
    await removeCopies(gone, deps);
    await confirmCopies(
      valid.flatMap((id) => saved.get(id) ?? []),
      now,
      deps,
    );
    // De a una: no compiten con lo que la persona está abriendo. Si una falla, queda la anterior con su fecha vieja
    for (const page of changed) {
      const before = saved.get(page.id);
      if (!before) continue;
      const result = await refresh(
        state.account,
        page,
        () => ({ ...before, visited: true }),
        now,
        deps,
      );
      if (result.outcome === "stop") return "stop";
      if (result.outcome === "failed") outcome = "failed";
    }
  }
  return outcome;
}

/** Lo barato: solo si alguna de las guardadas ya no se puede ver. */
async function dropLost(state: OfflineState, deps: Deps): Promise<Outcome> {
  const ids = (await deps.store.run("readonly", (tx) => tx.copies.all())).map((copy) => copy.id);
  if (ids.length === 0) return "ok";
  const answer = await ask(
    "/sin-internet/comprobar",
    lostSchema,
    state.account,
    deps,
    post({ pages: ids.slice(0, MAX_COPIES) }),
  );
  if (answer.kind !== "ok") return answer.kind === "stop" ? "stop" : "failed";
  await removeCopies(answer.data.gone, deps);
  return "ok";
}

// ——— Mi ficha y mi diario ———

const OWN_URL: Record<OwnKind, string> = {
  sheet: "/sin-internet/ficha",
  journal: "/sin-internet/diario",
};

/** Los cambios de la ficha que ya llegaron dejan de sumarse a la copia vieja: la nueva los trae (T6c). */
const dropDone = (account: string, deps: Deps) =>
  editChanges(account, pendingChanges, deps.changes);

/** Baja la ficha o el diario, si cambiaron. */
const pullOwn = (account: string, kind: OwnKind, now: number, deps: Deps) =>
  kind === "journal"
    ? pull(account, kind, now, deps)
    : withChangesLock(async () => {
        // Un cambio que quizá llegó y no se sabe: la ficha nueva ya podría traerlo, y se contaría dos veces
        const rows = await listChanges(account, deps.changes);
        if (rows.some((row) => row.state === "sending"))
          return { outcome: "failed" as const, fits: true };
        const result = await pull(account, kind, now, deps);
        if (result.outcome === "ok" && rows.length > 0) await dropDone(account, deps);
        return result;
      });

async function pull(
  account: string,
  kind: OwnKind,
  now: number,
  deps: Deps,
): Promise<{ outcome: Outcome; fits: boolean }> {
  const version = (await readDevice(deps.store))?.tags[kind];
  const url = version ? `${OWN_URL[kind]}?${new URLSearchParams({ version })}` : OWN_URL[kind];
  const answer = await ask(url, ownSchema, account, deps);
  if (answer.kind !== "ok" && answer.kind !== "same")
    return { outcome: answer.kind === "stop" ? "stop" : "failed", fits: true };
  let fits = true;
  await change(account, deps.store, async (state, tx) => {
    if (!state[kind]) return state; // se apagó mientras bajaba
    const rows = (await tx.own.all()).filter((row) => row.kind === kind);
    if (answer.kind === "same") {
      for (const row of rows) await tx.own.put({ ...row, checkedAt: now });
      return state;
    }
    for (const row of rows) await tx.own.delete(row.id);
    let bytes = await ownBytes(tx);
    for (const copy of answer.data.copies) {
      const size = sizeOf(copy);
      if (bytes + size > MAX_BYTES) {
        fits = false;
        continue;
      }
      bytes += size;
      const row = { account, format: answer.data.format, bytes: size, checkedAt: now };
      // `as`: el esquema comprobó la forma general y el resto viene de nuestro servidor
      if (kind === "sheet") {
        const sheet = copy as unknown as SheetCopy;
        await tx.own.put({
          ...row,
          kind,
          id: `sheet:${sheet.id}`,
          copy: sheet,
          images: sheetImages(sheet),
        });
      } else {
        const journal = copy as unknown as JournalCopy;
        await tx.own.put({
          ...row,
          kind,
          id: `journal:${journal.id}`,
          copy: journal,
          images: journalImages(journal),
        });
      }
    }
    return { ...state, tags: { ...state.tags, [kind]: answer.data.version } };
  });
  return { outcome: "ok", fits };
}

const hasReadOnly = ({ store }: Deps) =>
  store.run("readonly", async (tx) =>
    (await tx.own.all()).some((row) => row.kind === "sheet" && row.copy.readOnly),
  );

/**
 * Las que hay que tener, de la más a la menos importante: la ficha, el diario y la wiki (de lo último que se abrió). Antes que
 * todas, las letras de la ficha: son archivos chicos y van también sin imágenes.
 */
async function wantedImages(tx: Tx): Promise<Map<string, string>> {
  const state = await tx.state();
  if (!state) return new Map();
  const own = await tx.own.all();
  const of = (kind: OwnKind) => own.filter((row) => row.kind === kind);
  const pages = state.wikiImages ? await tx.copies.all() : [];
  const wanted = new Map<string, string>();
  const add = (ids: readonly string[], worldSlug: string) => {
    for (const id of ids) if (!wanted.has(id)) wanted.set(id, worldSlug);
  };
  for (const row of own)
    if (row.kind === "sheet") add((row.copy.look?.fonts ?? []).map(letterId), row.copy.worldSlug);
  for (const row of [...(state.sheetImages ? of("sheet") : []), ...of("journal")])
    add(row.images, row.copy.worldSlug);
  for (const copy of pages.sort((a, b) => b.openedAt - a.openedAt))
    add(pageImages(copy), copy.worldSlug);
  return wanted;
}

const pruneImages = async (tx: Tx) => {
  const wanted = await wantedImages(tx);
  for (const image of await tx.images.all())
    if (!wanted.has(image.id)) await tx.images.delete(image.id);
};

const smallImage = ({ fetch, shrink }: Deps, url: string) =>
  fetch(url, { credentials: "same-origin" })
    .then(async (response) => (response.ok ? shrink(await response.blob()) : null))
    .catch(() => null);

/** `total`: cuántas faltaban al empezar. */
type ImageProgress = (done: number, total: number) => void;

/**
 * Baja las imágenes que faltan, achicadas, hasta el tope; y borra las que ya no nombra nada. Si no hay lugar, las de menos
 * importancia le dejan el suyo a las de más. Devuelve false si alguna quedó afuera por el tope.
 */
async function pullImages(
  account: string,
  deps: Deps,
  onProgress?: ImageProgress,
): Promise<boolean> {
  const { wanted, sizes } = await deps.store.run("readwrite", async (tx) => {
    await pruneImages(tx);
    const images = await tx.images.all();
    return {
      wanted: [...(await wantedImages(tx))],
      sizes: new Map(images.map((image) => [image.id, image.bytes])),
    };
  });
  let bytes = [...sizes.values()].reduce((sum, size) => sum + size, 0);
  const missing = wanted.filter(([id]) => !sizes.has(id) && letterOf(id) === null).length;
  let done = 0;
  let fits = true;
  for (const [index, [id, worldSlug]] of wanted.entries()) {
    if (sizes.has(id)) continue;
    const later = wanted.slice(index + 1).flatMap(([other]) => (sizes.has(other) ? [other] : []));
    // Lleno, y nadie que le deje el lugar: no se baja para tirarla
    if (bytes > FULL_BYTES && later.length === 0) {
      fits = false;
      break;
    }
    const font = letterOf(id);
    const letter = font === null ? null : ((await deps.letter?.(font)) ?? null);
    const small =
      font === null
        ? await smallImage(deps, `/w/${encodeURIComponent(worldSlug)}/imagen/${id}`)
        : letter?.blob;
    if (font === null) onProgress?.((done += 1), missing);
    if (!small) continue;
    const leave: string[] = [];
    let after = bytes + small.size;
    while (after > MAX_IMAGE_BYTES && later.length > 0) {
      const last = later.pop()!;
      after -= sizes.get(last) ?? 0;
      leave.push(last);
    }
    if (after > MAX_IMAGE_BYTES) {
      fits = false;
      break;
    }
    const saved = await deps.store.run("readwrite", async (tx) => {
      if ((await tx.state())?.account !== account) return false;
      if (!(await wantedImages(tx)).has(id)) return false;
      for (const other of leave) await tx.images.delete(other);
      await tx.images.put({
        id,
        blob: small,
        bytes: small.size,
        ...(letter ? { weight: letter.weight } : {}),
      });
      return true;
    });
    if (!saved) continue;
    for (const other of leave) sizes.delete(other);
    sizes.set(id, small.size);
    bytes = after;
    if (leave.length > 0) fits = false;
  }
  await deps.store.run("readwrite", async (tx) => {
    const state = await tx.state();
    if (state?.account === account && (state.imagesLeft ?? false) === fits)
      await tx.setState({ ...state, imagesLeft: !fits });
  });
  return fits;
}

// ——— Todo junto ———

let running: Promise<boolean> | null = null;

/**
 * Pone al día lo guardado. Siempre pregunta si se perdió el acceso a algo; lo demás, cada tanto, salvo que se haya usado sin
 * conexión o se pida con `force`. Devuelve false si no se pudo preguntar (conviene reintentar).
 */
export function syncOffline(force = false, deps: Deps = device): Promise<boolean> {
  running ??= syncAll(force, deps).finally(() => {
    running = null;
  });
  return running;
}

async function syncAll(force: boolean, deps: Deps): Promise<boolean> {
  const state = await readDevice(deps.store);
  if (!state) return true;
  const now = deps.now();
  const { account } = state;
  await evict(deps, now);
  // Primero se envía lo escrito y recién después se baja lo nuevo, que ya lo trae (T6b)
  const send = await sendUnsent(account, deps);
  if (send.outcome === "stop") return true;
  const all = force || state.used || send.sent > 0;
  let complete = send.outcome === "ok";
  // Los cambios de la ficha esperan a que el jugador los confirme; acá solo se repite lo confirmado sin respuesta (T6c)
  const resent = await sendChanges(account, undefined, deps);
  if (resent === "stop") return true;
  if (resent === "failed") complete = false;

  let images = false;
  if (state.sheet || state.journal) {
    // Las del GM son todas las del mundo: armarlas cuesta más, y van con el ritmo de la wiki
    const every = (await hasReadOnly(deps)) ? WIKI_EVERY_MS : OWN_EVERY_MS;
    if (all || Math.abs(now - state.ownAt) > every) {
      let pulled = true;
      // Si lo escrito no se pudo enviar, el diario espera: ya podría traerlo, y se vería dos veces
      const kinds = (["sheet", "journal"] as const).filter(
        (kind) => state[kind] && (kind === "sheet" || send.outcome === "ok"),
      );
      if (send.outcome !== "ok") pulled = false;
      for (const kind of kinds) {
        const { outcome } = await pullOwn(account, kind, now, deps);
        if (outcome === "stop") return true;
        if (outcome === "failed") complete = pulled = false;
      }
      if (pulled) await change(account, deps.store, (one) => ({ ...one, ownAt: now }));
      images = true;
    }
  }

  if (state.visits || state.sections.length > 0) {
    if (all || Math.abs(now - state.wikiAt) > WIKI_EVERY_MS) {
      let done = true;
      let partial = false;
      const visits = await checkVisits(state, now, deps);
      if (visits === "stop") return true;
      if (visits === "failed") done = false;
      for (const section of state.sections) {
        const { outcome, fits } = await pullSection(account, section, now, deps);
        if (outcome === "stop") return true;
        if (outcome === "failed") done = false;
        if (outcome === "gone") await untick(account, section.id, deps);
        if (!fits) partial = true;
      }
      if (done) await change(account, deps.store, (one) => ({ ...one, wikiAt: now, partial }));
      else complete = false;
      images = true;
    } else {
      const lost = await dropLost(state, deps);
      if (lost === "stop") return true;
      if (lost === "failed") complete = false;
    }
  }
  // Al final: primero el texto de todo
  if (images) await pullImages(account, deps);
  if (complete && state.used) await change(account, deps.store, (one) => ({ ...one, used: false }));
  return complete;
}

// ——— La pantalla «Usar sin internet» ———

/** `later`: quedó prendido pero no se pudo terminar de bajar; se completa solo cuando haya conexión. */
export type Saved = "ok" | "partial" | "later" | "gone" | "stop";

const result = ({ outcome, fits }: { outcome: Outcome; fits: boolean }): Saved =>
  outcome === "ok" ? (fits ? "ok" : "partial") : outcome === "failed" ? "later" : outcome;

/** Prende algo: si el dispositivo no era de esta cuenta, empieza vacío. */
const turnOn = async (
  account: string,
  { store }: Deps,
  work: (state: OfflineState, tx: Tx) => Promise<OfflineState> | OfflineState,
) => {
  if ((await readDevice(store))?.account !== account) await wipe(store);
  await store.run("readwrite", async (tx) =>
    tx.setState(await work((await tx.state()) ?? emptyState(account), tx)),
  );
};

type Options = {
  /** Si va con imágenes (la ficha o la wiki), cuando se elige antes de prenderla. */
  images?: boolean;
  /** Cuántas páginas y cuántas imágenes van. */
  onProgress?: (done: number) => void;
  onImages?: ImageProgress;
};

export async function setOwn(
  account: string,
  kind: OwnKind,
  on: boolean,
  { images, onImages }: Options = {},
  deps: Deps = device,
): Promise<Saved> {
  if (!on) {
    await change(account, deps.store, async (state, tx) => {
      for (const row of await tx.own.all()) if (row.kind === kind) await tx.own.delete(row.id);
      await pruneImages(tx);
      return { ...state, [kind]: false, tags: { ...state.tags, [kind]: undefined } };
    });
    return "ok";
  }
  await turnOn(account, deps, (state) => ({
    ...state,
    [kind]: true,
    ownAt: 0,
    ...(kind === "sheet" && images !== undefined ? { sheetImages: images } : {}),
  }));
  const pulled = await pullOwn(account, kind, deps.now(), deps);
  if (pulled.outcome === "ok") await pullImages(account, deps, onImages);
  return result(pulled);
}

async function untick(account: string, section: string, deps: Deps) {
  await dropSection(section, () => true, deps);
  await change(account, deps.store, (state) => ({
    ...state,
    sections: state.sections.filter((one) => one.id !== section),
  }));
}

export async function setSection(
  account: string,
  section: SavedSection,
  on: boolean,
  { images, onProgress, onImages }: Options = {},
  deps: Deps = device,
): Promise<Saved> {
  if (!on) {
    await untick(account, section.id, deps);
    return "ok";
  }
  await turnOn(account, deps, async (state, tx) => {
    // «Toda la wiki» reemplaza a las secciones de ese mundo: lo que ya estaba bajado pasa a ser suyo
    const replaced = new Set(
      state.sections
        .filter((one) => isWhole(section.id) && one.worldSlug === section.worldSlug)
        .map((one) => one.id),
    );
    if (replaced.size > 0)
      for (const copy of await tx.copies.all())
        if (copy.section && replaced.has(copy.section))
          await tx.copies.put({ ...copy, section: section.id });
    return {
      ...state,
      ...(images === undefined ? {} : { wikiImages: images }),
      wikiAt: 0,
      sections: [
        ...state.sections.filter((one) => one.id !== section.id && !replaced.has(one.id)),
        section,
      ],
    };
  });
  const pulled = await pullSection(account, section, deps.now(), deps, onProgress);
  if (pulled.outcome === "gone") await untick(account, section.id, deps);
  if (!pulled.fits) await change(account, deps.store, (state) => ({ ...state, partial: true }));
  if (pulled.outcome === "ok") await pullImages(account, deps, onImages);
  return result(pulled);
}

/** Prende o apaga las imágenes de la ficha o de la wiki, con esa parte ya guardada. */
export async function setImages(
  account: string,
  part: "sheet" | "wiki",
  on: boolean,
  { onImages }: Options = {},
  deps: Deps = device,
): Promise<Saved> {
  await change(account, deps.store, async (state, tx) => {
    const next = { ...state, [part === "sheet" ? "sheetImages" : "wikiImages"]: on };
    await tx.setState(next);
    await pruneImages(tx);
    return next;
  });
  await pullImages(account, deps, onImages);
  return "ok";
}

/** Apaga «Páginas visitadas» y borra las que no son de una sección tildada. */
export const stopVisits = (account: string, { store }: Deps = device) =>
  change(account, store, async (state, tx) => {
    for (const copy of await tx.copies.all()) {
      if (copy.section === undefined) await tx.copies.delete(copy.id);
      else await tx.copies.put({ ...copy, visited: false });
    }
    await pruneImages(tx);
    return { ...state, visits: false };
  });

export type SectionWeight = { bytes: number; images: ImageWeight[] };

/** Cuánto ocupan las imágenes de la ficha, más o menos, sin guardar nada. Null si no se pudo calcular. */
export async function sheetWeight(
  account: string,
  deps: Deps = device,
): Promise<ImageWeight[] | null> {
  const answer = await ask(`${OWN_URL.sheet}?medir=1`, weighSchema, account, deps);
  return answer.kind === "ok" ? answer.data.images : null;
}

/** Cuánto ocupa una sección y, más o menos, sus imágenes, sin guardar nada. Null si no se pudo calcular. */
export async function sectionWeight(
  account: string,
  section: Pick<SavedSection, "id" | "worldSlug">,
  deps: Deps = device,
): Promise<SectionWeight | null> {
  let after: string | null = null;
  let bytes = 0;
  const images: ImageWeight[] = [];
  do {
    const query: string = `?${new URLSearchParams({ medir: "1", ...(after ? { desde: after } : {}) })}`;
    const answer: Answer<z.infer<typeof sectionSchema>> = await ask(
      `/w/${encodeURIComponent(section.worldSlug)}/copia/seccion/${section.id}${query}`,
      sectionSchema,
      account,
      deps,
    );
    if (answer.kind !== "ok") return null;
    bytes += answer.data.pages.reduce((sum, page) => sum + page.bytes, 0);
    images.push(...answer.data.pages.flatMap((page) => page.images ?? []));
    after = answer.data.next;
  } while (after);
  return { bytes, images };
}

export type OfflineUsage = { pages: number; text: number; images: number };

/** Qué hay elegido y cuánto ocupa, para esta cuenta. */
export const readOffline = (
  account: string,
  { store }: Deps = device,
): Promise<{ state: OfflineState; usage: OfflineUsage }> =>
  store.run("readonly", async (tx) => {
    const state = await tx.state();
    if (state?.account !== account)
      return { state: emptyState(account), usage: { pages: 0, text: 0, images: 0 } };
    const [copies, own, images] = [
      await tx.copies.all(),
      await ownBytes(tx),
      await tx.images.all(),
    ];
    return {
      state,
      usage: {
        pages: copies.length,
        text: copies.reduce((sum, copy) => sum + copy.bytes, own),
        images: images
          .filter((image) => letterOf(image.id) === null)
          .reduce((sum, image) => sum + image.bytes, 0),
      },
    };
  });

/** Entró esta cuenta: si lo guardado es de otra, se borra (y todo vuelve a estar apagado). */
export async function claimDevice(account: string, { store }: Deps = device): Promise<void> {
  const state = await readDevice(store);
  if (state && state.account !== account) await wipe(store);
  else if (state?.closed) await change(account, store, (one) => ({ ...one, closed: false }));
}

/**
 * Entró esta cuenta: se envía lo que escribió sin conexión, aunque ya no guarde nada acá, y se pone al día lo demás.
 * `onChanges`: cuántos cambios de la ficha esperan que los confirme (T6c); se sabe antes de bajar nada.
 */
export async function arrive(
  account: string,
  onWaiting: (waiting: { changes: number; rolls: number }) => void = () => {},
  deps: Deps = device,
): Promise<void> {
  await claimDevice(account, deps);
  const { outcome, sent } = await sendUnsent(account, deps);
  if (outcome === "stop") return;
  const rolls = await sendRolls(account, deps);
  if (rolls.outcome === "stop") return;
  if ((await sendChanges(account, undefined, deps)) === "stop") return;
  onWaiting({
    changes: pendingChanges(await listChanges(account, deps.changes)).length,
    rolls: rolls.refused,
  });
  await syncOffline(sent > 0, deps);
  if (!(await readDevice(deps.store))?.sheet) await dropDone(account, deps);
}

/**
 * Aplica los cambios de la ficha que el jugador confirmó, y recién después baja la ficha nueva (T6c). Sin la ficha guardada en
 * este dispositivo no hay nada que bajar.
 */
export async function applyChanges(
  account: string,
  ids: ReadonlySet<string>,
  deps: Deps = device,
): Promise<"ok" | "failed" | "stop"> {
  const sent = await sendChanges(account, ids, deps);
  if (sent === "stop") return sent;
  if ((await readDevice(deps.store))?.sheet) await pullOwn(account, "sheet", deps.now(), deps);
  else await dropDone(account, deps);
  return sent;
}

/** Las fichas como están ahora en la web, para mostrar qué cambió mientras tanto. Null si no se pudo preguntar. */
export async function freshSheets(
  account: string,
  deps: Deps = device,
): Promise<SheetCopy[] | null> {
  const answer = await ask(OWN_URL.sheet, ownSchema, account, deps);
  return answer.kind === "ok" ? (answer.data.copies as unknown as SheetCopy[]) : null;
}
