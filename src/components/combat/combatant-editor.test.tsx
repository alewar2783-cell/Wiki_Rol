import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { CombatAbility } from "@/engines/combat/ability";
import type { Combatant } from "@/engines/combat/types";
import { esCombat } from "@/i18n/combat";
import { EXAMPLE_ABILITIES } from "@/lib/combat/examples";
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

const t = esCombat.editor;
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
    expect(html).toContain(t.attackMissing(esCombat.log.statLabel.dmgD));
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
    expect(render()).toContain(esCombat.setup.noValueFor(esCombat.log.statLabel.dmgM));
  });
});

describe("habilidades en el editor", () => {
  const example = EXAMPLE_ABILITIES[0];
  if (!example) throw new Error("falta el ejemplo");
  const ability = (
    id: string,
    name: string,
    extra: Partial<CombatAbility> = {},
  ): CombatAbility => ({
    id,
    name,
    manaCost: 4,
    usesLeft: 2,
    enabled: true,
    combat: example.combat,
    ...extra,
  });
  const renderWith = (abilities: CombatAbility[], catalog: CombatAbility[] = []) =>
    renderToStaticMarkup(
      <CombatantEditor
        combatant={{ ...hero, abilities }}
        catalog={catalog}
        onChange={noop}
        onClose={noop}
      />,
    );

  it("lista cada habilidad con casilla, maná, usos y botón de quitar", () => {
    const html = renderWith([
      ability("a", "Rayo"),
      ability("b", "Escudo", { enabled: false, usesLeft: null }),
    ]);
    expect(html).toContain(t.abilityRemove("Rayo"));
    expect(html).toContain(t.abilityMana("Rayo"));
    const rayo = html.slice(html.indexOf(`aria-label="${t.abilityEnabled("Rayo")}"`));
    expect(rayo.slice(0, 200)).toContain("checked");
    const escudo = html.slice(
      html.indexOf(`aria-label="${t.abilityEnabled("Escudo")}"`),
      html.indexOf(t.abilityRemove("Escudo")),
    );
    expect(escudo).not.toMatch(/\schecked/);
    // usos vacíos = ilimitados
    const usos = html.slice(html.indexOf(`aria-label="${t.abilityUses("Escudo")}"`));
    expect(usos.slice(0, 200)).toContain('value=""');
  });

  it("sin habilidades lo dice, y con catálogo ofrece solo las que no tiene", () => {
    expect(renderWith([])).toContain(t.abilitiesNone);
    const html = renderWith([ability("a", "Rayo")], [ability("a", "Rayo"), ability("b", "Escudo")]);
    expect(html).toContain(t.catalogLabel);
    expect(html).toContain(">Escudo</option>");
    expect(html).not.toContain(">Rayo</option>");
  });

  it("con todo el catálogo ya sumado avisa que no hay más", () => {
    expect(renderWith([ability("a", "Rayo")], [ability("a", "Rayo")])).toContain(t.catalogEmpty);
  });
});
