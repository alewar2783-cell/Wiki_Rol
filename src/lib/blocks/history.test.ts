import { describe, expect, it } from "vitest";
import { changedBlockIds, diffOps, type SnapshotBlock } from "./history";

const A = "00000000-0000-4000-8000-0000000000a1";
const B = "00000000-0000-4000-8000-0000000000a2";
const C = "00000000-0000-4000-8000-0000000000a3";
const P = "00000000-0000-4000-8000-0000000000f1";

const block = (
  id: string,
  text: string,
  position: string,
  type = "paragraph",
  parentId: string | null = null,
): SnapshotBlock => ({ id, parentId, type, content: { text }, position });

describe("diffOps", () => {
  it("dos fotos iguales: nada que mandar", () => {
    const page = [block(A, "hola", "a0")];
    expect(diffOps(page, page)).toEqual([]);
  });

  it("deshacer un texto: un update con el texto de antes", () => {
    expect(diffOps([block(A, "hola mundo", "a0")], [block(A, "hola", "a0")])).toEqual([
      { op: "update", id: A, type: "paragraph", content: { text: "hola" } },
    ]);
  });

  it("deshacer un borrado: restore con el bloque completo", () => {
    expect(
      diffOps([block(A, "uno", "a0")], [block(A, "uno", "a0"), block(B, "dos", "a1", "heading_1")]),
    ).toEqual([
      {
        op: "restore",
        id: B,
        parent_id: null,
        type: "heading_1",
        content: { text: "dos" },
        position: "a1",
      },
    ]);
  });

  it("deshacer una creación: delete", () => {
    expect(diffOps([block(A, "uno", "a0"), block(C, "", "a1")], [block(A, "uno", "a0")])).toEqual([
      { op: "delete", id: C },
    ]);
  });

  it("deshacer un cambio de orden o de tipo", () => {
    const ops = diffOps(
      [block(A, "uno", "a2", "quote"), block(B, "dos", "a1")],
      [block(A, "uno", "a0"), block(B, "dos", "a1")],
    );
    expect(ops).toEqual([
      { op: "update", id: A, type: "paragraph", content: { text: "uno" } },
      { op: "move", id: A, parent_id: null, position: "a0" },
    ]);
  });

  it("deshacer el borrado de un panel: primero el panel, luego lo de dentro", () => {
    const ops = diffOps(
      [],
      [block(C, "dentro", "a0", "paragraph", P), block(P, "", "a0", "panel")],
    );
    expect(ops.map((op) => `${op.op}:${op.id}`)).toEqual([`restore:${P}`, `restore:${C}`]);
  });

  it("deshacer la creación de un panel: borra primero lo de dentro", () => {
    const ops = diffOps([block(P, "", "a0", "panel"), block(C, "x", "a0", "paragraph", P)], []);
    expect(ops.map((op) => `${op.op}:${op.id}`)).toEqual([`delete:${C}`, `delete:${P}`]);
  });

  it("sacar un bloque de un contenedor también es un move (cambia el padre)", () => {
    expect(diffOps([block(A, "x", "a0", "paragraph", P)], [block(A, "x", "a0")])).toEqual([
      { op: "move", id: A, parent_id: null, position: "a0" },
    ]);
  });
});

describe("diffOps con visibilidad", () => {
  it("deshacer un 'ocultar' vuelve a la visibilidad de antes", () => {
    const hidden = { ...block(A, "x", "a0"), visibility: "gm" as const };
    expect(diffOps([hidden], [block(A, "x", "a0")])).toEqual([
      { op: "setVisibility", id: A, visibility: "all", visible_to: [] },
    ]);
  });

  it("un bloque restaurado recupera su visibilidad", () => {
    const secret = { ...block(B, "s", "a1"), visibility: "custom" as const, visibleTo: [P] };
    expect(diffOps([], [secret]).map((op) => op.op)).toEqual(["restore", "setVisibility"]);
  });

  it("un bloque privado del diario se restaura privado (F6.2)", () => {
    const mine = { ...block(B, "s", "a1"), visibility: "private" as const };
    expect(diffOps([], [mine]).at(-1)).toEqual({
      op: "setVisibility",
      id: B,
      visibility: "private",
      visible_to: [],
    });
  });

  it("el orden de las audiencias no cuenta como cambio", () => {
    const one = { ...block(A, "x", "a0"), visibility: "custom" as const, visibleTo: [B, C] };
    const two = { ...block(A, "x", "a0"), visibility: "custom" as const, visibleTo: [C, B] };
    expect(diffOps([one], [two])).toEqual([]);
  });
});

describe("changedBlockIds", () => {
  it("lista solo los bloques cuyo contenido cambia", () => {
    expect(
      changedBlockIds(
        [block(A, "x", "a0"), block(B, "y", "a1")],
        [block(A, "x", "a5"), block(B, "z", "a1"), block(C, "nuevo", "a2")],
      ),
    ).toEqual([B]);
  });
});
