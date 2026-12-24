import { describe, expect, it } from "vitest";
import {
  canGoToNotes,
  type FieldChange,
  fieldChangeText,
  isOwnField,
  moveTargets,
} from "./field-changes";
import type { SheetField, SheetModule } from "./variables";

const field = (over: Partial<SheetField> = {}): SheetField => ({
  id: "f",
  moduleId: "a",
  key: "suerte",
  label: "Suerte",
  kind: "number",
  config: {},
  value: {},
  formula: null,
  origin: "player",
  isHidden: false,
  position: "a0",
  ...over,
});
const mod = (id: string, key: string, group: SheetModule["group"]): SheetModule => ({
  id,
  key,
  label: key,
  group,
  hud: false,
  isPublic: false,
  position: id,
});
const modules = [
  mod("a", "atributos", "stats"),
  mod("b", "estados", "hud"),
  mod("c", "recursos", "hud"),
  mod("d", "trasfondo", "trasfondo"),
  mod("e", "objetos", "inventario"),
  mod("f", "identidad", "hud"),
];
const ids = (one: SheetField) => moveTargets(one, one.moduleId, modules).map((target) => target.id);

describe("mover un campo propio", () => {
  it("va a cualquier módulo donde después se ve, también de otro grupo", () => {
    expect(ids(field())).toEqual(["c", "d"]);
    expect(ids(field({ kind: "status" }))).toEqual(["b", "c", "d"]);
    // Una barra en Información se dibuja con los recursos: mandarla ahí no haría nada
    expect(ids(field({ kind: "resource" }))).toEqual(["c"]);
  });

  it("lo del molde, las monedas y los espacios no son propios; un estado no va a Notas", () => {
    expect(isOwnField(field())).toBe(true);
    expect(isOwnField(field({ origin: "template" }))).toBe(false);
    expect(isOwnField(field({ config: { coin_value: 1 } }))).toBe(false);
    expect(isOwnField(field({ kind: "slot" }))).toBe(false);
    expect(canGoToNotes(field({ kind: "text" }))).toBe(true);
    expect(canGoToNotes(field({ kind: "status" }))).toBe(false);
  });
});

it("cuenta cada cambio en una frase", () => {
  const change: FieldChange = {
    id: "x",
    fieldId: "f",
    label: "Suerte",
    action: "move",
    at: "2026-12-23T00:00:00Z",
    who: null,
    hidden: false,
    fromModule: "Atributos",
    toModule: null,
    fromKind: "text",
    toKind: "number",
    was: "12 de oro",
  };
  expect(fieldChangeText(change)).toBe("«Suerte» se movió de Atributos a otro módulo");
  expect(fieldChangeText({ ...change, action: "convert" })).toBe("«Suerte» pasó de Texto a Número");
  expect(fieldChangeText({ ...change, action: "note" })).toBe("«Suerte» pasó a Notas");
});
