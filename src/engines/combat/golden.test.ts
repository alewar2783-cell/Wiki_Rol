import { describe, expect, it } from "vitest";
import { rolleandou } from "./rolleandou/fight";
import { runFight } from "./system";
import { lobo, lyra, ogro } from "./test-fixtures";

// La foto de una pelea sin habilidades: con la misma semilla, los eventos no pueden cambiar.

describe("la pelea de referencia", () => {
  it.each([1, 7, 99])("con la semilla %i da los mismos eventos", (seed) => {
    const result = runFight(rolleandou, { seed, combatants: [lyra, lobo, ogro] });
    expect(result.events).toMatchSnapshot();
  });
});
