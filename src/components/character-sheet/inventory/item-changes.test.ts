import { describe, expect, test, vi } from "vitest";
import type { SheetItem } from "@/lib/sheets/inventory";
import {
  changeFinished,
  changeStarted,
  itemsArrived,
  noChanges,
  toItemPatch,
  withPending,
} from "./item-changes";

vi.mock("next/navigation", () => ({ useRouter: vi.fn() }));
vi.mock("@/server/actions/inventory", () => ({
  setSheetItemEquipped: vi.fn(),
  updateSheetItem: vi.fn(),
}));

const anillo: SheetItem = {
  id: "a",
  sheetId: "s",
  name: "Anillo",
  equipped: false,
  quantity: 1,
  uses: null,
  types: [],
  rarity: null,
  grade: null,
  slotKey: null,
  slotCost: 1,
  description: "",
  pageId: null,
  position: "a0",
};
const shown = (state: typeof noChanges) => withPending([anillo], state)[0]?.quantity;

describe("los cambios de un objeto", () => {
  test("withPending muestra el cambio apenas empieza", () => {
    expect(shown(changeStarted(noChanges, "a", { quantity: 5 }))).toBe(5);
  });

  test("changeFinished con ok false quita lo pendiente: vuelve el valor anterior", () => {
    const state = changeFinished(changeStarted(noChanges, "a", { quantity: 5 }), "a", false);
    expect(shown(state)).toBe(1);
    expect(state.pending).toEqual({});
  });

  test("itemsArrived con un guardado en camino conserva lo escrito", () => {
    expect(shown(itemsArrived(changeStarted(noChanges, "a", { quantity: 5 })))).toBe(5);
  });

  test("itemsArrived después de changeFinished con ok true quita lo pendiente", () => {
    const finished = changeFinished(changeStarted(noChanges, "a", { quantity: 5 }), "a", true);
    expect(shown(finished)).toBe(5);
    const arrived = itemsArrived(finished);
    expect(arrived.pending).toEqual({});
    expect(arrived.settled).toEqual([]);
  });

  test("con dos guardados en camino, lo pendiente sigue hasta que termina el último", () => {
    let state = changeStarted(noChanges, "a", { quantity: 2 });
    state = changeStarted(state, "a", { quantity: 3 });
    state = changeFinished(state, "a", false);
    expect(shown(state)).toBe(3);
    state = changeFinished(state, "a", true);
    expect(state.settled).toEqual(["a"]);
    expect(shown(state)).toBe(3);
  });

  test("otro cambio después de guardado deja de esperar a la ficha nueva", () => {
    const finished = changeFinished(changeStarted(noChanges, "a", { quantity: 2 }), "a", true);
    const again = changeStarted(finished, "a", { quantity: 3 });
    expect(again.settled).toEqual([]);
    expect(shown(itemsArrived(again))).toBe(3);
  });

  test("toItemPatch traduce las claves a las de la base", () => {
    expect(
      toItemPatch({ slotKey: "esp_a", slotCost: 2, quantity: 1, uses: null, equipped: true }),
    ).toEqual({
      slot_key: "esp_a",
      slot_cost: 2,
      quantity: 1,
      uses: null,
    });
  });
});
