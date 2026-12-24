import { describe, expect, it } from "vitest";
import {
  emptyState,
  MAX_AGE_MS,
  MAX_BYTES,
  MAX_IMAGE_BYTES,
  type OfflineState,
  readState,
} from "./policy";
import type { Table } from "./idb";
import type { OfflineStore, SavedCopy, SavedImage, SavedOwn } from "./store";
import type { SheetChange } from "./sheet-changes";
import type { OfflineRoll } from "./rolls";
import { wholeId } from "./wiki-sections";
import { memoryRows, memoryUnsent } from "./unsent.fixture";
import {
  applyChanges,
  claimDevice,
  OWN_EVERY_MS,
  readOffline,
  saveVisit,
  sectionWeight,
  setImages,
  setOwn,
  setSection,
  stopVisits,
  syncOffline,
  WIKI_EVERY_MS,
} from "./sync";

const NOW = 1_800_000_000_000;
const ANA = "ana";
const BRUNO = "bruno";
const served = (id: string, over: object = {}) => ({
  account: ANA,
  id,
  version: "v1",
  title: `Página ${id}`,
  worldName: "Eldoria",
  worldSlug: "eldoria",
  facts: [],
  blocks: [],
  ...over,
});
const saved = (id: string, over: object = {}): SavedCopy => ({
  ...served(id),
  path: `/w/eldoria/p/${id}`,
  bytes: 10,
  checkedAt: NOW - 1000,
  openedAt: NOW - 1000,
  ...over,
});

/** El mismo contrato que `deviceStore`, en memoria. `on`: qué tiene prendido (null = nada). */
function memoryStore(
  on: Partial<OfflineState> | null,
  { copies = [], own = [], images = [] }: Partial<Rows> = {},
) {
  const data = {
    state: on && { ...emptyState(ANA), ...on },
    copies: new Map(copies.map((row) => [row.id, row])),
    own: new Map(own.map((row) => [row.id, row])),
    images: new Map(images.map((row) => [row.id, row])),
  };
  const table = <T extends { id: string }>(rows: Map<string, T>): Table<T> => ({
    all: async () => [...rows.values()],
    get: async (id) => rows.get(id),
    put: async (row) => rows.set(row.id, row),
    delete: async (id) => rows.delete(id),
    clear: async () => rows.clear(),
  });
  const store: OfflineStore = {
    run: (_mode, work) =>
      work({
        state: async () => data.state,
        setState: async (state) => {
          data.state = state;
        },
        copies: table(data.copies),
        own: table(data.own),
        images: table(data.images),
      }),
  };
  return { store, data, ids: () => [...data.copies.keys()] };
}
type Rows = { copies: SavedCopy[]; own: SavedOwn[]; images: SavedImage[] };

/** Un servidor de mentira: qué responde cada dirección (un número = ese estado; "caída" = sin red). */
function server(answers: Record<string, object | number | "caída">) {
  const asked: string[] = [];
  const sent: unknown[] = [];
  const fetchFn = (async (url: string, init?: RequestInit) => {
    asked.push(url);
    if (init?.body) sent.push(JSON.parse(String(init.body)));
    const answer = answers[url] ?? 404;
    if (answer === "caída") throw new TypeError("Failed to fetch");
    return typeof answer === "number"
      ? new Response(null, { status: answer })
      : Response.json(answer);
  }) as typeof fetch;
  return { fetch: fetchFn, asked, sent };
}

const CHECK = "/sin-internet/comprobar";
const copyUrl = (id: string) => `/w/eldoria/copia/${id}`;
const visit = (id: string) => ({ id, worldSlug: "eldoria", path: `/w/eldoria/p/${id}` });
const now = () => NOW;
/** Las imágenes de mentira pesan lo que dice `imageSize`. */
let imageSize = 100;
const shrink = async () => ({ size: imageSize }) as Blob;
/** Nada escrito sin conexión (eso es send.test.ts). */
const unsent = memoryUnsent().store;
const changes = memoryRows<SheetChange>().store;
const rolls = memoryRows<OfflineRoll>().store;
const VISITS = { visits: true };

describe("saveVisit", () => {
  it("sin «Páginas visitadas» ni siquiera pide la copia", async () => {
    for (const on of [null, { sheet: true }]) {
      const { store, ids } = memoryStore(on);
      const web = server({ [copyUrl("a")]: served("a") });
      await saveVisit(visit("a"), { store, now, unsent, changes, rolls, shrink, fetch: web.fetch });
      expect(web.asked).toEqual([]);
      expect(ids()).toEqual([]);
    }
  });

  it("guarda la página con su dirección y su fecha", async () => {
    const { store, data } = memoryStore(VISITS);
    const web = server({ [copyUrl("a")]: served("a") });
    await saveVisit(visit("a"), { store, now, unsent, changes, rolls, shrink, fetch: web.fetch });
    expect(data.copies.get("a")).toMatchObject({
      path: "/w/eldoria/p/a",
      checkedAt: NOW,
      openedAt: NOW,
      visited: true,
    });
    expect(data.copies.get("a")!.bytes).toBeGreaterThan(50);
  });

  it("si la respuesta es de otra cuenta borra lo de la anterior y no guarda nada", async () => {
    const { store, data, ids } = memoryStore(VISITS, { copies: [saved("a")] });
    const web = server({ [copyUrl("b")]: served("b", { account: BRUNO }) });
    await saveVisit(visit("b"), { store, now, unsent, changes, rolls, shrink, fetch: web.fetch });
    expect(ids()).toEqual([]);
    expect(data.state).toBeNull();
  });

  it("si se cierra la sesión mientras baja, no se guarda", async () => {
    const { store, data, ids } = memoryStore(VISITS);
    const slow = (async () => {
      data.state = null;
      return Response.json(served("a"));
    }) as typeof fetch;
    await saveVisit(visit("a"), { store, now, unsent, changes, rolls, shrink, fetch: slow });
    expect(ids()).toEqual([]);
  });

  it("404 borra la copia; sin red o con un 503 queda como estaba", async () => {
    const { store, ids } = memoryStore(VISITS, { copies: [saved("a"), saved("b"), saved("c")] });
    const web = server({ [copyUrl("a")]: 404, [copyUrl("b")]: "caída", [copyUrl("c")]: 503 });
    for (const id of ["a", "b", "c"]) {
      await saveVisit(visit(id), { store, now, unsent, changes, rolls, shrink, fetch: web.fetch });
    }
    expect(ids()).toEqual(["b", "c"]);
  });
});

describe("syncOffline: páginas visitadas (lo de la T4)", () => {
  it("quien tenía la opción de la T4 la conserva", () => {
    expect(readState({ account: ANA })).toMatchObject({ visits: true, sheet: false, sections: [] });
    expect(readState(undefined)).toBeNull();
  });

  it("renueva las que valen, vuelve a bajar las que cambiaron y borra las que ya no están", async () => {
    const { store, data, ids } = memoryStore(VISITS, {
      copies: [saved("a"), saved("b"), saved("c")],
    });
    const web = server({
      [CHECK]: {
        account: ANA,
        valid: ["a"],
        changed: [{ id: "b", worldSlug: "eldoria" }],
        gone: ["c"],
      },
      [copyUrl("b")]: served("b", { version: "v2" }),
    });
    expect(
      await syncOffline(false, { store, now, unsent, changes, rolls, shrink, fetch: web.fetch }),
    ).toBe(true);
    expect(ids()).toEqual(["a", "b"]);
    expect(data.copies.get("a")!.checkedAt).toBe(NOW);
    // La que cambió conserva cuándo se abrió por última vez
    expect(data.copies.get("b")).toMatchObject({ version: "v2", openedAt: NOW - 1000 });
    expect(data.state!.wikiAt).toBe(NOW);
  });

  it("si una que cambió no se puede bajar, queda con su fecha vieja y pide reintentar", async () => {
    const { store, data } = memoryStore(VISITS, { copies: [saved("b")] });
    const web = server({
      [CHECK]: { account: ANA, valid: [], changed: [{ id: "b", worldSlug: "eldoria" }], gone: [] },
      [copyUrl("b")]: "caída",
    });
    expect(
      await syncOffline(false, { store, now, unsent, changes, rolls, shrink, fetch: web.fetch }),
    ).toBe(false);
    expect(data.copies.get("b")!.checkedAt).toBe(NOW - 1000);
  });

  it("sin red, con un 5xx o con una respuesta rara no borra nada", async () => {
    for (const answer of ["caída", 500, 503, 404, { hola: 1 }] as const) {
      const { store, ids } = memoryStore(VISITS, { copies: [saved("a")] });
      const web = server({ [CHECK]: answer });
      expect(
        await syncOffline(false, { store, now, unsent, changes, rolls, shrink, fetch: web.fetch }),
      ).toBe(false);
      expect(ids()).toEqual(["a"]);
    }
  });

  it("borra lo vencido aunque no haya red", async () => {
    const old = NOW - MAX_AGE_MS - 1;
    const { store, data, ids } = memoryStore(
      { ...VISITS, sheet: true, tags: { sheet: "s1" } },
      {
        copies: [saved("vieja", { checkedAt: old }), saved("a")],
        own: [{ ...ownRow("sheet:s"), checkedAt: old }],
        images: [{ id: "foto", blob: await shrink(), bytes: 1 }],
      },
    );
    const web = server({ [CHECK]: "caída", "/sin-internet/ficha": "caída" });
    await syncOffline(false, { store, now, unsent, changes, rolls, shrink, fetch: web.fetch });
    expect(ids()).toEqual(["a"]);
    expect(data.own.size).toBe(0);
    expect(data.images.size).toBe(0);
    // Y se pide entera la próxima vez: con la versión vieja, el servidor diría «sigue igual»
    expect(web.asked).toContain("/sin-internet/ficha");
  });

  it("sin sesión borra todo y recuerda lo elegido; con otra cuenta, además lo apaga", async () => {
    const lost = memoryStore(VISITS, { copies: [saved("a")], own: [ownRow("sheet:s")] });
    await syncOffline(false, {
      ...lost,
      now,
      unsent,
      changes,
      rolls,
      shrink,
      fetch: server({ [CHECK]: 401 }).fetch,
    });
    expect(lost.ids()).toEqual([]);
    expect(lost.data.own.size).toBe(0);
    expect(lost.data.state?.visits).toBe(true);

    const other = memoryStore(VISITS, { copies: [saved("a")] });
    const answer = { account: BRUNO, valid: ["a"], changed: [], gone: [] };
    await syncOffline(false, {
      ...other,
      now,
      unsent,
      changes,
      rolls,
      shrink,
      fetch: server({ [CHECK]: answer }).fetch,
    });
    expect(other.ids()).toEqual([]);
    expect(other.data.state).toBeNull();
  });
});

const SECTION = { id: "sec", title: "Lugares", worldSlug: "eldoria", worldName: "Eldoria" };
const SECTION_URL = "/w/eldoria/copia/seccion/sec";
const listed = (id: string, version = "v1") => ({ id, version, bytes: 200 });
const inSection = (id: string, over: object = {}) =>
  saved(id, { section: "sec", visited: false, ...over });

describe("secciones", () => {
  it("al tildarla baja todas sus páginas, de a tandas, y cuenta el avance", async () => {
    const { store, data, ids } = memoryStore(null);
    const web = server({
      [`${SECTION_URL}?copias=1`]: {
        account: ANA,
        pages: [listed("a")],
        copies: [served("a", { path: "/w/eldoria/p/faro" })],
        next: "a",
      },
      [`${SECTION_URL}?desde=a&copias=1`]: {
        account: ANA,
        pages: [listed("b")],
        copies: [served("b")],
        next: null,
      },
    });
    const progress: number[] = [];
    const deps = { store, now, unsent, changes, rolls, shrink, fetch: web.fetch };
    expect(
      await setSection(ANA, SECTION, true, { onProgress: (done) => progress.push(done) }, deps),
    ).toBe("ok");
    expect(ids()).toEqual(["a", "b"]);
    expect(progress).toEqual([1, 2]);
    expect(data.copies.get("a")).toMatchObject({ path: "/w/eldoria/p/faro", section: "sec" });
    expect(data.state!.sections).toEqual([SECTION]);
  });

  it("lo que no entra por el tope no se guarda, y lo avisa sin borrar lo demás", async () => {
    const { store, data, ids } = memoryStore(VISITS, {
      copies: [saved("visitada", { bytes: MAX_BYTES - 10 })],
    });
    const web = server({
      [`${SECTION_URL}?copias=1`]: {
        account: ANA,
        pages: [listed("a")],
        copies: [served("a")],
        next: null,
      },
    });
    const deps = { store, now, unsent, changes, rolls, shrink, fetch: web.fetch };
    expect(await setSection(ANA, SECTION, true, undefined, deps)).toBe("partial");
    expect(ids()).toEqual(["visitada"]);
    expect(data.state!.partial).toBe(true);
  });

  it("al ponerla al día baja lo que cambió y borra lo que salió de la sección", async () => {
    const { store, data, ids } = memoryStore(
      { sections: [SECTION] },
      { copies: [inSection("a"), inSection("b"), inSection("oculta")] },
    );
    const web = server({
      [SECTION_URL + "?"]: {
        account: ANA,
        pages: [listed("a"), listed("b", "v2")],
        next: null,
      },
      [copyUrl("b")]: served("b", { version: "v2" }),
    });
    expect(
      await syncOffline(false, { store, now, unsent, changes, rolls, shrink, fetch: web.fetch }),
    ).toBe(true);
    expect(ids()).toEqual(["a", "b"]);
    expect(data.copies.get("a")!.checkedAt).toBe(NOW);
    expect(data.copies.get("b")!.version).toBe("v2");
  });

  it("si la sección ya no está para esta persona, se destilda y se borra", async () => {
    const { store, data, ids } = memoryStore({ sections: [SECTION] }, { copies: [inSection("a")] });
    await syncOffline(false, {
      store,
      now,
      unsent,
      changes,
      rolls,
      shrink,
      fetch: server({}).fetch,
    });
    expect(ids()).toEqual([]);
    expect(data.state).toBeNull();
  });

  it("recién comprobada solo pregunta si perdió algo; si se usó sin conexión, comprueba todo", async () => {
    const recent = { sections: [SECTION], wikiAt: NOW - WIKI_EVERY_MS + 1 };
    const cheap = memoryStore(recent, { copies: [inSection("a"), inSection("b")] });
    const lost = server({ [CHECK]: { account: ANA, gone: ["b"] } });
    expect(
      await syncOffline(false, {
        ...cheap,
        now,
        unsent,
        changes,
        rolls,
        shrink,
        fetch: lost.fetch,
      }),
    ).toBe(true);
    expect(lost.asked).toEqual([CHECK]);
    expect(lost.sent).toEqual([{ pages: ["a", "b"] }]);
    expect(cheap.ids()).toEqual(["a"]);

    const used = memoryStore({ ...recent, used: true }, { copies: [inSection("a")] });
    const full = server({
      [SECTION_URL + "?"]: { account: ANA, pages: [listed("a")], next: null },
    });
    expect(
      await syncOffline(false, { ...used, now, unsent, changes, rolls, shrink, fetch: full.fetch }),
    ).toBe(true);
    expect(full.asked).toEqual([SECTION_URL + "?"]);
    expect(used.data.state!.used).toBe(false);
  });

  it("destildarla borra lo suyo, salvo lo que además se visitó con la opción de la T4", async () => {
    const { store, data, ids } = memoryStore(
      { ...VISITS, sections: [SECTION] },
      { copies: [inSection("a"), inSection("b", { visited: true }), saved("c")] },
    );
    const deps = { store, now, unsent, changes, rolls, shrink, fetch: server({}).fetch };
    expect(await setSection(ANA, SECTION, false, undefined, deps)).toBe("ok");
    expect(ids()).toEqual(["b", "c"]);
    expect(data.copies.get("b")).not.toHaveProperty("section");
    expect(data.state!.sections).toEqual([]);
  });

  it("«Toda la wiki» reemplaza a las secciones de ese mundo, sin bajar de nuevo lo que ya está", async () => {
    const other = { ...SECTION, id: "otro", worldSlug: "umbral", worldName: "Umbral" };
    const { store, data, ids } = memoryStore(
      { sections: [SECTION, other] },
      { copies: [inSection("a"), inSection("z", { section: "otro" })] },
    );
    const whole = { ...SECTION, id: wholeId("w"), title: "Toda la wiki" };
    const group = { id: "sec", title: "Lugares" };
    const web = server({
      [`/w/eldoria/copia/seccion/${whole.id}?`]: {
        account: ANA,
        pages: [{ ...listed("a"), group }, listed("suelta")],
        next: null,
      },
      [copyUrl("suelta")]: served("suelta"),
    });
    const deps = { store, now, unsent, changes, rolls, shrink, fetch: web.fetch };
    expect(await setSection(ANA, whole, true, undefined, deps)).toBe("ok");
    expect(web.asked).not.toContain(copyUrl("a"));
    expect(ids()).toEqual(["a", "z", "suelta"]);
    expect(data.copies.get("a")).toMatchObject({ section: whole.id, group });
    expect(data.copies.get("suelta")).not.toHaveProperty("group");
    expect(data.state!.sections).toEqual([other, whole]);

    expect(await setSection(ANA, whole, false, undefined, deps)).toBe("ok");
    expect(ids()).toEqual(["z"]);
  });

  it("calcula cuánto ocupa sin guardar nada", async () => {
    const { store, data, ids } = memoryStore(null);
    const web = server({
      [`${SECTION_URL}?medir=1`]: {
        account: ANA,
        pages: [{ ...listed("a"), images: [{ id: "foto", bytes: 7 }] }],
        next: "a",
      },
      [`${SECTION_URL}?medir=1&desde=a`]: { account: ANA, pages: [listed("b")], next: null },
    });
    expect(
      await sectionWeight(ANA, SECTION, {
        store,
        now,
        unsent,
        changes,
        rolls,
        shrink,
        fetch: web.fetch,
      }),
    ).toEqual({ bytes: 400, images: [{ id: "foto", bytes: 7 }] });
    expect(ids()).toEqual([]);
    expect(data.state).toBeNull();
  });
});

const SHEET_URL = "/sin-internet/ficha";
const PHOTO_URL = "/w/eldoria/imagen/foto";
const sheetCopy = (id: string, fonts: string[] = []) => ({
  id,
  worldSlug: "eldoria",
  name: `Ficha ${id}`,
  portrait: "foto",
  cover: null,
  look: { vars: {}, fonts, scene: null },
  notes: [],
  tabs: [],
  items: [],
  abilities: [],
});
function ownRow(id: string): SavedOwn {
  const row = {
    id,
    kind: "sheet",
    account: ANA,
    format: 1,
    bytes: 10,
    checkedAt: NOW - 1000,
    copy: sheetCopy("s"),
    images: ["foto"],
  };
  return row as unknown as SavedOwn;
}
const sheets = (version: string, ...ids: string[]) => ({
  account: ANA,
  format: 1,
  version,
  copies: ids.map((id) => sheetCopy(id)),
});

describe("mi ficha", () => {
  it("al prenderla se guarda con sus imágenes; al apagarla no queda nada", async () => {
    const { store, data } = memoryStore(null);
    const web = server({ [SHEET_URL]: sheets("s1", "s"), [PHOTO_URL]: {} });
    const deps = { store, now, unsent, changes, rolls, shrink, fetch: web.fetch };
    expect(await setOwn(ANA, "sheet", true, {}, deps)).toBe("ok");
    expect([...data.own.keys()]).toEqual(["sheet:s"]);
    expect([...data.images.keys()]).toEqual(["foto"]);
    expect(data.state).toMatchObject({ sheet: true, journal: false, tags: { sheet: "s1" } });

    expect(await setOwn(ANA, "sheet", false, {}, deps)).toBe("ok");
    expect([data.own.size, data.images.size, data.state]).toEqual([0, 0, null]);
  });

  it("una imagen que pasa el tope no se guarda", async () => {
    const { store, data } = memoryStore(null);
    const web = server({ [SHEET_URL]: sheets("s1", "s"), [PHOTO_URL]: {} });
    imageSize = MAX_IMAGE_BYTES + 1;
    try {
      await setOwn(
        ANA,
        "sheet",
        true,
        {},
        {
          store,
          now,
          unsent,
          changes,
          rolls,
          shrink,
          fetch: web.fetch,
        },
      );
    } finally {
      imageSize = 100;
    }
    expect(data.own.size).toBe(1);
    expect(data.images.size).toBe(0);
  });

  it("si sigue igual solo renueva la fecha; si ya no la tiene, se borra", async () => {
    const on = { sheet: true, tags: { sheet: "s1" }, ownAt: NOW - OWN_EVERY_MS - 1 };
    const same = memoryStore(on, { own: [ownRow("sheet:s")] });
    const equal = server({});
    equal.fetch = (async (url: string) => {
      equal.asked.push(url);
      return new Response(null, { status: url.startsWith(SHEET_URL) ? 304 : 404 });
    }) as typeof fetch;
    expect(
      await syncOffline(false, {
        ...same,
        now,
        unsent,
        changes,
        rolls,
        shrink,
        fetch: equal.fetch,
      }),
    ).toBe(true);
    expect(equal.asked[0]).toBe(`${SHEET_URL}?version=s1`);
    expect(same.data.own.get("sheet:s")!.checkedAt).toBe(NOW);

    const lost = memoryStore(on, { own: [ownRow("sheet:s")] });
    const none = server({ [`${SHEET_URL}?version=s1`]: sheets("s2") });
    expect(
      await syncOffline(false, { ...lost, now, unsent, changes, rolls, shrink, fetch: none.fetch }),
    ).toBe(true);
    expect(lost.data.own.size).toBe(0);
  });
});

describe("con imágenes", () => {
  const imageUrl = (id: string) => `/w/eldoria/imagen/${id}`;
  const picture = (id: string) => ({ id, blob: { size: 10 } as Blob, bytes: 10 });
  const pageWith = (id: string, asset: string, over: object = {}) =>
    inSection(id, { blocks: [{ kind: "image", asset }], ...over });
  const setup = (state: Partial<OfflineState>, rows: Partial<Rows>, answers = {}) => {
    const { store, data } = memoryStore(state, rows);
    const web = server({
      [PHOTO_URL]: {},
      [imageUrl("mapa")]: {},
      [imageUrl("vista")]: {},
      ...answers,
    });
    const deps = { store, now, unsent, changes, rolls, shrink, fetch: web.fetch };
    return { deps, web, data, images: () => [...data.images.keys()] };
  };

  it("la wiki las trae solo si se prende; al apagarla quedan las de la ficha", async () => {
    const { deps, data, images } = setup(
      { sheet: true, sections: [SECTION] },
      { own: [ownRow("sheet:s")], copies: [pageWith("a", "mapa")], images: [picture("foto")] },
    );
    const seen: number[][] = [];
    const onImages = (...progress: number[]) => seen.push(progress);
    await setImages(ANA, "wiki", true, { onImages }, deps);
    expect(images()).toEqual(["foto", "mapa"]);
    expect(seen).toEqual([[1, 1]]);
    await setImages(ANA, "wiki", false, {}, deps);
    expect(images()).toEqual(["foto"]);
    await setImages(ANA, "sheet", false, {}, deps);
    expect(images()).toEqual([]);
    expect(data.state).toMatchObject({ sheet: true, sheetImages: false, wikiImages: false });
  });

  it("las letras de la ficha se guardan aunque vaya sin imágenes, y no se cuentan como una", async () => {
    const own = { ...ownRow("sheet:s"), copy: sheetCopy("s", ["lora", "rara"]) } as unknown;
    const { deps, data, images } = setup(
      { sheet: true, sheetImages: false },
      { own: [own as SavedOwn] },
    );
    const letter = async (font: string) =>
      font === "lora" ? { blob: await shrink(), weight: "400 700" } : null;
    const seen: number[][] = [];
    const onImages = (...progress: number[]) => seen.push(progress);
    await setImages(ANA, "sheet", false, { onImages }, { ...deps, letter });
    expect(images()).toEqual(["letra:lora"]);
    expect(data.images.get("letra:lora")).toMatchObject({ weight: "400 700" });
    expect(seen).toEqual([]);
    expect((await readOffline(ANA, deps)).usage.images).toBe(0);
  });

  it("si ya no puede ver una página, su imagen se borra con ella", async () => {
    const { deps, images } = setup(
      { sections: [SECTION], wikiImages: true, wikiAt: NOW },
      {
        copies: [pageWith("a", "mapa"), pageWith("b", "vista")],
        images: [picture("mapa"), picture("vista")],
      },
      { [CHECK]: { account: ANA, gone: ["a"] } },
    );
    await syncOffline(false, deps);
    expect(images()).toEqual(["vista"]);
  });

  it("el tope suma las dos: sin lugar, las de la wiki le dejan el suyo a las de la ficha", async () => {
    const big = MAX_IMAGE_BYTES * 0.6;
    const { deps, data, images } = setup(
      { sheet: true, sheetImages: false, sections: [SECTION], wikiImages: true },
      {
        own: [ownRow("sheet:s")],
        copies: [pageWith("a", "mapa")],
        images: [{ ...picture("mapa"), bytes: big }],
      },
    );
    imageSize = big;
    try {
      await setImages(ANA, "sheet", true, {}, deps);
      expect(images()).toEqual(["foto"]);
      expect(data.state!.imagesLeft).toBe(true);
    } finally {
      imageSize = 100;
    }
  });
});

describe("los cambios de la ficha sin conexión", () => {
  const SEND_URL = "/sin-internet/cambios";
  const life = (id: string, over: Partial<SheetChange> = {}): SheetChange => ({
    id,
    account: ANA,
    at: NOW,
    sheet: "s",
    name: "Lyra",
    worldName: "Eldoria",
    path: "/f",
    do: "field",
    target: "vida",
    part: "current",
    label: "Vida",
    delta: -5,
    ...over,
  });
  const on = { sheet: true, tags: { sheet: "s1" }, ownAt: NOW - OWN_EVERY_MS - 1 };
  const device = (rows: SheetChange[], answers: Parameters<typeof server>[0]) => {
    const { store, data } = memoryStore(on, { own: [ownRow("sheet:s")] });
    const list = memoryRows(rows);
    const web = server(answers);
    const deps = { store, now, unsent, changes: list.store, rolls, shrink, fetch: web.fetch };
    return { deps, web, data, list };
  };

  it("no se envían hasta que el jugador confirma; confirmados, recién después baja la ficha nueva", async () => {
    const results = [
      { id: "a", result: "applied" },
      { id: "b", result: "failed" },
    ];
    const { deps, web, data, list } = device([life("a"), life("b", { target: "x" }), life("c")], {
      [`${SHEET_URL}?version=s1`]: sheets("s2", "s"),
      [`${SHEET_URL}?version=s2`]: sheets("s3", "s"),
      [SEND_URL]: { account: ANA, results },
    });
    await syncOffline(false, deps);
    expect(web.asked).not.toContain(SEND_URL);
    expect(list.rows.size).toBe(3);

    expect(await applyChanges(ANA, new Set(["a", "b"]), deps)).toBe("ok");
    expect(web.asked.slice(-2)).toEqual([SEND_URL, `${SHEET_URL}?version=s2`]);
    expect(web.sent).toMatchObject([
      { sheet: "s", changes: [{ id: "a", delta: -5 }, { id: "b" }] },
    ]);
    expect(data.state?.tags.sheet).toBe("s3");
    // Lo que llegó ya está en la ficha nueva; lo que no se pudo aplicar queda a la vista
    expect([...list.rows.values()].map((row) => [row.id, row.state])).toEqual([
      ["b", "failed"],
      ["c", undefined],
    ]);
  });

  it("sin respuesta, se repite solo y mientras tanto no se baja la ficha: podría traerlo ya sumado", async () => {
    const lost = device([life("a")], { [SEND_URL]: "caída" });
    expect(await applyChanges(ANA, new Set(["a"]), lost.deps)).toBe("failed");
    expect(await syncOffline(true, lost.deps)).toBe(false);
    expect(lost.web.asked.filter((url) => url.startsWith("/sin-internet/"))).toEqual([
      SEND_URL,
      SEND_URL,
    ]);
    expect(lost.list.rows.get("a")?.state).toBe("sending");

    const back = server({
      [SEND_URL]: { account: ANA, results: [{ id: "a", result: "applied" }] },
      [`${SHEET_URL}?version=s1`]: sheets("s2", "s"),
    });
    expect(await syncOffline(true, { ...lost.deps, fetch: back.fetch })).toBe(true);
    expect(lost.list.rows.size).toBe(0);
  });
});

describe("cambio de cuenta e interruptores", () => {
  it("si entra otra persona se borra lo de la anterior; si es la misma, no", async () => {
    const { store, data, ids } = memoryStore(VISITS, { copies: [saved("a")] });
    const deps = { store, now, unsent, changes, rolls, shrink, fetch };
    await claimDevice(ANA, deps);
    expect(ids()).toEqual(["a"]);
    await claimDevice(BRUNO, deps);
    expect(ids()).toEqual([]);
    expect(data.state).toBeNull();
  });

  it("apagar «Páginas visitadas» borra las visitadas y deja las de una sección tildada", async () => {
    const { store, data, ids } = memoryStore(
      { ...VISITS, sections: [SECTION] },
      { copies: [saved("a"), inSection("b", { visited: true })] },
    );
    await stopVisits(ANA, { store, now, unsent, changes, rolls, shrink, fetch });
    expect(ids()).toEqual(["b"]);
    expect(data.state!.visits).toBe(false);
  });
});
