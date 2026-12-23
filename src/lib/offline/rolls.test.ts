import { describe, expect, it } from "vitest";
import { LOCKED } from "@/engines/formula/evaluate";
import type { SheetChange } from "./sheet-changes";
import type { Deps } from "./ask";
import { emptyState, type OfflineState } from "./policy";
import { sendRolls } from "./roll-send";
import { noValues, type OfflineRoll, resultOf, rollOffline, secureRandom } from "./rolls";
import { REFUSED_EVERY_MS } from "./send";
import type { OfflineStore } from "./store";
import { memoryRows, memoryUnsent } from "./unsent.fixture";

const NOW = Date.UTC(2026, 11, 23, 12);
const strong = {
  variables: { fuerza: { ok: true, value: 3 } as const },
  dice: { dano: "1d8 + 2" },
};

describe("rollOffline", () => {
  it("usa los valores y los dados de la ficha, y los modificadores", () => {
    const rolled = rollOffline("1d20 + @fuerza", strong, [{ op: "adv", value: 1 }], () => 0.5);
    expect(rolled).toEqual({ ok: true, value: { expression: "2d20kh1 + 3", dice: [[11, 11]] } });
    if (rolled.ok) expect(resultOf(rolled.value)?.total).toBe(14);
    expect(rollOffline("@dano", strong, [], () => 0)).toMatchObject({
      value: { expression: "(1d8 + 2)", dice: [[1]] },
    });
  });

  it("no tira con un valor que no está, uno oculto, una fórmula rota o sin dados", () => {
    const hidden = { variables: { fuerza: { ok: true, value: LOCKED } as const }, dice: {} };
    expect(rollOffline("1d20 + @fuerza", hidden, []).ok).toBe(false);
    for (const formula of ["1d20 + @magia", "1d20 +", "1d2000", "5 + 3"])
      expect(rollOffline(formula, noValues, []).ok).toBe(false);
  });

  it("el azar del dispositivo da todas las caras y ninguna de más", () => {
    const faces = new Set(Array.from({ length: 500 }, () => Math.floor(secureRandom() * 6) + 1));
    expect([...faces].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

const row = (id: string, over: Partial<OfflineRoll> = {}): OfflineRoll => ({
  id,
  account: "ana",
  at: NOW - 1000,
  participation: "lyra",
  name: "Lyra",
  worldName: "Eldoria",
  label: "Ataque",
  formula: "1d20 + @fuerza",
  expression: "1d20 + 3",
  modifiers: [],
  dice: [[17]],
  visibility: "all",
  ...over,
});

function setup(
  initial: OfflineRoll[],
  answer: (ids: string[]) => { account?: string; saved?: string[] } | "caída",
) {
  const { store: rolls, rows } = memoryRows(initial);
  let state: OfflineState | null = emptyState("ana");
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
  const received: string[][] = [];
  const deps: Deps = {
    store,
    rolls,
    unsent: memoryUnsent().store,
    changes: memoryRows<SheetChange>().store,
    now: () => NOW,
    shrink: async () => null,
    fetch: (async (_url: string, init: RequestInit) => {
      const { rolls: sent } = JSON.parse(String(init.body)) as { rolls: { id: string }[] };
      const ids = sent.map(({ id }) => id);
      received.push(ids);
      const given = answer(ids);
      if (given === "caída") throw new TypeError("Failed to fetch");
      return Response.json({ account: "ana", saved: ids, ...given });
    }) as typeof fetch,
  };
  return { deps, rows, received };
}

describe("sendRolls", () => {
  it("envía solo las de esta cuenta, en orden, y las saca al confirmarse", async () => {
    const { deps, rows, received } = setup(
      [row("b"), row("a", { at: NOW - 5000 }), row("de-bruno", { account: "bruno" })],
      () => ({}),
    );
    expect(await sendRolls("ana", deps)).toEqual({ outcome: "ok", refused: 0 });
    expect(received).toEqual([["a", "b"]]);
    expect([...rows.keys()]).toEqual(["de-bruno"]);
  });

  it("sin respuesta no saca ninguna, y repite con el mismo identificador", async () => {
    let down = true;
    const { deps, rows, received } = setup([row("a")], () => (down ? "caída" : {}));
    expect((await sendRolls("ana", deps)).outcome).toBe("failed");
    expect(rows.size).toBe(1);
    down = false;
    await sendRolls("ana", deps);
    expect(received).toEqual([["a"], ["a"]]);
    expect(rows.size).toBe(0);
  });

  it("la que no se acepta queda en el dispositivo y descansa antes de volver a probar", async () => {
    const { deps, rows, received } = setup([row("a"), row("b")], () => ({ saved: ["b"] }));
    expect(await sendRolls("ana", deps)).toEqual({ outcome: "ok", refused: 1 });
    expect([...rows.values()]).toMatchObject([{ id: "a", refusedAt: NOW }]);
    expect(await sendRolls("ana", deps)).toEqual({ outcome: "ok", refused: 1 });
    expect(received).toHaveLength(1);
    await sendRolls("ana", { ...deps, now: () => NOW + REFUSED_EVERY_MS });
    expect(received).toHaveLength(2);
  });

  it("si la sesión es de otra persona no saca nada", async () => {
    const { deps, rows } = setup([row("a")], () => ({ account: "bruno", saved: [] }));
    expect((await sendRolls("ana", deps)).outcome).toBe("stop");
    expect(rows.size).toBe(1);
  });
});
