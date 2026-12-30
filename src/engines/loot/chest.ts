import { rollDie, type Rng } from "../dice/roll-die";

// El cofre: qué sale según las tiradas del GM y las del jugador. Lógica pura: devuelve claves, los textos están en
// src/i18n/loot.ts. Una tirada que falta (la del jugador, que se escribe a mano) deja su resultado sin resolver.

export const KINDS = ["gold", "object", "weapon", "armor", "relic"] as const;
export type Kind = (typeof KINDS)[number];
export type Who = "gm" | "player";

/** Todas las tiradas son de un D20. */
export const SIDES = 20;

/** Una opción y hasta qué número llega (incluido). Lo que queda arriba de la última se vuelve a tirar. */
type Band = readonly [key: string, upTo: number];

/** Opciones con la misma probabilidad. De a 3 o de a 6 van del 1 al 18, y con 19 o 20 se repite. */
const even = (...keys: string[]): Band[] => {
  const top = SIDES % keys.length === 0 ? SIDES : 18;
  return keys.map((key, index) => [key, (top * (index + 1)) / keys.length]);
};

const YES_30: Band[] = [
  ["no", 14],
  ["yes", 20],
];
const BLESSING: Band[] = [
  ["cursed", 3],
  ["neutral", 17],
  ["blessed", 20],
];
// Demoníaco y Divino existen en el mundo, pero no salen de un cofre: los porcentajes de Ale ya suman 100
const QUALITY: Band[] = [
  ["common", 3],
  ["rare", 6],
  ["veryRare", 9],
  ["epic", 12],
  ["legendary", 15],
  ["heroic", 18],
  ["mythic", 20],
];
const LEGENDARY_UP = ["legendary", "heroic", "mythic"];
const FITS = even("companion", "player");
const EXISTED = even("new", "existing");

/** Cada parte del cuerpo y las piezas que pueden salir. */
export const PIECES = {
  head: ["helmet", "hat", "glasses", "piercing"],
  neck: ["pendant", "collar", "scarf"],
  arms: ["shoulder", "elbow", "forearm", "bracelet"],
  hands: ["gloves", "ring"],
  legs: ["greaves", "knee", "calf"],
  feet: ["boots", "anklet"],
} as const;

type Spec = { who: Who; bands?: Band[] };
const gm = (bands?: Band[]): Spec => ({ who: "gm", bands });
const player = (bands?: Band[]): Spec => ({ who: "player", bands });
const piece = (part: keyof typeof PIECES) => gm(even(...PIECES[part]));

/** Todas las tiradas posibles de un cofre. Las de suerte (`luck`, `goldPlayer`) sacan sus opciones de `luckBands`. */
export const ROLLS = {
  value: gm(),
  luck: player(),
  kindGold: gm(),
  kindObject: gm(),
  kindWeapon: gm(),
  kindArmor: gm(),
  kindRelic: gm(),
  goldGm: gm(),
  goldPlayer: player(),
  objectType: gm(even("wearable", "consumable", "loot")),
  bodyPart: gm(even(...Object.keys(PIECES))),
  piece_head: piece("head"),
  piece_neck: piece("neck"),
  piece_arms: piece("arms"),
  piece_hands: piece("hands"),
  piece_legs: piece("legs"),
  piece_feet: piece("feet"),
  consumable: gm(even("potion", "rune", "scroll")),
  lootType: gm(even("material", "gem", "art", "tool", "curio")),
  weaponQuality: gm(QUALITY),
  weaponSpecial: gm(YES_30),
  weaponMagic: gm(YES_30),
  weaponBlessing: gm(BLESSING),
  weaponFits: player(FITS),
  weaponPoli1: gm(),
  weaponPoli2: gm(),
  weaponPoli3: gm(),
  weaponExisted: gm(EXISTED),
  armorQuality: gm(QUALITY),
  armorSpecial: gm(YES_30),
  armorMagic: gm(YES_30),
  armorBlessing: gm(BLESSING),
  armorOwned: player(even("owned", "missing")),
  armorWeight: player(even("light", "midLight", "medium", "midHeavy", "heavy")),
  armorPoli1: gm(),
  armorPoli2: gm(),
  armorPoli3: gm(),
  armorExisted: gm(EXISTED),
  relicOwn: gm([
    ["own", 8],
    ["other", 20],
  ]),
  relicLevel: gm(even("1", "2", "3", "4", "5")),
  relicSpecial: gm(YES_30),
  relicMagic: gm(YES_30),
  relicBlessing: gm(BLESSING),
  relicFits: player(FITS),
} satisfies Record<string, Spec>;
export type RollId = keyof typeof ROLLS;
export const ROLL_IDS = Object.keys(ROLLS) as RollId[];
const specOf = (id: RollId): Spec => ROLLS[id];

export type Rolls = Partial<Record<RollId, number>>;

export type Gear = "weapon" | "armor";

/** Lo que el GM elige a mano en vez de dejarlo al dado. */
export type Picks = {
  kinds?: Kind[];
  coin?: Coin;
  poli?: Partial<Record<Gear, boolean>>;
  options?: Partial<Record<RollId, string>>;
};

export type ChestInput = {
  rolls: Rolls;
  picks: Picks;
  /** La suerte del personaje: es el porcentaje de tiradas de suerte que no salen mal (puede ser negativa). */
  luck: number;
  /** El personaje ya desbloqueó su reliquia creada. */
  relicUnlocked: boolean;
};

/** Un paso con opciones. `result` nulo: falta la tirada, o salió un número que se repite (`again`). */
export type Step = {
  id: RollId;
  who: Who;
  roll: number | null;
  result: string | null;
  again: boolean;
  options: string[];
};

/** `rolling`: falta un dado. `again`: el tercero cayó entre 15 y lo que hacía falta, y se repite. */
export type Poli = {
  status: "rolling" | "again" | "yes" | "no";
  /** Desde qué número pasa el tercer dado; nulo si no hace falta. */
  need: number | null;
  /** Solo si es Poli: si ya había sido creada. */
  existed: Step | null;
};

export type Section = {
  kind: Kind;
  steps: Step[];
  /** Solo armas y armaduras legendarias o más, y especiales. */
  poli: Poli | null;
  /** Solo el oro: nulo si falta una tirada. */
  gold: { coin: Coin; amount: number | null } | null;
  /** Cuánta suerte gasta lo bueno que salió. */
  luckCost: number;
};

export type Chest = {
  /** Cómo salió la tirada de suerte. */
  luck: Step;
  /** Cuántas cosas trae (1 a 5); nulo si falta una tirada. */
  count: number | null;
  sections: Section[];
  luckCost: number;
};

/** De peor a mejor. */
export const TIERS = ["awful", "veryBad", "bad", "neutral", "good", "veryGood", "perfect"] as const;
export type Tier = (typeof TIERS)[number];

/** Qué da cada número en una tirada de suerte. Con 20 o menos: 17 Neutro, 18 Bueno, 19 Muy bueno y 20 Perfecto. */
export function luckBands(luck: number): Band[] {
  const fine = Math.min(SIDES, Math.floor(Math.max(luck, 20) / 5));
  const wrong = SIDES - fine;
  // Cada grupo se reparte parejo; lo que sobra va a lo más cercano al medio
  const faces = [
    Math.floor(wrong / 3),
    Math.floor((wrong + 1) / 3),
    Math.floor((wrong + 2) / 3),
    Math.floor((fine + 3) / 4),
    Math.floor((fine + 2) / 4),
    Math.floor((fine + 1) / 4),
    Math.floor(fine / 4),
  ];
  let upTo = 0;
  return TIERS.map((tier, index) => [tier, (upTo += faces[index] ?? 0)]);
}

/**
 * Qué hace falta en el tercer dado para confirmar una Poli. 0: ya es, sin tercer dado. Nulo: no es.
 * El orden de los dos primeros no importa.
 */
export function poliNeed(a: number, b: number): number | null {
  const low = Math.min(a, b);
  const high = Math.max(a, b);
  if (low >= 15) return 0;
  if (high < 15) return null;
  if (low >= 11) return 31 - low;
  return low + high >= 26 ? 20 : null;
}

const repeatsPoli = (roll: number, need: number) => roll >= 15 && roll < need;

/** Tira un dado. Lo que en la mesa se repetiría (un 19 en una tabla de 18, un empate entre tipos) no sale. */
export function rollOne(id: RollId, rolls: Rolls, rng?: Rng): number {
  const top = specOf(id).bands?.at(-1)?.[1] ?? SIDES;
  let faces = Array.from({ length: top }, (_, index) => index + 1);
  const kindIds = Object.values(KIND_ROLL);
  if (kindIds.includes(id)) {
    const taken = kindIds.filter((other) => other !== id).map((other) => rolls[other]);
    faces = faces.filter((face) => !taken.includes(face));
  }
  if (id === "weaponPoli3" || id === "armorPoli3") {
    const kind = id === "weaponPoli3" ? "weapon" : "armor";
    const need = poliNeed(rolls[`${kind}Poli1`] ?? 1, rolls[`${kind}Poli2`] ?? 1) ?? 0;
    faces = faces.filter((face) => !repeatsPoli(face, need));
  }
  return faces[rollDie(faces.length, rng) - 1] ?? top;
}

/** Tira los dados de una persona (o de las dos). */
export function rollFor(who: Who | "both", rng?: Rng): Rolls {
  const rolls: Rolls = {};
  for (const id of ROLL_IDS)
    if (who === "both" || specOf(id).who === who) rolls[id] = rollOne(id, rolls, rng);
  return rolls;
}

/** Un número escrito a mano, o nulo si un D20 no lo puede sacar. */
export function parseRoll(text: string): number | null {
  const value = /^\d+$/.test(text.trim()) ? Number(text) : 0;
  return value >= 1 && value <= SIDES ? value : null;
}

const KIND_ROLL: Record<Kind, RollId> = {
  gold: "kindGold",
  object: "kindObject",
  weapon: "kindWeapon",
  armor: "kindArmor",
  relic: "kindRelic",
};
export const kindRoll = (kind: Kind): RollId => KIND_ROLL[kind];

/** Cuánto mueve la suerte la cantidad de cosas. */
const COUNT_SHIFT: Record<Tier, number> = {
  awful: -1,
  veryBad: -1,
  bad: 0,
  neutral: 0,
  good: 1,
  veryGood: 1,
  perfect: 2,
};

/** El dado del GM da de 1 a 5 con la misma chance, y la suerte lo mueve sin salirse. */
export const countFor = (value: number, tier: Tier): number =>
  Math.min(5, Math.max(1, Math.ceil(value / 4) + COUNT_SHIFT[tier]));

export const COINS = ["copper", "silver", "gold", "platinum"] as const;
export type Coin = (typeof COINS)[number];

/** Cuántas monedas, según la suerte. 100 de una valen 1 de la siguiente: 2000 de plata son 20 de oro. */
const COIN_AMOUNT: Record<Coin, Record<Tier, number>> = {
  copper: {
    awful: 50,
    veryBad: 100,
    bad: 200,
    neutral: 400,
    good: 600,
    veryGood: 800,
    perfect: 1000,
  },
  silver: {
    awful: 20,
    veryBad: 50,
    bad: 100,
    neutral: 300,
    good: 600,
    veryGood: 1000,
    perfect: 2000,
  },
  gold: { awful: 1, veryBad: 2, bad: 4, neutral: 8, good: 12, veryGood: 16, perfect: 20 },
  platinum: { awful: 1, veryBad: 1, bad: 1, neutral: 1, good: 1, veryGood: 1, perfect: 1 },
};

/** El platino pide todo a favor: 20 del GM y Perfecto del jugador. */
export function coinFor(roll: number, tier: Tier): Coin {
  if (roll === SIDES && tier === "perfect") return "platinum";
  return roll <= 5 ? "copper" : roll <= 15 ? "silver" : "gold";
}

/** La suerte que gasta cada resultado bueno. */
const COIN_COST: Partial<Record<Coin, number>> = { gold: 1, platinum: 5 };
const RESULT_COST: Record<string, number> = {
  epic: 1,
  legendary: 2,
  heroic: 3,
  mythic: 4,
  yes: 1,
  blessed: 1,
};
const POLI_COST = 10;
const stepsCost = (steps: Step[]) =>
  steps.reduce((sum, { result }) => sum + (RESULT_COST[result ?? ""] ?? 0), 0);

export function resolveChest({ rolls, picks, luck, relicUnlocked }: ChestInput): Chest {
  const step = (id: RollId): Step => {
    const { who, bands: own = [] } = specOf(id);
    const bands = id === "luck" || id === "goldPlayer" ? luckBands(luck) : own;
    const roll = rolls[id] ?? null;
    const rolled = roll === null ? undefined : bands.find(([, upTo]) => roll <= upTo)?.[0];
    const result = picks.options?.[id] ?? rolled ?? null;
    return {
      id,
      who,
      roll,
      result,
      again: roll !== null && bands.length > 0 && result === null,
      options: bands.map(([key]) => key),
    };
  };
  const tierOf = ({ result }: Step) => TIERS.find((tier) => tier === result);

  const luckStep = step("luck");
  const luckTier = tierOf(luckStep);
  const count =
    picks.kinds?.length ??
    (rolls.value === undefined || !luckTier ? null : countFor(rolls.value, luckTier));

  /** Las tiradas que confirman una Poli y cómo quedó. */
  const confirm = (kind: Gear): { dice: Step[]; poli: Poli } => {
    const dice = [step(`${kind}Poli1`), step(`${kind}Poli2`)];
    const [a, b] = dice.map((one) => one.roll);
    let need: number | null = null;
    let status: Poli["status"] = "rolling";
    if (a && b) {
      need = poliNeed(a, b);
      if (need === null) status = "no";
      else if (need === 0) {
        status = "yes";
        need = null;
      } else {
        const third = step(`${kind}Poli3`);
        dice.push(third);
        if (third.roll !== null)
          status = third.roll >= need ? "yes" : repeatsPoli(third.roll, need) ? "again" : "no";
      }
    }
    const pick = picks.poli?.[kind];
    if (pick !== undefined) status = pick ? "yes" : "no";
    return {
      dice,
      poli: { status, need, existed: status === "yes" ? step(`${kind}Existed`) : null },
    };
  };

  const gear = (kind: Gear): Section => {
    const quality = step(`${kind}Quality`);
    const special = step(`${kind}Special`);
    const steps = [quality, special, step(`${kind}Magic`), step(`${kind}Blessing`)];
    if (kind === "weapon") steps.push(step("weaponFits"));
    else steps.push(step("armorOwned"), step("armorWeight"));
    const luckCost = stepsCost(steps);
    if (!LEGENDARY_UP.includes(quality.result ?? "") || special.result !== "yes")
      return { kind, steps, poli: null, gold: null, luckCost };
    const { dice, poli } = confirm(kind);
    return {
      kind,
      steps: [...steps, ...dice],
      poli,
      gold: null,
      luckCost: luckCost + (poli.status === "yes" ? POLI_COST : 0),
    };
  };

  const object = (): Section => {
    const type = step("objectType");
    const steps = [type];
    if (type.result === "wearable") {
      const part = step("bodyPart");
      steps.push(part);
      if (part.result) steps.push(step(`piece_${part.result as keyof typeof PIECES}`)); // las opciones son las claves de PIECES
    } else if (type.result === "consumable") steps.push(step("consumable"));
    else if (type.result === "loot") steps.push(step("lootType"));
    return { kind: "object", steps, poli: null, gold: null, luckCost: 0 };
  };

  const relic = (): Section => {
    const own = relicUnlocked ? null : step("relicOwn");
    const steps = own ? [own] : [];
    // Su reliquia creada ya está definida: no lleva más tiradas
    if (own?.result !== "own") {
      steps.push(step("relicLevel"), step("relicSpecial"), step("relicMagic"));
      steps.push(step("relicBlessing"), step("relicFits"));
    }
    return { kind: "relic", steps, poli: null, gold: null, luckCost: stepsCost(steps) };
  };

  const gold = (): Section => {
    const luckRoll = step("goldPlayer");
    const tier = tierOf(luckRoll);
    const { goldGm } = rolls;
    const coin = picks.coin ?? (goldGm && tier ? coinFor(goldGm, tier) : undefined);
    return {
      kind: "gold",
      steps: [step("goldGm"), luckRoll],
      poli: null,
      gold: coin ? { coin, amount: tier ? COIN_AMOUNT[coin][tier] : null } : null,
      luckCost: (coin && COIN_COST[coin]) ?? 0,
    };
  };

  const build = (kind: Kind): Section =>
    kind === "gold"
      ? gold()
      : kind === "object"
        ? object()
        : kind === "relic"
          ? relic()
          : gear(kind);
  const kinds = picks.kinds ?? (count === null ? [] : highest(rolls, count));
  const sections = KINDS.filter((kind) => kinds.includes(kind)).map(build);
  return {
    luck: luckStep,
    count,
    sections,
    luckCost: sections.reduce((sum, one) => sum + one.luckCost, 0),
  };
}

/** Los `count` tipos con el dado más alto. Si empatan: reliquia, armadura, arma, objeto y oro. */
function highest(rolls: Rolls, count: number): Kind[] {
  const of = (kind: Kind) => rolls[KIND_ROLL[kind]] ?? 0;
  return [...KINDS]
    .reverse()
    .sort((a, b) => of(b) - of(a))
    .slice(0, count);
}
