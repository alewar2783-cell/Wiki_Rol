import { describe, expect, it } from "vitest";
import { MAX_AGE_MS } from "./policy";
import type { CopyStore, SavedCopy } from "./store";
import { claimDevice, saveVisit, setOffline, syncCopies } from "./sync";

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

/** El mismo contrato que `deviceStore`, en memoria. */
function memoryStore(account: string | null, copies: SavedCopy[] = []) {
  const state = { account, copies: new Map(copies.map((copy) => [copy.id, copy])) };
  const store: CopyStore = {
    owner: async () => state.account,
    start: async (next) => {
      state.copies.clear();
      state.account = next;
    },
    list: async () => [...state.copies.values()],
    put: async (copy) => {
      if (state.account !== copy.account) return false;
      state.copies.set(copy.id, copy);
      return true;
    },
    confirm: async (confirmed, checkedAt) => {
      for (const { id, version } of confirmed) {
        const copy = state.copies.get(id);
        if (copy?.version === version) state.copies.set(id, { ...copy, checkedAt });
      }
    },
    remove: async (ids) => ids.forEach((id) => state.copies.delete(id)),
    clear: async (turnOff) => {
      state.copies.clear();
      if (turnOff) state.account = null;
    },
  };
  return { store, state, ids: () => [...state.copies.keys()] };
}

/** Un servidor de mentira: qué responde cada dirección (un número = ese estado; "caída" = sin red). */
function server(answers: Record<string, object | number | "caída">) {
  const asked: string[] = [];
  const fetchFn = (async (url: string) => {
    asked.push(url);
    const answer = answers[url] ?? 404;
    if (answer === "caída") throw new TypeError("Failed to fetch");
    return typeof answer === "number"
      ? new Response(null, { status: answer })
      : Response.json(answer);
  }) as typeof fetch;
  return { fetch: fetchFn, asked };
}

const CHECK = "/sin-internet/comprobar";
const copyUrl = (id: string) => `/w/eldoria/copia/${id}`;
const visit = (id: string) => ({ id, worldSlug: "eldoria", path: `/w/eldoria/p/${id}` });
const now = () => NOW;

describe("saveVisit", () => {
  it("con la opción apagada ni siquiera pide la copia", async () => {
    const { store, ids } = memoryStore(null);
    const web = server({ [copyUrl("a")]: served("a") });
    await saveVisit(visit("a"), { store, now, fetch: web.fetch });
    expect(web.asked).toEqual([]);
    expect(ids()).toEqual([]);
  });

  it("guarda la página con su dirección y su fecha", async () => {
    const { store, state } = memoryStore(ANA);
    await saveVisit(visit("a"), {
      store,
      now,
      fetch: server({ [copyUrl("a")]: served("a") }).fetch,
    });
    expect(state.copies.get("a")).toMatchObject({
      path: "/w/eldoria/p/a",
      checkedAt: NOW,
      openedAt: NOW,
    });
    expect(state.copies.get("a")!.bytes).toBeGreaterThan(50);
  });

  it("si la respuesta es de otra cuenta borra lo de la anterior y no guarda nada", async () => {
    const { store, state, ids } = memoryStore(ANA, [saved("a")]);
    const web = server({ [copyUrl("b")]: served("b", { account: BRUNO }) });
    await saveVisit(visit("b"), { store, now, fetch: web.fetch });
    expect(ids()).toEqual([]);
    expect(state.account).toBeNull();
  });

  it("si se cierra la sesión mientras baja, no se guarda", async () => {
    const { store, ids } = memoryStore(ANA);
    const slow = (async () => {
      await store.clear(true);
      return Response.json(served("a"));
    }) as typeof fetch;
    await saveVisit(visit("a"), { store, now, fetch: slow });
    expect(ids()).toEqual([]);
  });

  it("404 borra la copia; sin red o con un 503 queda como estaba", async () => {
    const { store, ids } = memoryStore(ANA, [saved("a"), saved("b"), saved("c")]);
    const web = server({ [copyUrl("a")]: 404, [copyUrl("b")]: "caída", [copyUrl("c")]: 503 });
    for (const id of ["a", "b", "c"]) {
      await saveVisit(visit(id), { store, now, fetch: web.fetch });
    }
    expect(ids()).toEqual(["b", "c"]);
  });
});

describe("syncCopies", () => {
  it("renueva las que valen, vuelve a bajar las que cambiaron y borra las que ya no están", async () => {
    const { store, state, ids } = memoryStore(ANA, [saved("a"), saved("b"), saved("c")]);
    const web = server({
      [CHECK]: {
        account: ANA,
        valid: ["a"],
        changed: [{ id: "b", worldSlug: "eldoria" }],
        gone: ["c"],
      },
      [copyUrl("b")]: served("b", { version: "v2" }),
    });
    expect(await syncCopies({ store, now, fetch: web.fetch })).toBe(true);
    expect(ids()).toEqual(["a", "b"]);
    expect(state.copies.get("a")!.checkedAt).toBe(NOW);
    // La que cambió conserva cuándo se abrió por última vez
    expect(state.copies.get("b")).toMatchObject({ version: "v2", openedAt: NOW - 1000 });
  });

  it("si una que cambió no se puede bajar, queda con su fecha vieja y pide reintentar", async () => {
    const { store, state } = memoryStore(ANA, [saved("b")]);
    const web = server({
      [CHECK]: {
        account: ANA,
        valid: [],
        changed: [{ id: "b", worldSlug: "eldoria" }],
        gone: [],
      },
      [copyUrl("b")]: "caída",
    });
    expect(await syncCopies({ store, now, fetch: web.fetch })).toBe(false);
    expect(state.copies.get("b")!.checkedAt).toBe(NOW - 1000);
  });

  it("sin red, con un 5xx o con una respuesta rara no borra nada", async () => {
    for (const answer of ["caída", 500, 503, 404, { hola: 1 }] as const) {
      const { store, ids } = memoryStore(ANA, [saved("a")]);
      const web = server({ [CHECK]: answer });
      expect(await syncCopies({ store, now, fetch: web.fetch })).toBe(false);
      expect(ids()).toEqual(["a"]);
    }
  });

  it("borra las vencidas aunque no haya red, sin preguntar por ellas", async () => {
    const { store, ids } = memoryStore(ANA, [
      saved("vieja", { checkedAt: NOW - MAX_AGE_MS - 1 }),
      saved("a"),
    ]);
    await syncCopies({ store, now, fetch: server({ [CHECK]: "caída" }).fetch });
    expect(ids()).toEqual(["a"]);
  });

  it("sin sesión borra las copias; con otra cuenta, además apaga la opción", async () => {
    const lost = memoryStore(ANA, [saved("a")]);
    await syncCopies({ store: lost.store, now, fetch: server({ [CHECK]: 401 }).fetch });
    expect(lost.ids()).toEqual([]);
    expect(lost.state.account).toBe(ANA);

    const other = memoryStore(ANA, [saved("a")]);
    const answer = { account: BRUNO, valid: ["a"], changed: [], gone: [] };
    await syncCopies({ store: other.store, now, fetch: server({ [CHECK]: answer }).fetch });
    expect(other.ids()).toEqual([]);
    expect(other.state.account).toBeNull();
  });
});

describe("cambio de cuenta e interruptor", () => {
  it("si entra otra persona se borra lo de la anterior; si es la misma, no", async () => {
    const { store, state, ids } = memoryStore(ANA, [saved("a")]);
    const deps = { store, now, fetch };
    await claimDevice(ANA, deps);
    expect(ids()).toEqual(["a"]);
    await claimDevice(BRUNO, deps);
    expect(ids()).toEqual([]);
    expect(state.account).toBeNull();
  });

  it("apagarlo borra lo guardado", async () => {
    const { store, state, ids } = memoryStore(ANA, [saved("a")]);
    await setOffline(ANA, false, { store, now, fetch });
    expect(ids()).toEqual([]);
    expect(state.account).toBeNull();
  });
});
