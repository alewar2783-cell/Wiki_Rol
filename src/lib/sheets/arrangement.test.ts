import { describe, expect, it } from "vitest";
import {
  applyArrangement,
  areaModules,
  chooseField,
  chooseImageSize,
  chooseModule,
  conversionsFor,
  EMPTY_ARRANGEMENT,
  hasOwnOrder,
  hideInSummary,
  moveInOrder,
  orderBy,
  placeInOrder,
  readArrangement,
  resetOrder,
  stepInOrder,
  variantFor,
  withOrder,
} from "./arrangement";
import type { SheetField, SheetModule } from "./variables";

const box = (id: string, extra: Partial<SheetModule> = {}): SheetModule => ({
  id,
  key: id,
  label: id.toUpperCase(),
  group: "hud",
  hud: false,
  isPublic: false,
  position: id,
  ...extra,
});
const field = (id: string, moduleId: string, extra: Partial<SheetField> = {}): SheetField => ({
  id,
  moduleId,
  key: id,
  label: id,
  kind: "resource",
  config: { display: "bar" },
  value: {},
  formula: null,
  origin: "template",
  isHidden: false,
  position: id,
  ...extra,
});
const modules = [box("a"), box("b"), box("s", { group: "stats" })];
const fields = [field("vida", "a"), field("mana", "a"), field("furia", "b")];
const idsOf = (list: { id: string }[]) => list.map((one) => one.id);

describe("readArrangement", () => {
  it("descarta lo roto sin perder lo que sirve", () => {
    expect(readArrangement(null)).toEqual(EMPTY_ARRANGEMENT);
    expect(readArrangement("x")).toEqual(EMPTY_ARRANGEMENT);
    expect(
      readArrangement({
        modules: { a: { view: "cubo", hidden: "si", label: "  " }, b: { view: "list" } },
        fields: { vida: { display: "pips", module: 3 }, mana: 7 },
        moduleOrder: ["b", 4],
        fieldOrder: {},
        starredReminders: ["pagar la posada", 3],
        imageOrder: ["cara", 1],
        imageSizes: { cara: "wide", cuerpo: "enorme" },
        pins: ["/w/eldoria/mapas/1", "/w/eldoria/mapas/1", "https://otro.sitio/", 4],
      }),
    ).toEqual({
      modules: { b: { view: "list" } },
      fields: { vida: { display: "pips" } },
      moduleOrder: ["b"],
      fieldOrder: [],
      starredReminders: ["pagar la posada"],
      imageOrder: ["cara"],
      imageSizes: { cara: "wide" },
      pins: ["/w/eldoria/mapas/1"],
      summaryOrder: [],
      summaryHidden: [],
      categoryOrder: [],
      abilityOrder: [],
      itemOrder: [],
    });
  });
});

describe("applyArrangement", () => {
  it("sin nada guardado la ficha queda igual", () => {
    const view = applyArrangement(modules, fields, EMPTY_ARRANGEMENT);
    expect(view.modules).toEqual(modules);
    expect(view.fieldsOf("a")).toEqual(fields.slice(0, 2));
    expect(view.hiddenModules).toEqual([]);
    expect(view.hiddenFields).toEqual([]);
  });

  it("una barra cargada en Información se ve con los recursos, si hay dónde", () => {
    const info = box("info", { group: "trasfondo" });
    const armor = field("armadura", "info", { kind: "resource" });
    const life = field("vida", "a", { kind: "resource" });
    const view = applyArrangement([box("a"), info], [life, armor], EMPTY_ARRANGEMENT);
    expect(view.fieldsOf("a").map((one) => one.id)).toEqual(["vida", "armadura"]);
    expect(view.fieldsOf("info")).toEqual([]);
    // Un compañero que no ve los recursos la sigue viendo en su lugar
    const alone = applyArrangement([info], [armor], EMPTY_ARRANGEMENT);
    expect(alone.fieldsOf("info")).toEqual([armor]);
  });

  it("cambia la forma, el nombre, el orden y saca de la vista", () => {
    const view = applyArrangement(modules, fields, {
      ...EMPTY_ARRANGEMENT,
      modules: { a: { label: "Mis cosas" }, b: { hidden: true } },
      fields: { vida: { display: "pips" }, mana: { hidden: true } },
      moduleOrder: ["b", "a"],
      fieldOrder: [],
    });
    expect(view.modules.map((one) => one.label)).toEqual(["Mis cosas", "S"]);
    expect(idsOf(view.hiddenModules)).toEqual(["b"]);
    expect(idsOf(view.hiddenFields)).toEqual(["mana"]);
    expect(view.fieldsOf("a")[0]?.config.display).toBe("pips");
  });

  it("mueve un campo solo a un módulo que existe y es del mismo grupo", () => {
    const move = (to: string) =>
      applyArrangement(modules, fields, chooseField(EMPTY_ARRANGEMENT, "vida", { module: to }));
    expect(idsOf(move("b").fieldsOf("b"))).toEqual(["vida", "furia"]);
    expect(idsOf(move("s").fieldsOf("a"))).toEqual(["vida", "mana"]);
    expect(idsOf(move("no-existe").fieldsOf("a"))).toEqual(["vida", "mana"]);
  });

  it("la identidad no se puede sacar de la vista", () => {
    const view = applyArrangement(
      [box("identidad")],
      [],
      chooseModule(EMPTY_ARRANGEMENT, "identidad", { hidden: true }),
    );
    expect(idsOf(view.modules)).toEqual(["identidad"]);
  });
});

describe("orden", () => {
  const list = [{ id: "1" }, { id: "2" }, { id: "3" }];

  it("lo nuevo se queda donde estaba", () => {
    expect(idsOf(orderBy(list, ["3", "1", "borrado"]))).toEqual(["3", "2", "1"]);
  });

  it("subir y bajar", () => {
    expect(moveInOrder([], ["1", "2", "3"], "3", -1)).toEqual(["1", "3", "2"]);
    expect(moveInOrder(["x"], ["1", "2"], "1", 1)).toEqual(["x", "2", "1"]);
    expect(moveInOrder(["x"], ["1", "2"], "1", -1)).toEqual(["x"]);
  });

  it("soltar antes o después de otro", () => {
    expect(placeInOrder(["1", "2", "3"], "3", "1", "before")).toEqual(["3", "1", "2"]);
    expect(placeInOrder(["1", "2", "3"], "1", "2", "after")).toEqual(["2", "1", "3"]);
    expect(placeInOrder(["1", "2"], "1", "1", "after")).toEqual(["1", "2"]);
    expect(placeInOrder(["1", "2"], "1", "ajeno", "after")).toEqual(["1", "2"]);
  });

  it("un lugar antes o después, sin pasarse de los bordes", () => {
    expect(stepInOrder(["1", "2", "3"], "2", 1)).toEqual(["1", "3", "2"]);
    expect(stepInOrder(["1", "2", "3"], "2", -1)).toEqual(["2", "1", "3"]);
    expect(stepInOrder(["1", "2"], "1", -1)).toEqual(["1", "2"]);
    expect(stepInOrder(["1", "2"], "ajeno", 1)).toEqual(["1", "2"]);
  });

  it("ordenar una parte no mueve lo demás", () => {
    expect(withOrder(["a", "b", "c", "d"], ["d", "b"])).toEqual(["a", "d", "c", "b"]);
    expect(withOrder(["a", "c"], ["b", "c", "d"])).toEqual(["a", "b", "c", "d"]);
    expect(withOrder([], ["b", "a"])).toEqual(["b", "a"]);
  });

  it("volver al orden original borra solo el orden de esa parte", () => {
    const own = {
      ...hideInSummary(EMPTY_ARRANGEMENT, "notas", true),
      summaryOrder: ["stats"],
      itemOrder: ["x"],
    };
    const back = resetOrder(own, "summary");
    expect(hasOwnOrder(own, "summary")).toBe(true);
    expect(hasOwnOrder(back, "summary")).toBe(false);
    expect(back.itemOrder).toEqual(["x"]);
    expect(back.summaryHidden).toEqual(["notas"]);
  });

  it("sacar algo del Resumen y volver a mostrarlo", () => {
    const hidden = hideInSummary(hideInSummary(EMPTY_ARRANGEMENT, "gear", true), "gear", true);
    expect(hidden.summaryHidden).toEqual(["gear"]);
    expect(hideInSummary(hidden, "gear", false).summaryHidden).toEqual([]);
  });

  it("lo guardado roto se descarta", () => {
    const read = readArrangement({ abilityOrder: ["a", 3, null], itemOrder: "x" });
    expect(read.abilityOrder).toEqual(["a"]);
    expect(read.itemOrder).toEqual([]);
  });

  it("en stats las Primarias van primero", () => {
    const stats = [box("x", { group: "stats" }), box("p", { group: "stats", hud: true })];
    expect(idsOf(areaModules(stats, "stats"))).toEqual(["p", "x"]);
    expect(idsOf(areaModules(stats, "stats", ["x", "p"]))).toEqual(["x", "p"]);
  });
});

it("la forma de un módulo solo cambia si se elige otra", () => {
  expect(variantFor("primary", undefined)).toBe("primary");
  expect(variantFor("primary", "cards")).toBe("primary");
  expect(variantFor("primary", "list")).toBe("rows");
  expect(variantFor("rows", "bars")).toBe("meters");
  expect(variantFor("meters", "cards")).toBe("cards");
});

it("quitar una elección borra la entrada", () => {
  const chosen = chooseModule(EMPTY_ARRANGEMENT, "a", { view: "list" });
  expect(chooseModule(chosen, "a", { view: undefined }).modules).toEqual({});
});

it("qué tipos se ofrecen al convertir", () => {
  expect(conversionsFor({ kind: "resource", config: {}, formula: null })).toEqual([
    "number",
    "checkbox",
    "text",
    "training",
  ]);
  expect(conversionsFor({ kind: "status", config: {}, formula: null })).toEqual([]);
  expect(conversionsFor({ kind: "number", config: { coin_value: 1 }, formula: null })).toEqual([]);
  expect(conversionsFor({ kind: "number", config: {}, formula: "1" })).toEqual([]);
});

describe("chooseImageSize", () => {
  it("guarda ancha o alta; chica es no guardar nada", () => {
    const wide = chooseImageSize(EMPTY_ARRANGEMENT, "cara", "wide");
    expect(wide.imageSizes).toEqual({ cara: "wide" });
    expect(chooseImageSize(wide, "cara", null).imageSizes).toEqual({});
  });
});
