import { expect, test } from "vitest";
import { defaultVisibility } from "./roll-input";

test("sin elegir nada, el GM tira en secreto y un jugador a la vista de la partida", () => {
  expect(defaultVisibility(true)).toBe("gm");
  expect(defaultVisibility(false)).toBe("all");
});
