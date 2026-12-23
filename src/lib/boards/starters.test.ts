import { describe, expect, it } from "vitest";
import { relationOf } from "@/lib/surface/templates";
import { STARTER_DEFINITIONS, STARTERS } from "./starters";
import { templateToSurface } from "./surface";
import { connectInput, createBoardInput, placedInput } from "./types";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

describe("plantillas de lienzo", () => {
  it.each(STARTERS)("«%s» pasa las validaciones de las acciones", (starter) => {
    const { kind, template, notes, edges } = STARTER_DEFINITIONS[starter];
    expect(createBoardInput.safeParse({ kind, name: "x", template }).success).toBe(true);
    for (const note of notes) {
      expect(placedInput.safeParse({ type: "note", text: note.text }).success).toBe(true);
    }
    for (const { from, to, ...edge } of edges) {
      expect(notes[from]).toBeDefined();
      expect(notes[to]).toBeDefined();
      expect(connectInput.safeParse({ ...edge, from: id(from), to: id(to) }).success).toBe(true);
      // en un árbol, cada conexión es un vínculo de su plantilla
      if (kind === "tree") {
        expect(relationOf(templateToSurface(template), edge.type)).toBeDefined();
      }
    }
  });
});
