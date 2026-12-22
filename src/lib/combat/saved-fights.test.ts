import { afterEach, describe, expect, it, vi } from "vitest";
import { EXAMPLE_ABILITIES } from "./examples";
import {
  clearSavedFights,
  parseSaved,
  readSaved,
  type SavedFight,
  savedKey,
  writeSaved,
} from "./saved-fights";

afterEach(() => vi.unstubAllGlobals());

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    get length() {
      return data.size;
    },
    key: (i: number) => [...data.keys()][i] ?? null,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

const fight: SavedFight = {
  id: "g1",
  name: "Puente",
  savedAt: 1000,
  seed: 5,
  result: null,
  setup: {
    sides: [
      {
        id: "s1",
        name: "Bando 1",
        combatants: [
          {
            id: "c1",
            name: "Ogro",
            side: 0,
            stats: { v: "1d6", precision: "", f: "", dmg: "1d10", dmgD: "", dmgM: "" },
            vars: {},
            hp: 30,
            hpMax: 30,
            mana: 0,
            manaMax: 0,
            attacks: ["melee"],
            abilities: EXAMPLE_ABILITIES.map((a, i) => ({
              id: `h${i}`,
              name: a.name,
              manaCost: 1,
              usesLeft: null,
              enabled: true,
              combat: a.combat,
            })),
            personality: "balanced",
            farOrReady: false,
            canSurrender: true,
          },
        ],
      },
    ],
  },
};

describe("peleas guardadas", () => {
  it("lo que se guarda se vuelve a leer igual, separado por mundo y usuario", () => {
    vi.stubGlobal("localStorage", memoryStorage());
    expect(writeSaved(savedKey("m1", "u1"), [fight])).toBe(true);
    expect(parseSaved(readSaved(savedKey("m1", "u1")))).toEqual([fight]);
    expect(readSaved(savedKey("m1", "u2"))).toBeNull();
    expect(readSaved(savedKey("m2", "u1"))).toBeNull();
  });

  it("descarta lo que no sirve sin tirar", () => {
    for (const raw of [null, "", "{", "3", '{"a":1}', "[1,null]"])
      expect(parseSaved(raw)).toEqual([]);
    const broken = { ...fight, id: "g2", setup: { sides: [] } };
    const repeated = structuredClone(fight);
    repeated.setup.sides.push({ ...repeated.setup.sides[0]!, id: "s2" });
    expect(parseSaved(JSON.stringify([broken, repeated, fight]))).toEqual([fight]);
  });

  it("con el almacenamiento bloqueado no tira", () => {
    vi.stubGlobal("localStorage", undefined);
    expect(readSaved("k")).toBeNull();
    expect(writeSaved("k", [fight])).toBe(false);
    expect(() => clearSavedFights()).not.toThrow();
  });

  it("al cerrar sesión borra todas las peleas y nada más", () => {
    const storage = memoryStorage({
      [savedKey("m1", "u1")]: "[]",
      [savedKey("m2", "u2")]: "[]",
      "wiki:prefs": "{}",
    });
    vi.stubGlobal("localStorage", storage);
    clearSavedFights();
    expect([...storage.data.keys()]).toEqual(["wiki:prefs"]);
  });
});
