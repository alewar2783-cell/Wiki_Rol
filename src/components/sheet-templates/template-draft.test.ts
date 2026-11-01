import { describe, expect, it } from "vitest";
import type { SheetDefinition } from "@/lib/sheets/definition";
import { addField, issuesOf, moveField, moveModule, removeField } from "./template-draft";

const draft: SheetDefinition = {
  modules: [
    {
      key: "identidad",
      label: "Identidad",
      group: "hud",
      fields: [{ key: "clase", label: "Clase", kind: "text" }],
    },
    {
      key: "atributos",
      label: "Atributos",
      group: "stats",
      fields: [
        { key: "fuerza", label: "Fuerza", kind: "number" },
        { key: "destreza", label: "Destreza", kind: "number" },
      ],
    },
  ],
};

const keys = (definition: SheetDefinition) =>
  definition.modules.flatMap((module) => module.fields.map((field) => field.key));

describe("itemOptions", () => {
  const options = { types: ["Arma"], rarities: ["Raro"] };
  const withOptions: SheetDefinition = { ...draft, itemOptions: options };

  it("mover, agregar y quitar campos conservan las listas de objetos", () => {
    const place = { module: 1, field: 0 };
    const results = [
      moveModule(withOptions, 0, 1),
      moveField(withOptions, place, { module: 1, field: 1 }),
      moveField(withOptions, place, { module: 0, field: 0 }),
      addField(withOptions, 0, "Nuevo", "text"),
      removeField(withOptions, 1, 0),
    ];
    for (const result of results) expect(result.itemOptions).toEqual(options);
  });
});

describe("issuesOf", () => {
  it("un molde correcto no tiene problemas", () => {
    expect(issuesOf(draft)).toEqual([]);
  });

  it("marca la clave repetida en su lugar", () => {
    const repeated = addField(draft, 1, "Fuerza", "number");
    const last = repeated.modules[1]!.fields.length - 1;
    repeated.modules[1]!.fields[last]!.key = "fuerza";
    expect(issuesOf(repeated)).toContainEqual({
      path: `modules.1.fields.${last}.key`,
      message: "Hay dos campos con la clave fuerza.",
    });
  });

  it("no deja quitar la identidad", () => {
    const issues = issuesOf({ modules: draft.modules.slice(1) });
    expect(issues.map((issue) => issue.path)).toContain("modules");
  });

  it("marca el nombre vacío", () => {
    const empty = addField(draft, 0, "x", "text");
    empty.modules[0]!.fields[1]!.label = " ";
    expect(issuesOf(empty).map((issue) => issue.path)).toContain("modules.0.fields.1.label");
  });
});

describe("mover", () => {
  it("mover un módulo mantiene todo", () => {
    const moved = moveModule(draft, 1, 0);
    expect(moved.modules.map((module) => module.key)).toEqual(["atributos", "identidad"]);
    expect(keys(moved).sort()).toEqual(keys(draft).sort());
  });

  it("mover un campo dentro del módulo", () => {
    const moved = moveField(draft, { module: 1, field: 1 }, { module: 1, field: 0 });
    expect(moved.modules[1]!.fields.map((field) => field.key)).toEqual(["destreza", "fuerza"]);
  });

  it("mover un campo a otro módulo mantiene todo", () => {
    const moved = moveField(draft, { module: 1, field: 0 }, { module: 0, field: 1 });
    expect(moved.modules[0]!.fields.map((field) => field.key)).toEqual(["clase", "fuerza"]);
    expect(keys(moved).sort()).toEqual(keys(draft).sort());
  });

  it("mover a un lugar que no existe no pierde nada", () => {
    expect(keys(moveField(draft, { module: 1, field: 9 }, { module: 0, field: 0 }))).toEqual(
      keys(draft),
    );
    expect(moveModule(draft, 9, 0)).toEqual(draft);
  });

  it("no cambia el borrador original", () => {
    moveModule(draft, 1, 0);
    addField(draft, 0, "Nuevo", "text");
    removeField(draft, 1, 0);
    expect(keys(draft)).toEqual(["clase", "fuerza", "destreza"]);
  });
});

describe("agregar y quitar", () => {
  it("la clave sale del nombre, sin repetir la de otro módulo", () => {
    const added = addField(draft, 0, "Fuerza", "number");
    expect(added.modules[0]!.fields[1]!.key).toBe("fuerza_2");
  });

  it("un recurso nuevo ya es válido", () => {
    expect(issuesOf(addField(draft, 0, "Maná", "resource"))).toEqual([]);
  });

  it("quita el campo", () => {
    expect(keys(removeField(draft, 1, 0))).toEqual(["clase", "destreza"]);
  });
});
