import { afterEach, describe, expect, it, vi } from "vitest";
import { emptyDraft, MAX_RECENTS, parseDraft, remember } from "./draft";
import { clearBestiaryDrafts, draftKey, readDraft, writeDraft } from "./draft-storage";
import { emptyRecipe } from "./types";

const ID = "00000000-0000-4000-8000-000000000001";

afterEach(() => {
  clearBestiaryDrafts();
  vi.unstubAllGlobals();
});

describe("lo que queda a medio armar", () => {
  it("lo que no se entiende vuelve vacío, sin romper", () => {
    for (const raw of [null, "", "{", "[]", '{"recipe":{}}']) {
      expect(parseDraft(raw)).toEqual(emptyDraft());
    }
    const draft = { ...emptyDraft(), recipe: emptyRecipe(ID), count: 3 };
    expect(parseDraft(JSON.stringify(draft))).toEqual(draft);
  });

  it("recuerda las últimas sin repetir", () => {
    let list = remember([], emptyRecipe(ID));
    for (let n = 0; n < 8; n++) list = remember(list, { ...emptyRecipe(ID), name: `N${n}` });
    list = remember(list, { ...emptyRecipe(ID), name: "N5" });
    expect(list.map((one) => one.name)).toEqual(["N5", "N7", "N6", "N4", "N3"]);
    expect(list).toHaveLength(MAX_RECENTS);
  });

  it("es de cada mundo y persona, y cerrar sesión lo borra sin tocar lo demás", () => {
    const store = new Map([["otra-cosa", "queda"]]);
    vi.stubGlobal("localStorage", {
      get length() {
        return store.size;
      },
      key: (n: number) => [...store.keys()][n] ?? null,
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    });
    const mine = draftKey("mundo", "gm");
    writeDraft(mine, "algo");
    expect(readDraft(mine)).toBe("algo");
    expect(readDraft(draftKey("mundo", "otra"))).toBeNull();
    clearBestiaryDrafts();
    expect(readDraft(mine)).toBeNull();
    expect([...store.keys()]).toEqual(["otra-cosa"]);
  });

  it("si el navegador no deja guardar, sigue andando", () => {
    vi.stubGlobal("localStorage", undefined);
    writeDraft("clave", "algo");
    expect(readDraft("clave")).toBe("algo");
    expect(() => clearBestiaryDrafts()).not.toThrow();
  });
});
