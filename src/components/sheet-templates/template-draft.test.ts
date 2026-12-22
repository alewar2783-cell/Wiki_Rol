import { describe, expect, it } from "vitest";
import type { SheetDefinition, SheetFieldDefinition } from "@/lib/sheets/definition";
import {
  addAbilitiesModule,
  addField,
  addObjectsModule,
  copyModule,
  issuesOf,
  moduleCopyBlock,
  moveField,
  moveModule,
  removeField,
  setAbilityCategories,
  setItemOptionColor,
  setItemOptions,
  toggleGradedType,
  setStatusEffects,
  withNegative,
  withCoinValue,
  withFieldKind,
} from "./template-draft";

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

describe("inventario", () => {
  const inventory: SheetDefinition = {
    modules: [{ key: "economia", label: "Economía", group: "inventario", fields: [] }],
  };

  it('addField con "coin" crea un número con coin_value 1', () => {
    const field = addField(inventory, 0, "Cobre", "coin").modules[0]!.fields[0]!;
    expect(field).toEqual({
      key: "cobre",
      label: "Cobre",
      kind: "number",
      config: { coin_value: 1 },
      default: { number: 0 },
    });
  });

  it("cambiar de tipo deja lo que ese tipo necesita y quita lo demás", () => {
    const coin = addField(inventory, 0, "Cobre", "coin").modules[0]!.fields[0]!;
    expect(withFieldKind(coin, "number")).toEqual({ key: "cobre", label: "Cobre", kind: "number" });
    expect(withFieldKind(coin, "resource").config).toEqual({ display: "bar" });
    expect(withFieldKind({ key: "a", label: "A", kind: "text" }, "coin").config).toEqual({
      coin_value: 1,
    });
  });

  it("setItemOptions conserva módulos y quita vacíos y repetidos", () => {
    const result = setItemOptions(draft, {
      types: [" Arma ", "", "Arma", "Consumible"],
      rarities: ["   ", "Raro"],
    });
    expect(result.modules).toEqual(draft.modules);
    expect(result.itemOptions).toEqual({ types: ["Arma", "Consumible"], rarities: ["Raro"] });
  });

  it("setItemOptionColor pone y quita colores sin tocar las listas", () => {
    const base = setItemOptions(draft, { types: ["Arma", "Poli"], rarities: ["Raro"] });
    const painted = setItemOptionColor(base, "Arma", "danger");
    expect(painted.itemOptions).toEqual({
      types: ["Arma", "Poli"],
      rarities: ["Raro"],
      colors: { Arma: "danger" },
    });
    const cleared = setItemOptionColor(painted, "Arma", null);
    expect(cleared.itemOptions).toEqual({ types: ["Arma", "Poli"], rarities: ["Raro"] });
  });

  it("al guardar las listas, el color sigue a la opción y se va con la opción borrada", () => {
    const painted = setItemOptionColor(
      setItemOptions(draft, { types: ["Arma", "Poli"], rarities: [] }),
      "Poli",
      "accent",
    );
    const kept = setItemOptions(painted, { types: ["Arma", "Poli"], rarities: ["Raro"] });
    expect(kept.itemOptions?.colors).toEqual({ Poli: "accent" });
    const removed = setItemOptions(painted, { types: ["Arma"], rarities: [] });
    expect(removed.itemOptions?.colors).toBeUndefined();
  });

  it("toggleGradedType marca y desmarca; un tipo borrado deja de llevar categoría", () => {
    const base = setItemOptions(draft, { types: ["Arma", "Reliquia"], rarities: [] });
    const marked = toggleGradedType(base, "Reliquia");
    expect(marked.itemOptions?.graded).toEqual(["Reliquia"]);
    expect(toggleGradedType(marked, "Reliquia").itemOptions).toEqual(base.itemOptions);
    expect(
      setItemOptions(marked, { types: ["Arma"], rarities: [] }).itemOptions?.graded,
    ).toBeUndefined();
    expect(
      setItemOptions(marked, { types: ["Reliquia"], rarities: ["Raro"] }).itemOptions?.graded,
    ).toEqual(["Reliquia"]);
  });

  it("addObjectsModule agrega objetos con grupo inventario, una sola vez", () => {
    const once = addObjectsModule(draft);
    const objects = once.modules.at(-1)!;
    expect(objects).toMatchObject({ key: "objetos", group: "inventario", fields: [] });
    expect(addObjectsModule(once)).toBe(once);
  });

  it("los campos de moneda y de espacio cumplen el esquema al validar el borrador", () => {
    const whole: SheetDefinition = { modules: [...draft.modules, ...inventory.modules] };
    const last = whole.modules.length - 1;
    const withCoin = addField(whole, last, "Cobre", "coin");
    const withSlot = addField(withCoin, last, "Anillos", "slot");
    expect(issuesOf(whole)).toEqual([]);
    expect(issuesOf(withSlot)).toEqual([]);
    expect(issuesOf(addObjectsModule(withSlot))).toEqual([]);
  });

  it("una moneda con valor inválido se marca, y no se cambia sola", () => {
    const whole: SheetDefinition = { modules: [...draft.modules, ...inventory.modules] };
    const last = whole.modules.length - 1;
    const coin = addField(whole, last, "Cobre", "coin").modules[last]
      ?.fields[0] as SheetFieldDefinition;
    expect(withCoinValue(coin, 0).config?.coin_value).toBe(0);
    expect(withCoinValue(coin, 500).config?.coin_value).toBe(500);
    const bad = addField(whole, last, "Cobre", "coin");
    (bad.modules[last] as SheetDefinition["modules"][number]).fields[0] = withCoinValue(coin, 0);
    expect(issuesOf(bad).length).toBeGreaterThan(0);
  });

  it("una moneda fuera de Inventario se marca", () => {
    const outside = addField(draft, 1, "Cobre", "coin");
    expect(issuesOf(outside).map((issue) => issue.message)).toContain(
      "Monedas y espacios van en un módulo de Inventario.",
    );
  });
});

describe("efectos de un estado", () => {
  const withStatus: SheetDefinition = {
    modules: [
      draft.modules[0]!,
      {
        key: "estados",
        label: "Estados",
        group: "stats",
        fields: [
          { key: "furia", label: "Furia", kind: "status" },
          {
            key: "miedo",
            label: "Miedo",
            kind: "status",
            config: { effects: [{ target: "fuerza", step: "techo", value: 5 }] },
          },
        ],
      },
    ],
  };

  it("agrega, cambia y quita un efecto sin tocar los otros campos", () => {
    const added = setStatusEffects(withStatus, 1, 0, [
      { target: "fuerza", step: "sumar", value: 2 },
    ]);
    expect(added.modules[1]!.fields[0]!.config).toEqual({
      effects: [{ target: "fuerza", step: "sumar", value: 2 }],
    });
    expect(added.modules[1]!.fields[1]).toEqual(withStatus.modules[1]!.fields[1]);
    expect(added.modules[0]).toEqual(withStatus.modules[0]);

    const changed = setStatusEffects(added, 1, 0, [{ target: "fuerza", step: "sumar", value: 4 }]);
    expect(changed.modules[1]!.fields[0]!.config?.effects).toEqual([
      { target: "fuerza", step: "sumar", value: 4 },
    ]);

    const removed = setStatusEffects(changed, 1, 0, []);
    expect(removed.modules[1]!.fields[0]).toEqual({ key: "furia", label: "Furia", kind: "status" });
    expect(issuesOf(removed)).toEqual([]);
  });

  it("conserva el resto de la configuración del campo", () => {
    const base: SheetDefinition = {
      modules: [
        draft.modules[0]!,
        {
          key: "estados",
          label: "Estados",
          group: "stats",
          fields: [{ key: "furia", label: "Furia", kind: "status", config: { unit: "x" } }],
        },
      ],
    };
    const next = setStatusEffects(base, 1, 0, [{ target: "fuerza", step: "sumar", value: 1 }]);
    expect(next.modules[1]!.fields[0]!.config).toEqual({
      unit: "x",
      effects: [{ target: "fuerza", step: "sumar", value: 1 }],
    });
    const back = setStatusEffects(next, 1, 0, []);
    expect(back.modules[1]!.fields[0]!.config).toEqual({ unit: "x" });
  });

  it("cambiar el tipo de un estado quita sus efectos", () => {
    const field = withStatus.modules[1]!.fields[1]!;
    expect(withFieldKind(field, "number").config).toBeUndefined();
  });

  it("no hace nada si el campo no es un estado o no existe", () => {
    expect(setStatusEffects(withStatus, 0, 0, [{ target: "x", step: "sumar", value: 1 }])).toEqual(
      withStatus,
    );
    expect(setStatusEffects(withStatus, 9, 0, [])).toEqual(withStatus);
  });
});

describe("habilidades en el molde", () => {
  it("el módulo se agrega una sola vez y sin campos", () => {
    const once = addAbilitiesModule(draft);
    const added = once.modules.at(-1)!;
    expect(added).toEqual({
      key: "habilidades",
      label: "Habilidades",
      group: "habilidades",
      fields: [],
    });
    expect(addAbilitiesModule(once)).toBe(once);
    expect(issuesOf(once)).toEqual([]);
  });

  it("las categorías se limpian y solo cambian eso", () => {
    const next = setAbilityCategories(draft, [" Hechizos ", "", "Técnicas", "Hechizos"]);
    expect(next.abilityOptions).toEqual({ categories: ["Hechizos", "Técnicas"] });
    expect(next.modules).toEqual(draft.modules);
  });

  it("con 41 categorías el borrador no se puede guardar", () => {
    const many = setAbilityCategories(
      draft,
      Array.from({ length: 41 }, (_, index) => `C${index}`),
    );
    expect(issuesOf(many).some((issue) => issue.path.startsWith("abilityOptions"))).toBe(true);
  });

  it("marcar un recurso como negativo cambia solo eso, y cambiar el tipo lo quita", () => {
    const resource: SheetFieldDefinition = {
      key: "mana",
      label: "Maná",
      kind: "resource",
      config: { display: "bar" },
    };
    const on = withNegative(resource, true);
    expect(on.config).toEqual({ display: "bar", negative: true });
    expect(withNegative(on, false).config).toEqual({ display: "bar" });
    expect(withFieldKind(on, "number").config).toBeUndefined();
  });
});

describe("copyModule", () => {
  const identity = {
    key: "identidad",
    label: "Identidad",
    group: "hud" as const,
    fields: [],
  };
  const resources = {
    key: "recursos",
    label: "Recursos",
    group: "stats" as const,
    public: true,
    fields: [
      {
        key: "aliento",
        label: "Aliento",
        kind: "resource" as const,
        config: { display: "bar" as const },
        formula: "@temple * 2",
      },
      {
        key: "ritmo",
        label: "Ritmo",
        kind: "number" as const,
        formula: "@{Aliento} + @aliento_max",
      },
      {
        key: "golpe",
        label: "Golpe",
        kind: "dice" as const,
        default: { notation: "1d6 + @ritmo" },
      },
      {
        key: "sin_aire",
        label: "Sin aire",
        kind: "status" as const,
        config: { effects: [{ target: "aliento_max", step: "suma", value: -2 }] },
      },
    ],
  };
  const source: SheetDefinition = {
    modules: [
      identity,
      {
        key: "base",
        label: "Base",
        group: "stats",
        fields: [{ key: "temple", label: "Temple", kind: "number" }],
      },
      resources,
      { key: "objetos", label: "Objetos", group: "inventario", fields: [] },
      { key: "minifichas", label: "Mini-fichas", group: "minifichas", fields: [] },
    ],
  };
  const copy = (
    into: SheetDefinition,
    moduleKey = "recursos",
    {
      kind = "character",
      saved = into,
      from = source,
    }: {
      kind?: "character" | "mini";
      saved?: SheetDefinition;
      from?: SheetDefinition;
    } = {},
  ) => copyModule({ draft: into, kind, saved, source: from, moduleKey });
  const copied = (result: ReturnType<typeof copy>) => {
    if (!result.ok) throw new Error(result.reason);
    expect(issuesOf(result.draft)).toEqual([]);
    return { ...result, module: result.draft.modules.at(-1)! };
  };

  it("sin choques lo copia igual y avisa qué campo falta", () => {
    const result = copied(copy(draft));
    expect(result.module).toEqual(resources);
    expect(result.renamed).toEqual([]);
    expect(result.missing).toEqual([{ key: "temple", label: "Temple" }]);
  });

  it("con claves repetidas, las fórmulas, tiradas y efectos siguen a su campo", () => {
    const once = copied(copy(source));
    expect(once.missing).toEqual([]);
    const { module } = once;
    expect(module.key).toBe("recursos_2");
    expect(module.fields.map((field) => field.key)).toEqual([
      "aliento_2",
      "ritmo_2",
      "golpe_2",
      "sin_aire_2",
    ]);
    // Lo de afuera del módulo no cambia
    expect(module.fields[0]!.formula).toBe("@temple * 2");
    expect(module.fields[1]!.formula).toBe("@{aliento_2} + @aliento_2_max");
    expect(module.fields[2]!.default).toEqual({ notation: "1d6 + @ritmo_2" });
    expect(module.fields[3]!.config?.effects?.[0]?.target).toBe("aliento_2_max");
    expect(once.renamed[0]).toEqual({ label: "Aliento", from: "aliento", to: "aliento_2" });
    // Ni la plantilla de origen ni la otra copia
    expect(source.modules[2]).toEqual(resources);
    expect(keys(copied(copy(once.draft)).draft)).toContain("aliento_3");
  });

  it("el máximo de un recurso también choca", () => {
    const into = addField(draft, 1, "Aliento max", "number");
    const { module } = copied(copy(into));
    expect(module.fields[0]!.key).toBe("aliento_2");
    expect(module.fields[1]!.formula).toBe("@{aliento_2} + @aliento_2_max");
  });

  it("la clave nueva no pisa otra del módulo ni una que ya se nombra", () => {
    const from: SheetDefinition = {
      modules: [
        identity,
        {
          key: "marcial",
          label: "Marcial",
          group: "stats",
          fields: [
            { key: "fuerza", label: "Fuerza", kind: "number", formula: "@fuerza_3" },
            { key: "fuerza_2", label: "Otra", kind: "number", formula: "@fuerza" },
          ],
        },
      ],
    };
    const { module, missing } = copied(copy(draft, "marcial", { from }));
    expect(module.fields).toMatchObject([
      { key: "fuerza_4", formula: "@fuerza_3" },
      { key: "fuerza_2", formula: "@fuerza_4" },
    ]);
    expect(missing).toEqual([{ key: "fuerza_3", label: "fuerza_3" }]);
  });

  it("un campo de texto o de un módulo apagado no sirve para una fórmula", () => {
    const withTemple = (kind: "text" | "number", enabled: boolean): SheetDefinition => ({
      modules: [
        ...draft.modules,
        {
          key: "otro",
          label: "Otro",
          group: "stats",
          enabled,
          fields: [{ key: "temple", label: "Temple", kind }],
        },
      ],
    });
    expect(copied(copy(withTemple("text", true))).missing).toHaveLength(1);
    expect(copied(copy(withTemple("number", false))).missing).toHaveLength(1);
    expect(copied(copy(withTemple("number", true))).missing).toEqual([]);
  });

  it("una clave ya guardada con otro tipo no se reusa aunque el borrador la haya quitado", () => {
    const saved = addField(draft, 1, "Ritmo", "text");
    expect(copied(copy(draft, "recursos", { saved })).module.fields[1]!.key).toBe("ritmo_2");
    const same = addField(draft, 1, "Ritmo", "number");
    expect(copied(copy(draft, "recursos", { saved: same })).module.fields[1]!.key).toBe("ritmo");
  });

  it("los módulos únicos entran una sola vez, y una mini-ficha no lleva mini-fichas", () => {
    expect(copy(draft, "identidad")).toEqual({ ok: false, reason: "already" });
    const withObjects = copied(copy(draft, "objetos", { kind: "mini" })).draft;
    expect(copy(withObjects, "objetos")).toEqual({ ok: false, reason: "already" });
    expect(copied(copy(draft, "minifichas")).module.key).toBe("minifichas");
    expect(copy(draft, "minifichas", { kind: "mini" })).toEqual({ ok: false, reason: "notInMini" });
    expect(moduleCopyBlock(source, "mini", "recursos")).toBeNull();
    expect(copy(draft, "no_existe")).toEqual({ ok: false, reason: "notFound" });
  });

  it("si al cambiar las claves una fórmula pasa el tope, no copia nada", () => {
    const formula = `${"@a+".repeat(166)}@a`;
    const from: SheetDefinition = {
      modules: [
        identity,
        {
          key: "largo",
          label: "Largo",
          group: "stats",
          fields: [
            { key: "a", label: "A", kind: "number" },
            { key: "b", label: "B", kind: "number", formula },
          ],
        },
      ],
    };
    expect(copied(copy(draft, "largo", { from })).module.fields[1]!.formula).toBe(formula);
    const into = addField(draft, 1, "a", "number");
    expect(copy(into, "largo", { from })).toEqual({ ok: false, reason: "limits" });
  });
});
