import { LOCKED } from "@/engines/formula/evaluate";
import { variableKey } from "@/engines/formula/parse";
import {
  evaluateVariables,
  type VariableDefinition,
  type VariableResult,
} from "@/engines/formula/variables";
import { baseVariableDefinitions } from "./base-variables";
import type { SheetDefinition } from "./definition";
import {
  defaultEffectRecipe,
  type EffectJoin,
  type EffectRecipe,
  stepFormulaProblem,
} from "./effects-recipe";
import type { SheetField } from "./variables";

// Los efectos (FM parte 3): renglones «FUE, sumar, 2» que cambian los números de la ficha según la
// receta del mundo. Lógica pura, sin React ni Supabase. El resultado no se guarda: para cada
// número afectado se arma una cadena de variables internas, una por paso, y las resuelve el motor
// de fórmulas de siempre; así lo que depende de ese número lo ve ya cambiado.

/** Un renglón de efecto, tal como llega de get_sheet_effects. */
export type EffectLine = {
  /** Nulo en un renglón oculto que llega al dueño (anónimo) y en los del molde. */
  id: string | null;
  sourceKind: "item" | "status" | "temp" | "ability" | null;
  sourceId: string | null;
  /** Nulo: «Efecto oculto». */
  sourceName: string | null;
  target: string;
  step: string;
  value: number;
  hidden: boolean;
  active: boolean;
};

export type TempEffect = {
  id: string;
  name: string;
  durationKind: "rounds" | "rest";
  roundsLeft: number | null;
  isActive: boolean;
};

export type SheetEffects = {
  recipe: EffectRecipe;
  /** La ficha tiene su propia receta (no sigue la del mundo). */
  ownRecipe: boolean;
  lines: EffectLine[];
  temps: TempEffect[];
};

/** Un número como se escribe en la ficha: coma decimal y sin el ruido de la coma flotante. */
export function effectNumberText(value: number): string {
  return String(Math.round(value * 1e6) / 1e6).replace(".", ",");
}

/** Un renglón de un objeto del catálogo (el GM ve todos; un jugador solo los que no están ocultos). */
export type CatalogEffectLine = {
  id: string;
  target: string;
  step: string;
  value: number;
  hidden: boolean;
};

export type IgnoredLine = { line: EffectLine; reason: "no-target" | "no-step" };

export type BreakdownStep = {
  key: string;
  label: string;
  x: number;
  before: number;
  after: number;
  /** De dónde vienen los renglones del paso; nulo es «Efecto oculto». */
  sources: (string | null)[];
  /** El problema de la fórmula del paso: no se aplicó. */
  error: string | null;
};

export type Breakdown = {
  key: string;
  label: string;
  base: number;
  steps: BreakdownStep[];
  result: number;
  ignored: IgnoredLine[];
};

export type EffectTarget = {
  key: string;
  label: string;
  kind: "number" | "resource_max" | "dice";
};

/** Qué números de una ficha puede cambiar un efecto (las monedas no). */
export function effectTargets(fields: readonly SheetField[]): EffectTarget[] {
  return fields.flatMap((field): EffectTarget[] => {
    if (field.kind === "number" && field.config.coin_value === undefined) {
      return [{ key: field.key, label: field.label, kind: "number" }];
    }
    if (field.kind === "resource") {
      return [{ key: `${field.key}_max`, label: `${field.label} (máximo)`, kind: "resource_max" }];
    }
    if (field.kind === "dice") return [{ key: field.key, label: field.label, kind: "dice" }];
    return [];
  });
}

type ConfigEffect = { target: string; step: string; value: number };

function configEffects(field: SheetField): ConfigEffect[] {
  const list = (field.config as { effects?: unknown }).effects;
  if (!Array.isArray(list)) return [];
  return list.filter(
    (item): item is ConfigEffect =>
      typeof item === "object" &&
      item !== null &&
      typeof (item as ConfigEffect).target === "string" &&
      typeof (item as ConfigEffect).step === "string" &&
      typeof (item as ConfigEffect).value === "number",
  );
}

/**
 * Los renglones con su estado de ahora mismo: lo que el jugador acaba de hacer (equipar, prender
 * un estado) manda sobre lo que dijo el servidor, y los efectos de los estados del molde (que viajan
 * en la configuración del campo) se suman.
 */
export function liveEffectLines(
  effects: SheetEffects,
  state: {
    fields: readonly SheetField[];
    items: readonly { id: string; equipped: boolean }[];
    /** Las habilidades como están ahora (prendidas o apagadas); sin ellas rige lo que dijo el servidor. */
    abilities?: readonly { id: string; isActive: boolean }[];
  },
): EffectLine[] {
  const equipped = new Map(state.items.map((item) => [item.id, item.equipped]));
  const statusOn = new Map(
    state.fields
      .filter((field) => field.kind === "status")
      .map((field) => [field.id, field.value.on === true]),
  );
  const tempOn = new Map(effects.temps.map((temp) => [temp.id, temp.isActive]));
  const abilityOn = new Map(
    (state.abilities ?? []).map((ability) => [ability.id, ability.isActive]),
  );
  const live = (line: EffectLine): boolean => {
    const id = line.sourceId;
    if (id === null) return line.active;
    if (line.sourceKind === "item") return equipped.get(id) ?? line.active;
    if (line.sourceKind === "status") return statusOn.get(id) ?? line.active;
    if (line.sourceKind === "temp") return tempOn.get(id) ?? line.active;
    if (line.sourceKind === "ability") return abilityOn.get(id) ?? line.active;
    return line.active;
  };
  const fromTemplate = state.fields
    .filter((field) => field.kind === "status")
    .flatMap((field) =>
      configEffects(field).map((effect): EffectLine => ({
        id: null,
        sourceKind: "status",
        sourceId: field.id,
        sourceName: field.label,
        target: effect.target,
        step: effect.step,
        value: effect.value,
        hidden: false,
        active: field.value.on === true,
      })),
    );
  return [...effects.lines.map((line) => ({ ...line, active: live(line) })), ...fromTemplate];
}

const joiners: Record<EffectJoin, (values: number[]) => number> = {
  sum: (values) => values.reduce((total, value) => total + value, 0),
  product: (values) => values.reduce((total, value) => total * value, 1),
  max: (values) => Math.max(...values),
  min: (values) => Math.min(...values),
};

/** @v, @base y @x de la fórmula de un paso pasan a ser las variables internas de la cadena. */
function substitute(formula: string, names: { v: string; base: string; x: string }): string {
  return formula.replace(
    /@\{\s*(v|base|x)\s*\}|@(v|base|x)(?![\p{L}\p{N}_])/giu,
    (_all, braced: string | undefined, plain: string | undefined) =>
      `@${names[(braced ?? plain ?? "v").toLowerCase() as "v" | "base" | "x"]}`,
  );
}

type Applied = { lines: readonly EffectLine[]; recipe: EffectRecipe };
type Plan = {
  target: EffectTarget;
  steps: { key: string; label: string; formula: string; x: number; lines: EffectLine[] }[];
  ignored: IgnoredLine[];
};

export type EffectsResult = {
  variables: Record<string, VariableResult>;
  breakdowns: Record<string, Breakdown>;
  /** Lo que se suma a la notación de un dado. */
  diceBonus: Record<string, number>;
  ignored: IgnoredLine[];
};

/** Agrupa los renglones activos por objetivo y paso, en el orden de la receta. */
function planEffects(
  fields: readonly SheetField[],
  locked: readonly string[],
  { lines, recipe }: Applied,
): { plans: Plan[]; ignored: IgnoredLine[] } {
  const targets = new Map(effectTargets(fields).map((target) => [target.key, target]));
  const stepOrder = new Map(recipe.steps.map((step, index) => [step.key, index]));
  const byTarget = new Map<string, Plan & { byStep: Map<string, EffectLine[]> }>();
  const ignored: IgnoredLine[] = [];
  for (const line of lines) {
    if (!line.active || locked.includes(line.target)) continue;
    const target = targets.get(line.target);
    if (!target) {
      ignored.push({ line, reason: "no-target" });
      continue;
    }
    const plan: Plan & { byStep: Map<string, EffectLine[]> } = byTarget.get(target.key) ?? {
      target,
      steps: [],
      ignored: [],
      byStep: new Map(),
    };
    byTarget.set(target.key, plan);
    if (!stepOrder.has(line.step)) {
      const entry: IgnoredLine = { line, reason: "no-step" };
      ignored.push(entry);
      plan.ignored.push(entry);
      continue;
    }
    plan.byStep.set(line.step, [...(plan.byStep.get(line.step) ?? []), line]);
  }
  const plans = [...byTarget.values()].map((plan) => ({
    target: plan.target,
    ignored: plan.ignored,
    steps: recipe.steps.flatMap((step) => {
      const stepLines = plan.byStep.get(step.key);
      if (!stepLines) return [];
      const x = joiners[step.join](stepLines.map((line) => line.value));
      return [{ key: step.key, label: step.label, formula: step.formula, x, lines: stepLines }];
    }),
  }));
  return { plans, ignored };
}

/**
 * Calcula las variables con los efectos, el desglose de cada número afectado y el bono de cada dado.
 * `definitions` son las variables de siempre (baseVariableDefinitions).
 */
export function computeEffects(
  definitions: Record<string, VariableDefinition>,
  fields: readonly SheetField[],
  locked: readonly string[],
  effects: Applied,
): EffectsResult {
  const { plans, ignored } = planEffects(fields, locked, effects);
  // Un paso cuya fórmula falla no se aplica (pasa @v) y se marca; se repite hasta que no haya más
  const failed = new Map<string, string>();
  for (const plan of plans) {
    for (const step of plan.steps) {
      const problem = stepFormulaProblem(step.formula);
      if (problem) failed.set(`${plan.target.key}|${step.key}`, problem);
    }
  }

  type Chain = { base: string; names: string[] };
  const build = () => {
    const all: Record<string, VariableDefinition> = { ...definitions };
    const taken = new Set(Object.keys(all));
    const unique = (candidate: string) => {
      let name = variableKey(candidate);
      while (taken.has(name)) name = variableKey(`${name}_a`);
      taken.add(name);
      return name;
    };
    const chains = new Map<string, Chain>();
    for (const plan of plans) {
      const key = plan.target.key;
      if (plan.steps.length === 0) continue;
      const base = unique(`${key}_e0`);
      all[base] = plan.target.kind === "dice" ? { value: 0 } : (definitions[key] ?? { value: 0 });
      let previous = base;
      const names: string[] = [];
      plan.steps.forEach((step, index) => {
        const x = unique(`${key}_x${index + 1}`);
        const name = unique(`${key}_e${index + 1}`);
        all[x] = { value: step.x };
        all[name] = {
          formula: failed.has(`${key}|${step.key}`)
            ? `@${previous}`
            : substitute(step.formula, { v: previous, base, x }),
        };
        names.push(name);
        previous = name;
      });
      if (plan.target.kind !== "dice") all[key] = { formula: `@${previous}` };
      chains.set(key, { base, names });
    }
    return { all, chains, internal: [...taken].filter((name) => !(name in definitions)) };
  };

  let built = build();
  let results = evaluateVariables(built.all);
  for (let round = 0; round <= plans.length * effects.recipe.steps.length; round += 1) {
    let added = false;
    for (const plan of plans) {
      const chain = built.chains.get(plan.target.key);
      if (!chain) continue;
      let previous = chain.base;
      plan.steps.forEach((step, index) => {
        const name = chain.names[index] as string;
        const before = results[previous];
        const after = results[name];
        const flagKey = `${plan.target.key}|${step.key}`;
        if (before?.ok && after && !after.ok && !failed.has(flagKey)) {
          failed.set(flagKey, after.error.message);
          added = true;
        }
        previous = name;
      });
    }
    if (!added) break;
    built = build();
    results = evaluateVariables(built.all);
  }

  const number = (result: VariableResult | undefined): number | null =>
    result?.ok && result.value !== LOCKED ? result.value : null;
  const breakdowns: Record<string, Breakdown> = {};
  const diceBonus: Record<string, number> = {};
  for (const plan of plans) {
    const key = plan.target.key;
    const chain = built.chains.get(key);
    const base = chain ? number(results[chain.base]) : number(results[key]);
    if (base === null) continue;
    const steps: BreakdownStep[] = [];
    let before = base;
    plan.steps.forEach((step, index) => {
      const error = failed.get(`${key}|${step.key}`) ?? null;
      const after = error === null ? number(results[chain?.names[index] ?? ""]) : before;
      steps.push({
        key: step.key,
        label: step.label,
        x: step.x,
        before,
        after: after ?? before,
        sources: step.lines.map((line) => line.sourceName),
        error,
      });
      before = after ?? before;
    });
    breakdowns[key] = {
      key,
      label: plan.target.label,
      base,
      steps,
      result: before,
      ignored: plan.ignored,
    };
    if (plan.target.kind === "dice") diceBonus[key] = before;
  }

  const variables: Record<string, VariableResult> = {};
  const hidden = new Set(built.internal);
  for (const [key, result] of Object.entries(results)) {
    if (!hidden.has(key)) variables[key] = result;
  }
  return { variables, breakdowns, diceBonus, ignored };
}

/** El desglose de cada número afectado, y el bono de cada dado. */
export function sheetBreakdowns(
  fields: readonly SheetField[],
  locked: readonly string[],
  effects: Applied,
): Pick<EffectsResult, "breakdowns" | "diceBonus" | "ignored"> {
  const { breakdowns, diceBonus, ignored } = computeEffects(
    baseVariableDefinitions(fields, locked),
    fields,
    locked,
    effects,
  );
  return { breakdowns, diceBonus, ignored };
}

/**
 * Todo lo que una pantalla o una tirada necesita de los efectos de una ficha, en una sola pasada:
 * los renglones tal como están ahora (lo equipado y lo prendido manda sobre lo que dijo el
 * servidor), las variables con los efectos, el desglose de cada número y el bono de cada dado.
 * Sin efectos del servidor (null) rige la receta de fábrica y solo cuentan los efectos de los
 * estados del molde.
 */
export function resolveSheetEffects(
  fields: readonly SheetField[],
  locked: readonly string[],
  effects: SheetEffects | null,
  items: readonly { id: string; equipped: boolean }[],
  abilities: readonly { id: string; isActive: boolean }[] = [],
): EffectsResult & { lines: EffectLine[]; recipe: EffectRecipe } {
  const base: SheetEffects = effects ?? {
    recipe: defaultEffectRecipe(),
    ownRecipe: false,
    lines: [],
    temps: [],
  };
  const lines = liveEffectLines(base, { fields, items, abilities });
  const result = computeEffects(baseVariableDefinitions(fields, locked), fields, locked, {
    lines,
    recipe: base.recipe,
  });
  return { ...result, lines, recipe: base.recipe };
}

/**
 * Lo que un efecto puede cambiar según un molde: sus números (no las monedas), los máximos de sus
 * recursos y sus dados, de los módulos que están prendidos. Sirve al catálogo y al editor del molde,
 * que no tienen una ficha.
 */
export function definitionEffectTargets(definition: SheetDefinition): EffectTarget[] {
  return effectTargets(
    definition.modules
      .filter((module) => module.enabled !== false)
      .flatMap((module) =>
        module.fields.map((field): SheetField => ({
          id: field.key,
          moduleId: module.key,
          key: field.key,
          label: field.label,
          kind: field.kind,
          config: field.config ?? {},
          value: {},
          formula: field.formula ?? null,
          origin: "template",
          isHidden: false,
          position: "",
        })),
      ),
  );
}
