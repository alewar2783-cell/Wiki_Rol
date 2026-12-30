import { describe, expect, it } from "vitest";
import {
  type ChestInput,
  type Coin,
  countFor,
  kindRoll,
  KINDS,
  luckBands,
  parseRoll,
  PIECES,
  poliNeed,
  resolveChest,
  type RollId,
  ROLL_IDS,
  rollFor,
  rollOne,
  ROLLS,
  SIDES,
  type Step,
  type Tier,
} from "./chest";

const open = (patch: Partial<ChestInput>) =>
  resolveChest({ rolls: {}, picks: {}, luck: 0, relicUnlocked: false, ...patch });
const results = (steps: Step[] = []) =>
  Object.fromEntries(steps.map((step) => [step.id, step.result]));

/** Cuántas caras del dado dan cada opción. */
function faces(id: RollId, kind: "weapon" | "armor" | "relic" | "object") {
  const tally: Record<string, number> = {};
  for (let roll = 1; roll <= SIDES; roll++) {
    const chest = open({ rolls: { [id]: roll }, picks: { kinds: [kind] } });
    const key = results(chest.sections[0]?.steps)[id] ?? "nada";
    tally[key] = (tally[key] ?? 0) + 1;
  }
  return tally;
}

/** Cuántas caras del dado da cada resultado de suerte, de Nefasto a Perfecto. */
const luckFaces = (luck: number) =>
  luckBands(luck).map(([, upTo], index, all) => upTo - (all[index - 1]?.[1] ?? 0));

describe("la suerte", () => {
  it("con 20 o menos: 1-5, 6-10, 11-16 y después uno por número", () => {
    const table = [
      ["awful", 5],
      ["veryBad", 10],
      ["bad", 16],
      ["neutral", 17],
      ["good", 18],
      ["veryGood", 19],
      ["perfect", 20],
    ];
    for (const luck of [-70, 0, 20, 24]) expect(luckBands(luck)).toEqual(table);
  });

  it("cada 5 puntos arriba de 20 suman un número bueno", () => {
    expect(luckFaces(25)).toEqual([5, 5, 5, 2, 1, 1, 1]);
    expect(luckFaces(45)).toEqual([3, 4, 4, 3, 2, 2, 2]);
    expect(luckFaces(500)).toEqual([0, 0, 0, 5, 5, 5, 5]);
  });
});

describe("cuánto trae el cofre", () => {
  it("con suerte neutra, cada cantidad de 1 a 5 sale una de cada cinco", () => {
    const tally = [0, 0, 0, 0, 0];
    for (let roll = 1; roll <= SIDES; roll++) tally[countFor(roll, "neutral") - 1]! += 1;
    expect(tally).toEqual([4, 4, 4, 4, 4]);
  });

  it("la suerte mueve la cantidad sin salirse de 1 a 5", () => {
    const counts = (roll: number) =>
      (["awful", "veryBad", "bad", "neutral", "good", "veryGood", "perfect"] as Tier[]).map(
        (tier) => countFor(roll, tier),
      );
    expect(counts(10)).toEqual([2, 2, 3, 3, 4, 4, 5]);
    expect(counts(1)[0]).toBe(1);
    expect(counts(20)[6]).toBe(5);
  });

  it("la misma tirada vale más con más suerte, y también se puede elegir", () => {
    const rolls = { value: 10, luck: 15 };
    expect(open({ rolls })).toMatchObject({ count: 3, luck: { result: "bad" } });
    expect(open({ rolls, luck: 45 })).toMatchObject({ count: 4, luck: { result: "good" } });
    expect(open({ rolls, picks: { options: { luck: "perfect" } } }).count).toBe(5);
  });

  it("sin la tirada del jugador no hay resultado", () => {
    expect(open({ rolls: rollFor("gm") })).toMatchObject({
      luck: { result: null, again: false },
      count: null,
      sections: [],
      luckCost: 0,
    });
  });
});

describe("qué trae", () => {
  const kinds = { kindGold: 3, kindObject: 19, kindWeapon: 10, kindArmor: 18, kindRelic: 1 };
  const chest = (value: number, luck: number) =>
    open({ rolls: { ...kinds, value, luck } }).sections.map((one) => one.kind);

  it("con menos de 5 quedan los dados más altos; con 5, uno de cada tipo", () => {
    expect(chest(1, 1)).toEqual(["object"]);
    expect(chest(10, 17)).toEqual(["object", "weapon", "armor"]);
    expect(chest(20, 20)).toEqual([...KINDS]);
    expect(kindRoll("relic")).toBe("kindRelic");
  });

  it("si empatan, va primero reliquia, después armadura, arma, objeto y oro", () => {
    const tied = { kindGold: 9, kindObject: 9, kindWeapon: 9, kindArmor: 9, kindRelic: 9 };
    // Con suerte neutra, 1, 5, 9 y 13 dan de 1 a 4 cosas
    const kept = [1, 5, 9, 13].map((value) =>
      open({ rolls: { ...tied, value, luck: 17 } }).sections.map((one) => one.kind),
    );
    expect(kept).toEqual([
      ["relic"],
      ["armor", "relic"],
      ["weapon", "armor", "relic"],
      ["object", "weapon", "armor", "relic"],
    ]);
  });

  it("se pueden elegir los tipos a mano, sin tiradas", () => {
    const picked = open({ picks: { kinds: ["relic", "gold"] } });
    expect(picked.count).toBe(2);
    expect(picked.sections.map((one) => one.kind)).toEqual(["gold", "relic"]);
  });
});

describe("oro", () => {
  const gold = (goldGm: number, goldPlayer: number, coin?: Coin) =>
    open({ rolls: { goldGm, goldPlayer }, picks: { kinds: ["gold"], coin } }).sections[0]?.gold;

  it("el GM da la moneda y la suerte cuántas", () => {
    expect(gold(5, 1)).toEqual({ coin: "copper", amount: 50 });
    expect(gold(6, 17)).toEqual({ coin: "silver", amount: 300 });
    expect(gold(15, 20)).toEqual({ coin: "silver", amount: 2000 });
    expect(gold(16, 18)).toEqual({ coin: "gold", amount: 12 });
  });

  it("platino solo con todo a favor, y uno", () => {
    expect(gold(20, 20)).toEqual({ coin: "platinum", amount: 1 });
    expect(gold(20, 19)?.coin).toBe("gold");
    expect(gold(19, 20)?.coin).toBe("gold");
    expect(gold(1, 1, "platinum")).toEqual({ coin: "platinum", amount: 1 });
  });

  it("sin la tirada del jugador falta el resultado", () => {
    expect(open({ rolls: { goldGm: 5 }, picks: { kinds: ["gold"] } }).sections[0]?.gold).toBeNull();
    expect(open({ picks: { kinds: ["gold"], coin: "gold" } }).sections[0]?.gold).toEqual({
      coin: "gold",
      amount: null,
    });
  });
});

describe("porcentajes", () => {
  it("calidad: 15 % cada una y Mítico 10 %; Demoníaco y Divino no salen", () => {
    const quality = {
      common: 3,
      rare: 3,
      veryRare: 3,
      epic: 3,
      legendary: 3,
      heroic: 3,
      mythic: 2,
    };
    expect(faces("weaponQuality", "weapon")).toEqual(quality);
    expect(faces("armorQuality", "armor")).toEqual(quality);
  });

  it("especial y mágica 30 %; maldita con 1 a 3 y bendita con 18 a 20", () => {
    for (const kind of ["weapon", "armor", "relic"] as const) {
      expect(faces(`${kind}Special`, kind)).toEqual({ yes: 6, no: 14 });
      expect(faces(`${kind}Magic`, kind)).toEqual({ yes: 6, no: 14 });
      expect(faces(`${kind}Blessing`, kind)).toEqual({ cursed: 3, neutral: 14, blessed: 3 });
    }
  });

  it("reliquias: 40 % la creada, y niveles 1 a 5 parejos", () => {
    expect(faces("relicOwn", "relic")).toEqual({ own: 8, other: 12 });
    expect(faces("relicLevel", "relic")).toEqual({ 1: 4, 2: 4, 3: 4, 4: 4, 5: 4 });
  });

  it("de a 3 y de a 6 se reparten parejo y se repite con 19 o 20", () => {
    expect(faces("objectType", "object")).toEqual({
      wearable: 6,
      consumable: 6,
      loot: 6,
      nada: 2,
    });
    const again = (roll: number) =>
      open({ rolls: { objectType: roll }, picks: { kinds: ["object"] } }).sections[0]?.steps[0]
        ?.again;
    expect([18, 19, 20].map(again)).toEqual([false, true, true]);
  });

  it("cada tabla termina en 20, o en 18 si se repite, con cortes enteros", () => {
    for (const id of ROLL_IDS) {
      const spec: { bands?: readonly (readonly [string, number])[] } = ROLLS[id];
      if (!spec.bands) continue;
      expect([18, 20]).toContain(spec.bands.at(-1)?.[1]);
      expect(spec.bands.every(([, upTo]) => Number.isInteger(upTo))).toBe(true);
    }
  });
});

describe("Poli", () => {
  // La regla tal como la escribió Ale: menor, mayor y qué pide el tercer dado
  it.each([
    [15, 15, 0],
    [20, 16, 0],
    [14, 15, 17],
    [13, 15, 18],
    [12, 15, 19],
    [11, 15, 20],
    [10, 16, 20],
    [9, 17, 20],
    [8, 18, 20],
    [7, 19, 20],
    [6, 20, 20],
    [10, 15, null],
    [9, 16, null],
    [6, 19, null],
    [5, 20, null],
    [14, 14, null],
  ])("%i y %i piden %s, en cualquier orden", (a, b, need) => {
    expect(poliNeed(a, b)).toBe(need);
    expect(poliNeed(b, a)).toBe(need);
  });

  const weapon = (rolls: ChestInput["rolls"], poli?: boolean) =>
    open({
      rolls: { weaponQuality: 13, weaponSpecial: 15, ...rolls },
      picks: { kinds: ["weapon"], poli: { weapon: poli } },
    }).sections[0];
  const status = (weaponPoli1: number, weaponPoli2: number, weaponPoli3?: number) =>
    weapon({ weaponPoli1, weaponPoli2, weaponPoli3 })?.poli?.status;

  it("se tira solo si es legendaria o más, y especial", () => {
    expect(weapon({})?.poli).toEqual({ status: "rolling", need: null, existed: null });
    expect(weapon({ weaponQuality: 12 })?.poli).toBeNull();
    expect(weapon({ weaponSpecial: 14 })?.poli).toBeNull();
    expect(weapon({ weaponQuality: undefined })?.poli).toBeNull();
  });

  it("el tercer dado pasa, falla o se repite", () => {
    expect(status(16, 15)).toBe("yes");
    expect(status(10, 15)).toBe("no");
    expect(status(20, 6)).toBe("rolling");
    expect([14, 15, 19, 20].map((third) => status(20, 6, third))).toEqual([
      "no",
      "again",
      "again",
      "yes",
    ]);
    expect([14, 16, 17].map((third) => status(14, 18, third))).toEqual(["no", "again", "yes"]);
  });

  it("el tercer dado se pide solo si hace falta, y si ya existía solo si es Poli", () => {
    expect(results(weapon({ weaponPoli1: 16, weaponPoli2: 16 })?.steps)).not.toHaveProperty(
      "weaponPoli3",
    );
    expect(results(weapon({ weaponPoli1: 14, weaponPoli2: 16 })?.steps)).toHaveProperty(
      "weaponPoli3",
    );
    const poli = weapon({ weaponPoli1: 16, weaponPoli2: 16, weaponExisted: 11 })?.poli;
    expect(poli?.existed?.result).toBe("existing");
    expect(weapon({ weaponPoli1: 1, weaponPoli2: 1 })?.poli?.existed).toBeNull();
  });

  it("se puede decidir a mano", () => {
    expect(weapon({}, true)?.poli?.status).toBe("yes");
    expect(weapon({ weaponPoli1: 20, weaponPoli2: 20 }, false)?.poli?.status).toBe("no");
  });

  it("la armadura lleva dos tiradas del jugador y también puede ser Poli", () => {
    const armor = open({
      rolls: { armorOwned: 10, armorWeight: 17, armorPoli1: 15, armorPoli2: 15 },
      picks: { kinds: ["armor"], options: { armorQuality: "mythic", armorSpecial: "yes" } },
    }).sections[0];
    expect(results(armor?.steps)).toMatchObject({ armorOwned: "owned", armorWeight: "heavy" });
    expect(armor?.poli?.status).toBe("yes");
  });
});

describe("la suerte que se gasta", () => {
  const cost = (picks: ChestInput["picks"]) => open({ picks }).luckCost;
  const quality = (weaponQuality: string) =>
    cost({ kinds: ["weapon"], options: { weaponQuality } });

  it("la calidad gasta desde Épico", () => {
    const all = ["common", "rare", "veryRare", "epic", "legendary", "heroic", "mythic"];
    expect(all.map(quality)).toEqual([0, 0, 0, 1, 2, 3, 4]);
  });

  it("suma lo especial, mágico y bendito, la moneda y la Poli de todo el cofre", () => {
    const options = {
      weaponQuality: "mythic",
      weaponSpecial: "yes",
      weaponMagic: "yes",
      weaponBlessing: "blessed",
      relicMagic: "yes",
      relicBlessing: "cursed",
    };
    expect(cost({ kinds: ["weapon"], options })).toBe(7);
    expect(cost({ kinds: ["weapon"], options, poli: { weapon: true } })).toBe(17);
    expect(cost({ kinds: ["weapon", "relic", "gold"], options, coin: "gold" })).toBe(9);
    expect(cost({ kinds: ["gold"], coin: "platinum" })).toBe(5);
    expect(cost({ kinds: ["gold"], coin: "silver" })).toBe(0);
  });
});

describe("objetos y reliquias", () => {
  const object = (options: Partial<Record<RollId, string>>) =>
    Object.keys(results(open({ picks: { kinds: ["object"], options } }).sections[0]?.steps));

  it("cada tipo de objeto pide lo suyo", () => {
    expect(object({})).toEqual(["objectType"]);
    expect(object({ objectType: "wearable" })).toEqual(["objectType", "bodyPart"]);
    for (const part of Object.keys(PIECES))
      expect(object({ objectType: "wearable", bodyPart: part })).toContain(`piece_${part}`);
    expect(object({ objectType: "consumable" })).toEqual(["objectType", "consumable"]);
    expect(object({ objectType: "loot" })).toEqual(["objectType", "lootType"]);
  });

  it("si sale su reliquia creada no hay más tiradas; si ya la tiene, no se tira", () => {
    const relic = (relicOwn: number, relicUnlocked: boolean) =>
      open({ rolls: { relicOwn }, picks: { kinds: ["relic"] }, relicUnlocked }).sections[0]?.steps;
    expect(results(relic(8, false))).toEqual({ relicOwn: "own" });
    expect(relic(9, false)).toHaveLength(6);
    expect(results(relic(1, true))).not.toHaveProperty("relicOwn");
  });
});

describe("tirar y escribir", () => {
  it("tira los dados de quien corresponde, dentro de sus caras", () => {
    const mine = rollFor("gm", () => 0.999);
    expect(mine.value).toBe(20);
    expect(mine.objectType).toBe(18);
    expect(mine.luck).toBeUndefined();
    expect(Object.keys(rollFor("both"))).toHaveLength(ROLL_IDS.length);
    expect(rollFor("player")).not.toHaveProperty("value");
  });

  it("los dados de los tipos no empatan entre sí", () => {
    for (let times = 0; times < 50; times++) {
      const rolls = rollFor("gm");
      const kinds = KINDS.map((kind) => rolls[kindRoll(kind)]);
      expect(new Set(kinds).size).toBe(KINDS.length);
    }
    expect(rollOne("kindGold", { kindRelic: 20 }, () => 0.999)).toBe(19);
  });

  it("el tercer dado de la Poli nunca cae donde se repite", () => {
    const seen = new Set<number>();
    for (let face = 0; face < 20; face++) {
      seen.add(rollOne("armorPoli3", { armorPoli1: 20, armorPoli2: 6 }, () => face / 20));
      expect(rollOne("weaponPoli3", {}, () => face / 20)).toBe(face + 1);
    }
    expect([...seen].sort((a, b) => a - b)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 20,
    ]);
  });

  it("solo acepta números que un D20 puede sacar", () => {
    expect(parseRoll(" 18 ")).toBe(18);
    for (const bad of ["", "0", "21", "-3", "2.5", "x"]) expect(parseRoll(bad)).toBeNull();
  });

  it("elegir una opción le gana al dado", () => {
    const step = open({
      rolls: { weaponQuality: 1 },
      picks: { kinds: ["weapon"], options: { weaponQuality: "mythic" } },
    }).sections[0]?.steps[0];
    expect(step).toMatchObject({ roll: 1, result: "mythic", again: false });
  });
});
