import { describe, expect, it } from "vitest";
import { queueOp } from "./op-queue";
import type { BlockOp } from "./schema";

const A = "00000000-0000-4000-8000-0000000000a1";
const B = "00000000-0000-4000-8000-0000000000a2";
const text = (value: string) => ({ rich: { type: "doc" as const, content: [{ value }] } });

const run = (...ops: BlockOp[]) => ops.reduce<BlockOp[]>((queue, op) => queueOp(queue, op), []);

describe("queueOp", () => {
  it("varias ediciones seguidas del mismo bloque se juntan en una", () => {
    const queue = run(
      { op: "update", id: A, content: text("h") },
      { op: "update", id: A, content: text("ho") },
      { op: "update", id: A, content: text("hola") },
    );
    expect(queue).toEqual([{ op: "update", id: A, content: text("hola") }]);
  });

  it("editar un bloque recién creado actualiza la creación (una sola operación)", () => {
    const queue = run(
      { op: "insert", id: A, type: "paragraph", content: {}, position: "a0" },
      { op: "update", id: A, content: text("hola") },
      { op: "update", id: A, type: "heading_1" },
    );
    expect(queue).toEqual([
      { op: "insert", id: A, type: "heading_1", content: text("hola"), position: "a0" },
    ]);
  });

  it("borrar algo que nunca se guardó lo olvida sin mandar nada", () => {
    const queue = run(
      { op: "insert", id: A, type: "paragraph", content: {}, position: "a0" },
      { op: "update", id: A, content: text("x") },
      { op: "delete", id: A },
    );
    expect(queue).toEqual([]);
  });

  it("borrar un bloque ya guardado descarta sus ediciones pendientes", () => {
    const queue = run(
      { op: "update", id: A, content: text("x") },
      { op: "update", id: B, content: text("y") },
      { op: "delete", id: A },
    );
    expect(queue).toEqual([
      { op: "update", id: B, content: text("y") },
      { op: "delete", id: A },
    ]);
  });

  it("mover un bloque recién creado cambia dónde se crea", () => {
    const queue = run(
      { op: "insert", id: A, type: "paragraph", content: {}, position: "a0" },
      { op: "move", id: A, parent_id: B, position: "a5" },
    );
    expect(queue).toEqual([
      { op: "insert", id: A, type: "paragraph", content: {}, position: "a5", parent_id: B },
    ]);
  });

  it("un cambio de visibilidad no se mezcla con el contenido", () => {
    const queue = run(
      { op: "update", id: A, content: text("x") },
      { op: "setVisibility", id: A, visibility: "gm", visible_to: [] },
      { op: "update", id: A, content: text("xy") },
    );
    expect(queue).toHaveLength(3);
  });
});
