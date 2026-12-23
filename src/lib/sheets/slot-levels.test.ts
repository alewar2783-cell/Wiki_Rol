import { expect, it } from "vitest";
import { slotBars } from "./slot-levels";

const name = (base: string, level: number) => `${base} nivel ${level}`;

it("arma un recurso por nivel y saltea los vacíos", () => {
  expect(slotBars(" Trucos ", ["4", "", "0", "2"], "pips", name)).toEqual([
    { label: "Trucos nivel 1", max: 4, display: "pips", level: 1 },
    { label: "Trucos nivel 4", max: 2, display: "pips", level: 4 },
  ]);
});

it("sin nombre, sin niveles o con algo que no es una cantidad no arma nada", () => {
  expect(slotBars("", ["4"], "pips", name)).toBeNull();
  expect(slotBars("Trucos", [""], "pips", name)).toBeNull();
  expect(slotBars("Trucos", ["4", "dos"], "boxes", name)).toBeNull();
  expect(slotBars("Trucos", ["41"], "boxes", name)).toBeNull();
});
