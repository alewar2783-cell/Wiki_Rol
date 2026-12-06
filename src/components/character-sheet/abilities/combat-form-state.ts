import type {
  AbilityCombat,
  CombatStatMod,
  EffectOption,
  EffectRoll,
} from "@/engines/combat/ability";
import type { BasicAttackKind, StatKey } from "@/engines/combat/types";
import { parseFormula } from "@/engines/formula/parse";
import { es } from "@/i18n/es";
import { parseAbilityCombat } from "@/lib/combat/ability-schema";

// El borrador del formulario «En combate»: todo como texto (para poder escribir a medias) y las
// conversiones puras de ida y vuelta con `AbilityCombat`. Sin React.

export type ModDraft = {
  stat: StatKey;
  op: "flat" | "percent";
  value: string;
  appliesTo: "roll" | "max" | "both";
  /** Vacío: dura toda la pelea. */
  turns: string;
};

export type OptionDraft = {
  label: string;
  modifiers: ModDraft[];
  /** Vacío: no sangra. */
  damagePerTurn: string;
  then: RollDraft[];
};

export type RollDraft = { chance: string; pick: "random" | "attacker"; options: OptionDraft[] };

export type CombatDraft = {
  enabled: boolean;
  type: "attack" | "buff";
  target: "self" | "ally" | "enemy";
  attack: BasicAttackKind;
  damageMult: string;
  critBonus: string;
  concentration: boolean;
  concentrationChance: string;
  /** Los modificadores de una mejora. */
  modifiers: ModDraft[];
  onHit: RollDraft[];
};

export const LIMITS = { modifiers: 6, rolls: 5, options: 8 } as const;

export const emptyMod = (): ModDraft => ({
  stat: "v",
  op: "flat",
  value: "",
  appliesTo: "roll",
  turns: "",
});

export const emptyOption = (): OptionDraft => ({
  label: "",
  modifiers: [],
  damagePerTurn: "",
  then: [],
});

export const emptyRoll = (): RollDraft => ({
  chance: "50",
  pick: "random",
  options: [emptyOption()],
});

export const emptyDraft = (): CombatDraft => ({
  enabled: false,
  type: "attack",
  target: "enemy",
  attack: "melee",
  damageMult: "1",
  critBonus: "0",
  concentration: false,
  concentrationChance: "50",
  modifiers: [],
  onHit: [],
});

const modToDraft = (mod: CombatStatMod): ModDraft => ({
  ...mod,
  turns: mod.turns === null ? "" : String(mod.turns),
});

const optionToDraft = (option: EffectOption): OptionDraft => ({
  label: option.label,
  modifiers: option.modifiers.map(modToDraft),
  damagePerTurn: option.damagePerTurn ?? "",
  then: option.then.map(rollToDraft),
});

function rollToDraft(roll: EffectRoll): RollDraft {
  return {
    chance: String(roll.chance),
    pick: roll.pick,
    options: roll.options.map(optionToDraft),
  };
}

/** De lo guardado al borrador; sin nada guardado, un borrador apagado con valores de partida. */
export function toDraft(combat: AbilityCombat | null): CombatDraft {
  const base = emptyDraft();
  if (!combat) return base;
  const concentration = {
    concentration: combat.concentration !== null,
    concentrationChance: String(combat.concentration?.chance ?? 50),
  };
  if (combat.type === "buff") {
    return {
      ...base,
      ...concentration,
      enabled: true,
      type: "buff",
      target: combat.target,
      modifiers: combat.modifiers.map(modToDraft),
    };
  }
  return {
    ...base,
    ...concentration,
    enabled: true,
    type: "attack",
    target: "enemy",
    attack: combat.attack,
    damageMult: combat.damageMult,
    critBonus: String(combat.critBonus),
    onHit: combat.onHit.map(rollToDraft),
  };
}

export type DraftResult =
  { ok: true; combat: AbilityCombat | null } | { ok: false; errors: string[] };

const INTEGER = /^\d+$/;

function integer(text: string, min: number, max: number): number | null {
  const trimmed = text.trim();
  if (!INTEGER.test(trimmed)) return null;
  const value = Number(trimmed);
  return value >= min && value <= max ? value : null;
}

function modsFromDraft(drafts: ModDraft[], parent: string, errors: string[]): CombatStatMod[] {
  const t = es.abilities.combatForm;
  if (drafts.length > LIMITS.modifiers) {
    errors.push(t.errors.count(t.where.modifiersCount(parent), 0, LIMITS.modifiers));
  }
  return drafts.map((draft, index) => {
    const path = t.where.modifier(parent, index + 1);
    const value = draft.value.trim();
    if (!parseFormula(value, { dice: false }).ok) {
      errors.push(t.errors.formula(t.where.modifierValue(path)));
    }
    let turns: number | null = null;
    if (draft.turns.trim() !== "") {
      turns = integer(draft.turns, 1, 99);
      if (turns === null) errors.push(t.errors.integer(t.where.modifierTurns(path), 1, 99));
    }
    return { stat: draft.stat, op: draft.op, value, appliesTo: draft.appliesTo, turns };
  });
}

function rollsFromDraft(drafts: RollDraft[], parent: string, errors: string[]): EffectRoll[] {
  const t = es.abilities.combatForm;
  if (drafts.length > LIMITS.rolls) {
    errors.push(t.errors.count(t.where.rollsCount, 0, LIMITS.rolls));
  }
  return drafts.map((draft, index) => {
    const path = parent ? t.where.thenRoll(parent, index + 1) : t.where.roll(index + 1);
    const chance = integer(draft.chance, 1, 100);
    if (chance === null) errors.push(t.errors.integer(t.where.rollChance(path), 1, 100));
    if (draft.options.length < 1 || draft.options.length > LIMITS.options) {
      errors.push(t.errors.count(t.where.optionsCount(path), 1, LIMITS.options));
    }
    const options = draft.options.map((option, optionIndex): EffectOption => {
      const optionPath = t.where.option(path, optionIndex + 1);
      const label = option.label.trim();
      if (label.length < 1 || label.length > 40) {
        errors.push(t.errors.label(t.where.optionLabel(optionPath)));
      }
      let damagePerTurn: string | null = null;
      if (option.damagePerTurn.trim() !== "") {
        damagePerTurn = option.damagePerTurn.trim();
        // Solo el sangrado admite dados
        if (!parseFormula(damagePerTurn, { dice: true }).ok) {
          errors.push(t.errors.formula(t.where.bleed(optionPath)));
        }
      }
      return {
        label,
        modifiers: modsFromDraft(option.modifiers, optionPath, errors),
        damagePerTurn,
        // Los efectos de segundo nivel no llevan más «y además»
        then: parent ? [] : rollsFromDraft(option.then, optionPath, errors),
      };
    });
    return { chance: chance ?? 0, pick: draft.pick, options };
  });
}

/** Del borrador a lo que se guarda: null si está apagado; si no, el combate o los errores en español. */
export function fromDraft(draft: CombatDraft): DraftResult {
  if (!draft.enabled) return { ok: true, combat: null };
  const t = es.abilities.combatForm;
  const errors: string[] = [];
  let concentration: { chance: number } | null = null;
  if (draft.concentration) {
    const chance = integer(draft.concentrationChance, 1, 100);
    if (chance === null) errors.push(t.errors.integer(t.where.concentration, 1, 100));
    else concentration = { chance };
  }
  let combat: AbilityCombat;
  if (draft.type === "buff") {
    const modifiers = modsFromDraft(draft.modifiers, "", errors);
    combat = {
      type: "buff",
      target: draft.target === "self" ? "self" : "ally",
      concentration,
      modifiers,
    };
  } else {
    const damageMult = draft.damageMult.trim();
    if (!parseFormula(damageMult, { dice: false }).ok) {
      errors.push(t.errors.formula(t.where.damageMult));
    }
    const critBonus = integer(draft.critBonus, 0, 100);
    if (critBonus === null) errors.push(t.errors.integer(t.where.critBonus, 0, 100));
    combat = {
      type: "attack",
      target: "enemy",
      attack: draft.attack,
      damageMult,
      critBonus: critBonus ?? 0,
      concentration,
      onHit: rollsFromDraft(draft.onHit, "", errors),
    };
  }
  if (errors.length > 0) return { ok: false, errors };
  // Última red: el mismo esquema estricto que usa el servidor
  const checked = parseAbilityCombat(combat);
  return checked ? { ok: true, combat: checked } : { ok: false, errors: [t.errors.generic] };
}
