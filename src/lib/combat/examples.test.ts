import { describe, expect, it } from "vitest";

import { parseAbilityCombat } from "./ability-schema";
import { EXAMPLE_ABILITIES } from "./examples";

describe("EXAMPLE_ABILITIES", () => {
  it("son dos y pasan el esquema", () => {
    expect(EXAMPLE_ABILITIES.map((a) => a.name)).toEqual([
      "Batido de velocidad",
      "Disparo certero",
    ]);
    for (const a of EXAMPLE_ABILITIES) expect(parseAbilityCombat(a.combat)).not.toBeNull();
  });
});
