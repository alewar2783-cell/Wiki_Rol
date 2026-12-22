import { describe, expect, test } from "vitest";
import { factFrom } from "./add-field-form";

describe("factFrom: el tipo del dato sale de lo que se escribió", () => {
  test.each([
    ["170", { kind: "number", value: { number: 170 } }],
    ["1,75", { kind: "number", value: { number: 1.75 } }],
    ["1,75 m", { kind: "text", value: { text: "1,75 m" } }],
    ["Dorado", { kind: "text", value: { text: "Dorado" } }],
    ["1d8 + 2", { kind: "dice", value: { notation: "1d8 + 2" } }],
    ["d20", { kind: "dice", value: { notation: "d20" } }],
    ["", { kind: "number" }],
  ])("«%s»", (text, expected) => {
    expect(factFrom("auto", text)).toEqual(expected);
  });

  test("con el tipo elegido, el valor va en ese tipo", () => {
    expect(factFrom("text", "20")).toEqual({ kind: "text", value: { text: "20" } });
    expect(factFrom("resource", "8")).toEqual({
      kind: "resource",
      value: { current: 8, max: 8 },
    });
    expect(factFrom("number", "alto")).toEqual({ kind: "number" });
  });
});
