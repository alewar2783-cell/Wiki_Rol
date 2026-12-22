import type { AbilityCombat } from "@/engines/combat/ability";
import { calculate } from "./calc";
import { pieceDataSchemas } from "./schema";
import {
  BEAST_STATS,
  type BeastStat,
  type BeastStats,
  type ChangeOp,
  clampStat,
  type Gender,
  type Library,
  type Piece,
  type PieceDataMap,
  type PieceKind,
  type Recipe,
} from "./types";
import { feminineOf, formatNumber, genderOf, parseNumber } from "./words";

// El formulario de una pieza: los números van como texto mientras se escriben. Un solo tipo para las siete clases, así
// cambiar entre «Pieza» y «Material» conserva el nombre.

/** En los desplegables: crear uno nuevo con el nombre escrito al lado. */
export const NEW = "+";

export type FormChange = { key: number; stat: BeastStat; op: ChangeOp; value: string };
export type PieceForm = {
  kind: PieceKind;
  name: string;
  icon: string | null;
  /** null: se adivina por el nombre. */
  gender: Gender | null;
  typeId: string;
  newType: string;
  stats: Record<BeastStat, string>;
  abilities: string[];
  description: string;
  weakness: string;
  fights: string;
  loot: string;
  image: string | null;
  /** null: se adivina por el nombre. */
  feminine: string | null;
  groupId: string;
  newGroup: string;
  newGroupSingle: boolean;
  changes: FormChange[];
  abilityId: string;
  newAbility: string;
  rule: string;
  before: boolean;
  common: string[];
  factor: string;
  aliases: string;
  text: string;
  combat: AbilityCombat | null;
  manaCost: string;
  uses: string;
  tone: number;
  single: boolean;
};

/** Los puntos de partida al crear una especie. */
export const STARTERS = {
  weak: { hp: 15, mana: 0, v: 10, precision: 9, f: 2, dmg: 4, dmgD: 0, dmgM: 0 },
  normal: { hp: 35, mana: 0, v: 10, precision: 11, f: 5, dmg: 8, dmgD: 0, dmgM: 0 },
  strong: { hp: 80, mana: 0, v: 10, precision: 13, f: 12, dmg: 14, dmgD: 0, dmgM: 0 },
  zero: { hp: 1, mana: 0, v: 0, precision: 0, f: 0, dmg: 0, dmgD: 0, dmgM: 0 },
} satisfies Record<string, BeastStats>;
export type Starter = keyof typeof STARTERS;

export const statTexts = (stats: BeastStats) =>
  Object.fromEntries(BEAST_STATS.map((stat) => [stat, formatNumber(stats[stat])])) as Record<
    BeastStat,
    string
  >;

let lastKey = 0;
export const newChange = (stat: BeastStat, op: ChangeOp, value: number): FormChange => ({
  key: ++lastKey,
  stat,
  op,
  value: formatNumber(value),
});

/** Con el nombre (y el tipo o grupo) alcanza: el resto arranca con algo razonable. */
export function emptyForm(kind: PieceKind, lib: Library, current: Recipe): PieceForm {
  const species = lib.species.find((one) => one.id === current.species);
  const group = lib.group.find((one) => one.baseKey === "rasgos") ?? lib.group[0];
  return {
    kind,
    name: "",
    icon: null,
    gender: null,
    typeId: species?.typeId ?? lib.type[0]?.id ?? "",
    newType: "",
    stats: statTexts(STARTERS.normal),
    abilities: [],
    description: "",
    weakness: "",
    fights: "",
    loot: "",
    image: null,
    feminine: null,
    groupId: group?.id ?? "",
    newGroup: "",
    newGroupSingle: false,
    changes:
      kind === "modifier"
        ? [newChange("hp", "mul", 1.5)]
        : kind === "gear"
          ? [newChange("dmg", "add", 4)]
          : [],
    abilityId: "",
    newAbility: "",
    rule: "",
    before: false,
    common: [],
    factor: "1,5",
    aliases: "",
    text: "",
    combat: null,
    manaCost: "0",
    uses: "",
    tone: (lib.type.length % 8) + 1,
    single: true,
  };
}

/** Editar (o duplicar) una pieza. Lo que apunta a algo borrado queda sin elegir. */
export function formOf(piece: Piece, lib: Library, current: Recipe): PieceForm {
  const form = { ...emptyForm(piece.kind, lib, current), name: piece.name };
  const live = (list: readonly { id: string }[], id: string | null) =>
    list.some((one) => one.id === id) ? id! : "";
  const changesOf = (one: Piece<"modifier" | "gear" | "material">) =>
    one.changes.map(({ stat, op, value }) => newChange(stat, op, value));
  switch (piece.kind) {
    case "species":
      return {
        ...form,
        icon: piece.icon,
        gender: piece.gender,
        typeId: live(lib.type, piece.typeId),
        stats: statTexts(piece.stats),
        abilities: piece.abilities.filter((id) => live(lib.ability, id)),
        description: piece.description,
        weakness: piece.weakness,
        fights: piece.fights,
        loot: piece.loot,
        image: piece.image,
      };
    case "modifier":
      return {
        ...form,
        icon: piece.icon,
        feminine: piece.feminine || null,
        groupId: live(lib.group, piece.groupId),
        changes: changesOf(piece),
        abilityId: live(lib.ability, piece.abilityId),
        rule: piece.rule,
        description: piece.description,
        before: piece.before,
      };
    case "gear":
      return {
        ...form,
        icon: piece.icon,
        changes: changesOf(piece),
        common: piece.common.filter((id) => live(lib.material, id)),
      };
    case "material":
      return {
        ...form,
        icon: piece.icon,
        factor: formatNumber(piece.factor),
        changes: changesOf(piece),
        rule: piece.rule,
        aliases: piece.aliases.join(", "),
      };
    case "ability":
      return {
        ...form,
        icon: piece.icon,
        text: piece.text,
        combat: piece.combat,
        manaCost: formatNumber(piece.manaCost),
        uses: piece.uses === null ? "" : String(piece.uses),
      };
    case "type":
      return { ...form, icon: piece.icon, tone: piece.tone };
    case "group":
      return { ...form, single: piece.single };
  }
}

/** «Convertir en especie»: la criatura armada, con sus números finales, como punto de partida de una nueva. */
export function speciesFormOf(lib: Library, recipe: Recipe): PieceForm | null {
  const beast = calculate(lib, recipe);
  if (!beast) return null;
  const { species } = beast;
  const final = Object.fromEntries(
    BEAST_STATS.map((stat) => [stat, beast.stats[stat].value]),
  ) as BeastStats;
  return {
    ...formOf(species, lib, recipe),
    name: beast.name.slice(0, 60).trim(),
    icon: species.icon ?? lib.type.find((one) => one.id === species.typeId)?.icon ?? null,
    stats: statTexts(final),
    abilities: beast.abilities.map((one) => one.id),
    fights: [beast.fights, ...beast.rules.map((rule) => rule.text)]
      .filter(Boolean)
      .join(" ")
      .slice(0, 300),
    loot: beast.loot,
  };
}

/**
 * Los datos listos para guardar, o null si algún número no se entiende. `refs`: los ids de lo elegido en los
 * desplegables (lo nuevo ya creado).
 */
export function dataOfForm(
  form: PieceForm,
  refs: { typeId: string | null; groupId: string | null; abilityId: string | null },
): PieceDataMap[PieceKind] | null {
  const { icon } = form;
  const changes = form.changes.map(({ stat, op, value }) => ({
    stat,
    op,
    value: parseNumber(value),
  }));
  const raw = ((): object => {
    switch (form.kind) {
      case "species": {
        const stats = Object.fromEntries(
          BEAST_STATS.map((stat) => {
            const value = parseNumber(form.stats[stat]);
            return [stat, value === null ? null : clampStat(stat, value)];
          }),
        );
        return {
          icon,
          gender: form.gender ?? genderOf(form.name),
          typeId: refs.typeId,
          stats,
          abilities: form.abilities,
          description: form.description,
          weakness: form.weakness,
          fights: form.fights,
          loot: form.loot,
          image: form.image,
        };
      }
      case "modifier":
        return {
          icon,
          feminine: form.feminine?.trim() || feminineOf(form.name.trim()),
          groupId: refs.groupId,
          changes,
          abilityId: refs.abilityId,
          rule: form.rule,
          description: form.description,
          before: form.before,
        };
      case "gear":
        return { icon, changes, common: form.common };
      case "material":
        return {
          icon,
          factor: parseNumber(form.factor),
          changes,
          rule: form.rule,
          aliases: form.aliases
            .split(",")
            .map((one) => one.trim())
            .filter(Boolean),
        };
      case "ability":
        return {
          icon,
          text: form.text,
          combat: form.combat,
          manaCost: form.combat ? parseNumber(form.manaCost) : 0,
          uses: form.combat && form.uses.trim() ? parseNumber(form.uses) : null,
        };
      case "type":
        return { icon: icon ?? "tag", tone: form.tone };
      case "group":
        return { single: form.single };
    }
  })();
  const parsed = pieceDataSchemas[form.kind].safeParse(raw);
  return parsed.success ? parsed.data : null;
}
