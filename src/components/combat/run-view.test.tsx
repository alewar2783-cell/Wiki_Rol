import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Combatant } from "@/engines/combat/types";
import { RunView, StepButtons } from "./run-view";

const fighter = (id: string, side: number, hp: number, dmg: string): Combatant => ({
  id,
  name: id === "g" ? "Gigante" : "Rata",
  side,
  stats: { v: "1d6", precision: "", f: "1d6", dmg, dmgD: "", dmgM: "" },
  vars: {},
  hp,
  hpMax: hp,
  mana: 0,
  manaMax: 0,
  attacks: ["melee"],
  abilities: [],
  personality: "berserker",
  farOrReady: false,
  canSurrender: false,
});

const combatants = [fighter("g", 0, 500, "10d10"), fighter("r", 1, 3, "1d2")];
const sideNames = { 0: "Bando 1", 1: "Bando 2" };
const noop = () => undefined;

describe("RunView", () => {
  it("pelea única: muestra la semilla, quién gana y el registro", () => {
    const html = renderToStaticMarkup(
      <RunView
        mode="single"
        combatants={combatants}
        seed={12345}
        sideNames={sideNames}
        onBack={noop}
      />,
    );
    expect(html).toContain("Semilla 12345");
    expect(html).toContain("Gana Bando 1");
    expect(html).toContain("Ronda 1");
    expect(html).toContain("Volver a armar");
    expect(html).not.toContain("Siguiente");
  });

  it("paso a paso: arranca sin registro, con los botones y el HP de cada uno", () => {
    const html = renderToStaticMarkup(
      <RunView
        mode="step"
        combatants={combatants}
        seed={12345}
        sideNames={sideNames}
        onBack={noop}
      />,
    );
    expect(html).toContain("Siguiente");
    expect(html).toContain("Hasta el final");
    expect(html).toContain("Volver a armar");
    expect(html).toContain("500/500 HP");
    expect(html).toContain("Todavía no hay nada en el registro.");
    expect(html).not.toContain("Gana");
  });
});

describe("StepButtons", () => {
  const render = (done: boolean) =>
    renderToStaticMarkup(<StepButtons done={done} onNext={noop} onToEnd={noop} onBack={noop} />);

  it("con la pelea en curso, Siguiente y Hasta el final están activos", () => {
    expect(render(false)).not.toContain('disabled=""');
  });

  it("al terminar se deshabilitan Siguiente y Hasta el final, pero no Volver a armar", () => {
    const html = render(true);
    expect(html.match(/ disabled=""/g)).toHaveLength(2);
    expect(html).toMatch(/<button type="button" class="[^"]*">Volver a armar/);
  });
});
