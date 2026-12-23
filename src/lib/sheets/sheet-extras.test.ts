import { describe, expect, it } from "vitest";
import { mergeChanges, type ResourceChange } from "./resource-history";
import { groupTodos, type SheetTodo } from "./todos";

const VIDA = "00000000-0000-4000-8000-000000000001";
const MANA = "00000000-0000-4000-8000-000000000002";

const change = (
  second: number,
  from: number | null,
  to: number | null,
  more: Partial<ResourceChange> = {},
): ResourceChange => ({
  fieldId: VIDA,
  label: "Vida",
  at: new Date(Date.UTC(2026, 0, 1, 20, 0, second)).toISOString(),
  who: "Ana",
  from,
  to,
  maxFrom: 20,
  maxTo: 20,
  ...more,
});

describe("mergeChanges", () => {
  it("junta los toques seguidos de la misma persona sobre el mismo recurso", () => {
    const merged = mergeChanges([change(2, 18, 17), change(1, 19, 18), change(0, 20, 19)]);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({ from: 20, to: 17, at: change(2, 0, 0).at });
  });

  it("no junta a otra persona, otro recurso ni algo de hace rato", () => {
    expect(mergeChanges([change(1, 19, 18, { who: "GM" }), change(0, 20, 19)])).toHaveLength(2);
    expect(mergeChanges([change(1, 19, 18, { fieldId: MANA }), change(0, 20, 19)])).toHaveLength(2);
    expect(mergeChanges([change(120, 19, 18), change(0, 20, 19)])).toHaveLength(2);
  });

  it("lo que quedó igual no se muestra; un cambio de máximo sí", () => {
    expect(mergeChanges([change(1, 19, 20), change(0, 20, 19)])).toEqual([]);
    expect(mergeChanges([change(0, 20, 20, { maxTo: 25 })])).toHaveLength(1);
  });
});

describe("groupTodos", () => {
  const todo = (id: string, group: string, done = false): SheetTodo => ({
    id,
    group,
    text: id,
    done,
  });

  it("agrupa por nombre en orden de aparición y baja lo hecho", () => {
    const groups = groupTodos([todo("a", "Magia", true), todo("b", ""), todo("c", "Magia")]);
    expect(groups.map((one) => one.name)).toEqual(["Magia", ""]);
    expect(groups[0]?.items.map((one) => one.id)).toEqual(["c", "a"]);
    expect(groups[0]?.done).toBe(1);
  });
});
