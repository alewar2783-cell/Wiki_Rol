import { describe, expect, test } from "vitest";
import type { VariableResult } from "@/engines/formula/variables";
import type { SheetField, SheetView } from "@/lib/sheets/variables";
import { esCombat } from "@/i18n/combat";
import { combatAbilities, combatantFromSheet } from "./from-sheet";
import { ROLLEANDOU_DEFAULT_MAP } from "./stat-map";

// Una ficha inventada (Brisa), armada a mano con el molde de Rolleandou.
function field(key: string, kind: SheetField["kind"], value: Record<string, unknown>): SheetField {
  return {
    id: key,
    moduleId: "m",
    key,
    label: key,
    kind,
    config: {},
    value,
    formula: null,
    origin: "template",
    isHidden: false,
    position: key,
  };
}
const dice = (key: string, notation: string) => field(key, "dice", { notation });

function sheetOf(fields: SheetField[], miniName?: string): SheetView {
  return {
    id: "s1",
    worldId: "w1",
    kind: miniName ? "mini" : "character",
    participationId: null,
    mini: miniName
      ? {
          name: miniName,
          ownerParticipationId: null,
          ownerCharacterName: null,
          durationKind: null,
          roundsLeft: null,
          dismissed: false,
          starred: false,
          templateName: null,
        }
      : null,
    playthroughId: "p1",
    pageId: "pg1",
    templateId: null,
    appliedVersion: 1,
    viewer: "gm",
    character: { name: "Brisa", playerName: null, portraitAssetId: null },
    modules: [],
    fields,
  };
}

const ok = (value: number): VariableResult => ({ ok: true, value });
const rolleandou = [
  dice("velocidad", "1d20"),
  dice("precision", "1d12"),
  dice("fuerza", "1d6"),
  dice("dano", "1d8"),
  dice("dano_magico", "2d4"),
];

function build(
  fields: SheetField[],
  extra: {
    variables?: Record<string, VariableResult>;
    diceBonus?: Record<string, number>;
    miniName?: string;
  } = {},
) {
  return combatantFromSheet({
    id: "c1",
    side: 1,
    sheet: sheetOf(fields, extra.miniName),
    variables: extra.variables ?? {},
    diceBonus: extra.diceBonus ?? {},
    map: ROLLEANDOU_DEFAULT_MAP,
  });
}

describe("combatantFromSheet", () => {
  test("el bono de un efecto se suma a la notación del dado", () => {
    expect(build(rolleandou, { diceBonus: { velocidad: 2 } }).stats.v).toBe("1d20 + 2");
  });

  test("la vida y su máximo salen de las variables", () => {
    const result = build(rolleandou, { variables: { vida: ok(15), vida_max: ok(20) } });
    expect(result.hp).toBe(15);
    expect(result.hpMax).toBe(20);
    expect(result.mana).toBe(0);
    expect(result.manaMax).toBe(0);
  });

  test("el maná sale igual que la vida", () => {
    const result = build(rolleandou, { variables: { mana: ok(3), mana_max: ok(8) } });
    expect(result.mana).toBe(3);
    expect(result.manaMax).toBe(8);
  });

  test("sin dano_distancia la stat de distancia vale 0 y no hay ataque a distancia", () => {
    const result = build(rolleandou);
    expect(result.stats.dmgD).toBe("0");
    expect(result.attacks).not.toContain("ranged");
    expect(result.attacks).toEqual(["melee", "unarmed", "magic"]);
  });

  test("con precisión y daño a distancia tiene ataque a distancia", () => {
    const result = build([...rolleandou, dice("dano_distancia", "1d6")]);
    expect(result.attacks).toContain("ranged");
  });

  test("una ficha de D&D (sin velocidad) deja V en 0", () => {
    const result = build([dice("fuerza", "1d6"), dice("dano", "1d8")]);
    expect(result.stats.v).toBe("0");
    expect(result.attacks).toEqual(["melee", "unarmed"]);
  });

  test("una ficha sin ningún dato pelea igual, con todo en 0", () => {
    const result = build([dice("dano", "")]);
    expect(Object.values(result.stats)).toEqual(["0", "0", "0", "0", "0", "0"]);
    expect(result).toMatchObject({ hp: 0, hpMax: 0, mana: 0, attacks: ["unarmed"] });
  });

  test("un número (la FUE de D&D) no es un dado: no se inventa un golpe con él", () => {
    const result = build([field("fuerza", "number", { number: 16 })], {
      variables: { fuerza: ok(16) },
    });
    expect(result.stats.f).toBe("0");
    expect(result.attacks).toEqual(["unarmed"]);
  });

  test("un dado con @variable conserva la notación y las variables traen el número", () => {
    const result = build([dice("velocidad", "1d20 + @mod_destreza")], {
      variables: {
        mod_destreza: ok(3),
        texto: { ok: true, value: "locked" },
        roto: { ok: false, error: { kind: "variable", message: "x" } as never },
      },
    });
    expect(result.stats.v).toBe("1d20 + @mod_destreza");
    expect(result.vars).toEqual({ mod_destreza: 3 });
  });

  test("el nombre es el de la mini-ficha si la hay, y si no el del personaje", () => {
    expect(build(rolleandou).name).toBe("Brisa");
    expect(build(rolleandou, { miniName: "Lobo gris" }).name).toBe("Lobo gris");
  });

  test("valores por defecto del combatiente", () => {
    const result = build(rolleandou);
    expect(result).toMatchObject({
      id: "c1",
      side: 1,
      personality: "balanced",
      farOrReady: false,
      canSurrender: true,
    });
  });
});

describe("combatAbilities", () => {
  const buff = {
    type: "buff",
    target: "self",
    concentration: null,
    modifiers: [{ stat: "v", op: "percent", value: "25", appliesTo: "roll", turns: 2 }],
  };
  const entry = (over: Partial<Parameters<typeof combatAbilities>[0][number]> = {}) => ({
    id: "a1",
    name: "Batido",
    combat: buff,
    costs: [],
    usesCurrent: null,
    ...over,
  });

  test("suma los costos de maná y deja la habilidad activada", () => {
    const { abilities, warnings } = combatAbilities(
      [
        entry({
          costs: [
            { kind: "resource", key: "mana", amount: 10 },
            { kind: "resource", key: "mana", amount: 5 },
          ],
        }),
      ],
      "mana",
    );
    expect(warnings).toEqual([]);
    expect(abilities).toEqual([
      { id: "a1", name: "Batido", manaCost: 15, usesLeft: null, enabled: true, combat: buff },
    ]);
  });

  test("otros costos se ignoran con un aviso, pero la habilidad queda", () => {
    const { abilities, warnings } = combatAbilities(
      [
        entry({
          costs: [
            { kind: "resource", key: "mana", amount: 3 },
            { kind: "resource", key: "rabia", amount: 1 },
            { kind: "item", itemId: "i1", amount: 1 },
          ],
        }),
      ],
      "mana",
    );
    expect(abilities[0]?.manaCost).toBe(3);
    expect(warnings).toEqual([esCombat.warnings.otherCosts("Batido")]);
  });

  test("un combat inválido se ignora con un aviso", () => {
    const { abilities, warnings } = combatAbilities([entry({ combat: { type: "magia" } })], "mana");
    expect(abilities).toEqual([]);
    expect(warnings).toEqual([esCombat.warnings.invalidCombat("Batido")]);
  });

  test("sin combat (null o ausente) no es una habilidad de combate y no avisa", () => {
    const { abilities, warnings } = combatAbilities(
      [entry({ combat: null }), entry({ id: "a2", combat: undefined })],
      "mana",
    );
    expect(abilities).toEqual([]);
    expect(warnings).toEqual([]);
  });

  test("los usos que quedan pasan tal cual", () => {
    const { abilities } = combatAbilities([entry({ usesCurrent: 2 })], "mana");
    expect(abilities[0]?.usesLeft).toBe(2);
  });
});
