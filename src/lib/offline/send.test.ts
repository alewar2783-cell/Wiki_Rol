import { describe, expect, it } from "vitest";
import type { Deps } from "./ask";
import { emptyState, type OfflineState } from "./policy";
import { REFUSED_EVERY_MS, sendUnsent } from "./send";
import type { OfflineStore } from "./store";
import { arrive } from "./sync";
import type { SheetChange } from "./sheet-changes";
import { keepUnsent, listUnsent, type Unsent } from "./unsent";
import type { OfflineRoll } from "./rolls";
import { memoryRows, memoryUnsent } from "./unsent.fixture";

const NOW = 1_800_000_000_000;
const row = (id: string, over: Partial<Unsent> = {}): Unsent => ({
  id,
  account: "ana",
  at: NOW - 1000,
  participation: "f1",
  journal: "diario",
  name: "Lyra",
  worldName: "Eldoria",
  chapter: null,
  title: "Notas del 23 de diciembre",
  block: null,
  text: `Texto ${id}`,
  ...over,
});

/** Un dispositivo sin copias, y un servidor que contesta lo que diga `answer` a cada envío. */
function device(
  rows: Unsent[],
  answer: (body: { id: string }) => object | number | "caída",
  over: Partial<Deps> = {},
) {
  const { store: unsent, rows: left } = memoryUnsent(rows);
  let state: OfflineState | null = null;
  const none = {
    all: async () => [],
    get: async () => undefined,
    put: async () => {},
    delete: async () => {},
    clear: async () => {},
  };
  const store: OfflineStore = {
    run: (_mode, work) =>
      work({
        state: async () => state,
        setState: async (next) => {
          state = next;
        },
        copies: none,
        own: none,
        images: none,
      }),
  };
  const received: string[] = [];
  const deps: Deps = {
    store,
    unsent,
    changes: memoryRows<SheetChange>().store,
    rolls: memoryRows<OfflineRoll>().store,
    now: () => NOW,
    shrink: async () => null,
    fetch: (async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { id: string };
      received.push(body.id);
      const given = answer(body);
      if (given === "caída") throw new TypeError("Failed to fetch");
      return typeof given === "number"
        ? new Response(null, { status: given })
        : Response.json(given);
    }) as typeof fetch,
    ...over,
  };
  const setState = (next: OfflineState) => {
    state = next;
  };
  return { deps, received, left, setState, state: () => state };
}
const saved = { account: "ana", saved: true };

describe("sendUnsent", () => {
  it("envía en el orden en que se escribió y saca de la lista solo lo que llegó", async () => {
    const one = device([row("b", { at: NOW }), row("a")], () => saved);
    expect(await sendUnsent("ana", one.deps)).toEqual({ outcome: "ok", sent: 2, refused: 0 });
    expect(one.received).toEqual(["a", "b"]);
    expect(one.left.size).toBe(0);
  });

  it("sin respuesta queda con su mismo id, marcado porque pudo haber llegado, y se corta ahí", async () => {
    for (const lost of ["caída", 503] as const) {
      const one = device([row("a"), row("b", { at: NOW })], () => lost);
      expect((await sendUnsent("ana", one.deps)).outcome).toBe("failed");
      expect(one.received).toEqual(["a"]);
      expect(one.left.get("a")).toMatchObject({ text: "Texto a", tried: true });
      expect(one.left.get("b")?.tried).toBeUndefined();
    }
  });

  it("lo que el servidor no acepta queda para copiar, no frena a lo demás y no se repite enseguida", async () => {
    const one = device([row("a"), row("b", { at: NOW })], ({ id }) => ({
      account: "ana",
      saved: id === "b",
    }));
    expect(await sendUnsent("ana", one.deps)).toEqual({ outcome: "ok", sent: 1, refused: 1 });
    expect(one.left.get("a")).toMatchObject({ text: "Texto a", refusedAt: NOW });
    await sendUnsent("ana", one.deps);
    expect(one.received).toEqual(["a", "b"]);
    await sendUnsent("ana", { ...one.deps, now: () => NOW + REFUSED_EVERY_MS });
    expect(one.received).toEqual(["a", "b", "a"]);
  });

  it("otra cuenta no envía ni ve lo que no es suyo, y cerrar la sesión no lo borra", async () => {
    const one = device([row("a")], () => 401);
    expect(await sendUnsent("bruno", one.deps)).toEqual({ outcome: "ok", sent: 0, refused: 0 });
    expect(await listUnsent("bruno", one.deps.unsent)).toEqual([]);
    expect(one.received).toEqual([]);

    // Se venció la sesión de Ana: se marca para no mostrarlo, y al volver a entrar se desmarca
    one.setState({ ...emptyState("ana"), journal: true });
    expect((await sendUnsent("ana", one.deps)).outcome).toBe("stop");
    expect(one.state()?.closed).toBe(true);
    expect(one.left.size).toBe(1);

    // Entra Bruno en el mismo celular: lo guardado de Ana se borra; lo que no envió, no
    await arrive("bruno", undefined, one.deps);
    expect(one.state()).toBeNull();
    expect(one.left.get("a")?.text).toBe("Texto a");
  });

  it("si la sesión es de otra cuenta, no se guarda a su nombre", async () => {
    const one = device([row("a")], () => ({ account: "bruno", saved: false }));
    expect((await sendUnsent("ana", one.deps)).outcome).toBe("stop");
    expect(one.left.has("a")).toBe(true);
  });
});

it("un texto vacío no deja nada por enviar", async () => {
  const { store, rows } = memoryUnsent([row("a")]);
  await keepUnsent(row("a", { text: "  \n" }), store);
  expect(rows.size).toBe(0);
});
