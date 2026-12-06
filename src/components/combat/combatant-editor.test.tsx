import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Combatant } from "@/engines/combat/types";
import { es } from "@/i18n/es";
import { CombatantEditor } from "./combatant-editor";

const hero: Combatant = {
  id: "c1",
  name: "Brisa",
  side: 0,
  stats: { v: "1d6", precision: "1d6", f: "1d8", dmg: "1d10", dmgD: "", dmgM: "" },
  vars: {},
  hp: 20,
  hpMax: 20,
  mana: 5,
  manaMax: 5,
  attacks: ["melee"],
  abilities: [],
  personality: "balanced",
  farOrReady: false,
  canSurrender: true,
};

const t = es.combat.editor;
const noop = () => undefined;
const render = (patch: Partial<Combatant> = {}) =>
  renderToStaticMarkup(
    <CombatantEditor combatant={{ ...hero, ...patch }} onChange={noop} onClose={noop} />,
  );

/** La etiqueta (con su casilla) que contiene ese texto. */
function labelOf(html: string, text: string): string {
  const end = html.indexOf(text);
  const start = html.lastIndexOf("<label", end);
  return html.slice(start, html.indexOf("</label>", end));
}

describe("CombatantEditor", () => {
  it("avisa que los cambios no tocan la ficha", () => {
    expect(render()).toContain(t.note);
  });

  it("una fórmula como 2d muestra el error del motor", () => {
    const html = render({ stats: { ...hero.stats, v: "2d" } });
    expect(html).toContain('role="alert"');
    expect(html).toContain('aria-invalid="true"');
  });

  it("sin DMG.D, «A distancia» está deshabilitado y dice por qué", () => {
    const html = render();
    expect(labelOf(html, t.attackLabel.ranged)).toContain(" disabled=");
    expect(html).toContain(t.attackMissing(es.combat.log.statLabel.dmgD));
  });

  it("con sus dados, «Cuerpo a cuerpo» se puede marcar", () => {
    expect(labelOf(render(), t.attackLabel.melee)).not.toContain(" disabled=");
  });

  it("Berserker deshabilita «Puede rendirse»", () => {
    const html = render({ personality: "berserker", canSurrender: false });
    expect(html).toContain(t.berserkerNoSurrender);
    expect(labelOf(html, t.canSurrender)).toContain(" disabled=");
  });

  it("un ataque marcado sin su dado se ve desmarcado", () => {
    const html = render({ stats: { ...hero.stats, dmg: "" } });
    expect(labelOf(html, t.attackLabel.melee)).not.toContain("checked");
  });

  it("avisa si el nombre ya lo tiene otro combatiente", () => {
    const html = renderToStaticMarkup(
      <CombatantEditor combatant={hero} otherNames={["Brisa"]} onChange={noop} onClose={noop} />,
    );
    expect(html).toContain(t.duplicateName);
    expect(render()).not.toContain(t.duplicateName);
  });

  it("una stat vacía se marca «sin valor»", () => {
    expect(render()).toContain(es.combat.setup.noValueFor(es.combat.log.statLabel.dmgM));
  });
});
