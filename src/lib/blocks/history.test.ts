import { describe, expect, it } from "vitest";
import { changedBlockIds, diffOps, type SnapshotBlock } from "./history";

const A = "00000000-0000-4000-8000-0000000000a1";
const B = "00000000-0000-4000-8000-0000000000a2";
const C = "00000000-0000-4000-8000-0000000000a3";

const block = (id: string, text: string, position: string, type = "paragraph"): SnapshotBlock => ({
  id,
  type,
  content: { text },
  position,
});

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
