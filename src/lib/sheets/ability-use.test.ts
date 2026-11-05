import { describe, expect, test } from "vitest";
import { LOCKED } from "@/engines/formula/evaluate";
import type { VariableResult } from "@/engines/formula/variables";
import { resourceMaxes } from "./ability-use";
import type { SheetField } from "./variables";

const field = (key: string, kind: SheetField["kind"]): SheetField => ({
  id: key,
  moduleId: "m",
  key,
  label: key,
  kind,
  config: {},
  value: {},
  formula: null,
  origin: "template",
  isHidden: false,
  position: "a",
});

describe("resourceMaxes", () => {
  const variables: Record<string, VariableResult> = {
    vida_max: { ok: true, value: 15 },
    mana_max: { ok: true, value: LOCKED },
    ki_max: { ok: false, error: { message: "mal", position: 0 } as never },
    fuerza: { ok: true, value: 12 },
  };

  test("toma el máximo calculado (con fórmula y efectos) de cada recurso", () => {
    expect(resourceMaxes([field("vida", "resource")], variables)).toEqual({ vida: 15 });
  });

  test("deja fuera lo que no es un recurso, lo bloqueado y los errores", () => {
    const fields = [
      field("fuerza", "number"),
      field("mana", "resource"),
      field("ki", "resource"),
      field("aura", "resource"),
    ];
    expect(resourceMaxes(fields, variables)).toEqual({});
  });
});
