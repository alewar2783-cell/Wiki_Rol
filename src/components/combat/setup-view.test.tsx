import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { validateFight } from "@/engines/combat/rolleandou/fight";
import { EXAMPLE_ABILITIES } from "@/lib/combat/examples";
import { esCombat } from "@/i18n/combat";
import {
  addCombatants,
  type CombatantTemplate,
  flattenSetup,
  initialSetup,
  type SetupState,
} from "./setup-state";
import { SetupView } from "./setup-view";

const ogre: CombatantTemplate = {
  name: "Ogro",
  stats: { v: "1d6", precision: "", f: "1d8", dmg: "1d10", dmgD: "", dmgM: "" },
  vars: {},
  hp: 30,
  hpMax: 30,
  mana: 0,
  manaMax: 0,
  attacks: ["melee"],
  abilities: [],
  personality: "balanced",
  farOrReady: false,
  canSurrender: true,
};

const noop = () => undefined;
const render = (state: SetupState, warnings: string[] = []) =>
  renderToStaticMarkup(
    <SetupView
      state={state}
      roster={[
        { sheetId: "s1", name: "Brisa", kind: "character", group: "Partida 1" },
        { sheetId: "s2", name: "Ogro", kind: "model", group: "Modelos" },
      ]}
      busy={false}
      error={null}
      warnings={warnings}
      onAddSide={noop}
      onRemoveSide={noop}
      onRenameSide={noop}
      onAddFromRoster={noop}
      onAddQuick={noop}
      onRemoveCombatant={noop}
      onEdit={noop}
      onRun={noop}
    />,
  );

let n = 0;
const newId = () => `id-${++n}`;

/** El botón con ese texto, desde su etiqueta de apertura. */
function buttonOf(html: string, text: string): string {
  const end = html.indexOf(`${text}</button>`);
  return html.slice(html.lastIndexOf("<button", end), end);
}

describe("SetupView", () => {
  it("con un solo bando, «Pelea única» está deshabilitado y dice por qué", () => {
    const base = initialSetup(newId);
    const state = addCombatants(base, base.sides[0]?.id ?? "", ogre, 2, newId);
    const html = render(state);
    const message = validateFight(flattenSetup(state));
    expect(message).not.toBeNull();
    expect(html).toContain(message);
    expect(buttonOf(html, esCombat.setup.runSingle)).toContain(" disabled=");
    expect(buttonOf(html, esCombat.setup.runStep)).toContain(" disabled=");
  });

  it("con dos bandos con gente, los botones de correr están habilitados", () => {
    const base = initialSetup(newId);
    let state = addCombatants(base, base.sides[0]?.id ?? "", ogre, 1, newId);
    state = addCombatants(state, state.sides[1]?.id ?? "", ogre, 1, newId);
    const html = render(state);
    expect(buttonOf(html, esCombat.setup.runSingle)).not.toContain(" disabled=");
  });

  it("muestra el contador, el selector agrupado y marca la stat sin valor", () => {
    const base = initialSetup(newId);
    const html = render(addCombatants(base, base.sides[0]?.id ?? "", ogre, 3, newId));
    expect(html).toContain("3 / 24");
    expect(html).toContain('<optgroup label="Modelos"');
    expect(html).toContain('<optgroup label="Partida 1"');
    expect(html).toContain(esCombat.setup.noValueFor(esCombat.log.statLabel.precision));
  });
});

describe("SetupView avisos", () => {
  it("un nombre en blanco apaga los botones y dice por qué", () => {
    const base = initialSetup(newId);
    let state = addCombatants(base, base.sides[0]?.id ?? "", ogre, 1, newId);
    state = addCombatants(state, state.sides[1]?.id ?? "", { ...ogre, name: "  " }, 1, newId);
    // (el nombre en blanco se arma a mano: addCombatants lo usa tal cual al ser una sola copia)
    const blank = { ...state.sides[1]!.combatants[0]!, name: " " };
    state = { sides: [state.sides[0]!, { ...state.sides[1]!, combatants: [blank] }] };
    const html = render(state);
    expect(html).toContain(esCombat.setup.blankName);
    expect(buttonOf(html, esCombat.setup.runSingle)).toContain(" disabled=");
  });

  it("un combatiente con HP 0 muestra el aviso pero no bloquea", () => {
    const base = initialSetup(newId);
    let state = addCombatants(base, base.sides[0]?.id ?? "", { ...ogre, hp: 0 }, 1, newId);
    state = addCombatants(state, state.sides[1]?.id ?? "", ogre, 1, newId);
    const html = render(state);
    expect(html).toContain(esCombat.setup.startsDown);
    expect(buttonOf(html, esCombat.setup.runSingle)).not.toContain(" disabled=");
  });
});

describe("SetupView: avisos y habilidades", () => {
  it("muestra los avisos de carga", () => {
    const state = initialSetup(newId);
    const html = render(state, ["«Rayo»: aviso de prueba"]);
    expect(html).toContain("«Rayo»: aviso de prueba");
    expect(html).toContain('role="status"');
  });

  it("sin avisos de carga y con una pelea válida no hay ningún mensaje de estado", () => {
    const base = initialSetup(newId);
    let state = addCombatants(base, base.sides[0]?.id ?? "", ogre, 1, newId);
    state = addCombatants(state, state.sides[1]?.id ?? "", ogre, 1, newId);
    expect(validateFight(flattenSetup(state))).toBeNull();
    expect(render(state)).not.toContain('role="status"');
  });

  it("cuenta las habilidades de un combatiente", () => {
    const ability = EXAMPLE_ABILITIES[0];
    if (!ability) throw new Error("falta el ejemplo");
    const base = initialSetup(newId);
    const state = addCombatants(
      base,
      base.sides[0]?.id ?? "",
      {
        ...ogre,
        abilities: [
          {
            id: "a",
            name: ability.name,
            manaCost: 1,
            usesLeft: null,
            enabled: true,
            combat: ability.combat,
          },
        ],
      },
      1,
      newId,
    );
    expect(render(state)).toContain(esCombat.setup.abilitiesCount(1));
  });
});
