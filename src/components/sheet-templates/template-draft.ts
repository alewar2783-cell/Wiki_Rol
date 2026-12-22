import { variableKey } from "@/engines/formula/parse";
import { uniqueKey } from "@/lib/sheet/sheet";
import type { ItemOptionColor } from "@/lib/sheets/option-colors";
import { es } from "@/i18n/es";
import {
  type ItemOptions,
  ABILITIES_MODULE,
  IDENTITY_MODULE,
  MINIS_MODULE,
  OBJECTS_MODULE,
  type SheetDefinition,
  sheetDefinitionSchema,
  type SheetFieldDefinition,
  type SheetFieldKind,
  type SheetModuleDefinition,
  type StatusEffect,
} from "@/lib/sheets/definition";
import { definitionEffectTargets } from "@/lib/sheets/effects";

// El borrador de un molde mientras el GM lo edita. Cada cambio devuelve un borrador nuevo.

export type TemplateIssue = { path: string; message: string };

/** Los problemas del borrador; `path` dice dónde (modules.1.fields.0.key). */
export function issuesOf(draft: SheetDefinition): TemplateIssue[] {
  const parsed = sheetDefinitionSchema.safeParse(draft);
  if (parsed.success) return [];
  return parsed.error.issues.map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
  }));
}

function moved<T>(list: readonly T[], from: number, to: number): T[] {
  const copy = [...list];
  const [item] = copy.splice(from, 1);
  if (item !== undefined) copy.splice(Math.min(to, copy.length), 0, item);
  return copy;
}

export function moveModule(draft: SheetDefinition, from: number, to: number): SheetDefinition {
  return { ...draft, modules: moved(draft.modules, from, to) };
}

export type FieldPlace = { module: number; field: number };

/** Mueve un campo, dentro de su módulo o a otro. */
export function moveField(
  draft: SheetDefinition,
  from: FieldPlace,
  to: FieldPlace,
): SheetDefinition {
  const item = draft.modules[from.module]?.fields[from.field];
  if (!item || !draft.modules[to.module]) return draft;
  if (from.module === to.module) {
    return updateModule(draft, from.module, (fields) => moved(fields, from.field, to.field));
  }
  const without = updateModule(draft, from.module, (fields) =>
    fields.filter((_, index) => index !== from.field),
  );
  return updateModule(without, to.module, (fields) => [
    ...fields.slice(0, to.field),
    item,
    ...fields.slice(to.field),
  ]);
}

function updateModule(
  draft: SheetDefinition,
  moduleIndex: number,
  change: (fields: SheetFieldDefinition[]) => SheetFieldDefinition[],
): SheetDefinition {
  return {
    ...draft,
    modules: draft.modules.map((module, index) =>
      index === moduleIndex ? { ...module, fields: change(module.fields) } : module,
    ),
  };
}

/** Lo que se elige en el editor: una moneda es un número con valor. */
export type TemplateFieldKind = SheetFieldKind | "coin";

/** El campo con otro tipo: deja lo que ese tipo necesita y quita lo demás. */
export function withFieldKind(
  field: SheetFieldDefinition,
  kind: TemplateFieldKind,
): SheetFieldDefinition {
  const next = { ...field };
  delete next.default;
  delete next.config;
  if (kind === "coin") delete next.formula;
  if (kind === "coin") {
    return { ...next, kind: "number", config: { coin_value: 1 }, default: { number: 0 } };
  }
  return {
    ...next,
    kind,
    ...(kind === "resource" ? { config: { display: "bar" as const } } : {}),
  };
}

/** Tal como se escribió: si no vale, lo dice la validación del molde. */
export function withCoinValue(
  field: SheetFieldDefinition,
  coinValue: number,
): SheetFieldDefinition {
  return { ...field, config: { ...field.config, coin_value: coinValue } };
}

/** Agrega un campo al final del módulo; la clave sale del nombre, y es única en todo el molde. */
export function addField(
  draft: SheetDefinition,
  moduleIndex: number,
  label: string,
  kind: TemplateFieldKind,
): SheetDefinition {
  const taken = draft.modules.flatMap((module) => module.fields.map((field) => field.key));
  const field = withFieldKind({ key: uniqueKey(label, taken), label, kind: "text" }, kind);
  return updateModule(draft, moduleIndex, (fields) => [...fields, field]);
}

function cleanList(list: readonly string[]): string[] {
  return [...new Set(list.map((option) => option.trim()).filter(Boolean))];
}

export function setItemOptions(draft: SheetDefinition, options: ItemOptions): SheetDefinition {
  const types = cleanList(options.types);
  const rarities = cleanList(options.rarities);
  // Los colores siguen a las opciones que quedan; los de una opción borrada se van con ella
  const kept = new Set([...types, ...rarities]);
  const colors = Object.fromEntries(
    Object.entries(options.colors ?? draft.itemOptions?.colors ?? {}).filter(([name]) =>
      kept.has(name),
    ),
  );
  // Lo mismo con los tipos que llevan categoría
  const graded = cleanList(options.graded ?? draft.itemOptions?.graded ?? []).filter((type) =>
    types.includes(type),
  );
  return {
    ...draft,
    itemOptions: {
      types,
      rarities,
      ...(Object.keys(colors).length > 0 ? { colors } : {}),
      ...(graded.length > 0 ? { graded } : {}),
    },
  };
}

/** Le pone color a una opción de tipo o rareza (`null` lo quita). Solo existen los colores del tema. */
export function setItemOptionColor(
  draft: SheetDefinition,
  name: string,
  color: ItemOptionColor | null,
): SheetDefinition {
  const options = draft.itemOptions ?? { types: [], rarities: [] };
  const colors = { ...options.colors };
  if (color) colors[name] = color;
  else delete colors[name];
  return setItemOptions(draft, { ...options, colors });
}

/** Marca o desmarca un tipo cuyos objetos llevan una categoría de 1 a 10. */
export function toggleGradedType(draft: SheetDefinition, type: string): SheetDefinition {
  const options = draft.itemOptions ?? { types: [], rarities: [] };
  const graded = options.graded ?? [];
  return setItemOptions(draft, {
    ...options,
    graded: graded.includes(type) ? graded.filter((other) => other !== type) : [...graded, type],
  });
}

/** La tabla de objetos de la ficha. Es una sola: si ya está, no hace nada. */
export function addObjectsModule(draft: SheetDefinition): SheetDefinition {
  if (draft.modules.some((module) => module.key === OBJECTS_MODULE)) return draft;
  return {
    ...draft,
    modules: [
      ...draft.modules,
      {
        key: OBJECTS_MODULE,
        label: es.sheets.templates.objectsModule,
        group: "inventario",
        fields: [],
      },
    ],
  };
}

/** Las categorías de las habilidades del molde. */
export function setAbilityCategories(
  draft: SheetDefinition,
  categories: readonly string[],
): SheetDefinition {
  return { ...draft, abilityOptions: { categories: cleanList(categories) } };
}

/** El módulo de habilidades de la ficha. Es uno solo: si ya está, no hace nada. */
export function addAbilitiesModule(draft: SheetDefinition): SheetDefinition {
  if (draft.modules.some((module) => module.key === ABILITIES_MODULE)) return draft;
  return {
    ...draft,
    modules: [
      ...draft.modules,
      {
        key: ABILITIES_MODULE,
        label: es.sheets.templates.abilitiesModule,
        group: "habilidades",
        fields: [],
      },
    ],
  };
}

/** Un recurso que puede quedar bajo 0 (hasta 1 − su máximo). */
export function withNegative(field: SheetFieldDefinition, negative: boolean): SheetFieldDefinition {
  const config = { ...field.config };
  delete config.negative;
  return { ...field, config: negative ? { ...config, negative: true } : config };
}

export function removeField(
  draft: SheetDefinition,
  moduleIndex: number,
  fieldIndex: number,
): SheetDefinition {
  return updateModule(draft, moduleIndex, (fields) =>
    fields.filter((_, index) => index !== fieldIndex),
  );
}

/** Los efectos de un estado del molde. Vacío los quita (y la configuración, si solo tenía eso). */
export function setStatusEffects(
  draft: SheetDefinition,
  moduleIndex: number,
  fieldIndex: number,
  effects: readonly StatusEffect[],
): SheetDefinition {
  if (draft.modules[moduleIndex]?.fields[fieldIndex]?.kind !== "status") return draft;
  return updateModule(draft, moduleIndex, (fields) =>
    fields.map((field, index) => {
      if (index !== fieldIndex) return field;
      const rest = { ...field.config };
      delete rest.effects;
      const config = effects.length > 0 ? { ...rest, effects: [...effects] } : rest;
      const next = { ...field };
      delete next.config;
      return Object.keys(config).length > 0 ? { ...next, config } : next;
    }),
  );
}

// ---- Copiar un módulo de otra plantilla ----

const UNIQUE_MODULES: readonly string[] = [
  IDENTITY_MODULE,
  OBJECTS_MODULE,
  ABILITIES_MODULE,
  MINIS_MODULE,
];

/** Por qué un módulo no se puede copiar: ya está (y es uno solo) o una mini-ficha no lo admite. */
export type ModuleCopyBlock = "already" | "notInMini";

export function moduleCopyBlock(
  draft: SheetDefinition,
  kind: "character" | "mini",
  moduleKey: string,
): ModuleCopyBlock | null {
  if (kind === "mini" && moduleKey === MINIS_MODULE) return "notInMini";
  const present = draft.modules.some((module) => module.key === moduleKey);
  return present && UNIQUE_MODULES.includes(moduleKey) ? "already" : null;
}

export type ModuleCopy =
  | {
      ok: true;
      draft: SheetDefinition;
      /** Los campos que cambiaron de clave porque la suya ya estaba usada. */
      renamed: { label: string; from: string; to: string }[];
      /** De qué depende el módulo que esta plantilla no tiene (o tiene apagado). */
      missing: { key: string; label: string }[];
    }
  | { ok: false; reason: ModuleCopyBlock | "notFound" | "limits" };

/** Los nombres que ocupa un campo en las fórmulas: un recurso también define su máximo. */
const namesOf = (field: Pick<SheetFieldDefinition, "key" | "kind">): string[] =>
  field.kind === "resource" ? [field.key, `${field.key}_max`] : [field.key];

// Lo mismo que reconoce el lector de fórmulas: @{Con espacios} y @clave
const REFERENCE = /@\{([^}]*)\}|@([\p{L}_][\p{L}\p{N}_]*)/gu;

function referencesIn(text: string): string[] {
  return [...text.matchAll(REFERENCE)].map((match) => variableKey(match[1] ?? match[2] ?? ""));
}

function renameReferences(text: string, names: ReadonlyMap<string, string>): string {
  return text.replace(REFERENCE, (all, braced?: string, plain?: string) => {
    const next = names.get(variableKey(braced ?? plain ?? ""));
    if (next === undefined) return all;
    return braced === undefined ? `@${next}` : `@{${next}}`;
  });
}

const notationOf = (field: SheetFieldDefinition): string =>
  field.kind === "dice" && typeof field.default?.notation === "string"
    ? field.default.notation
    : "";

/** Todo lo que un campo nombra de otros: en su fórmula, en su tirada y en sus efectos. */
function referencesOf(field: SheetFieldDefinition) {
  return {
    formula: referencesIn(field.formula ?? ""),
    dice: referencesIn(notationOf(field)),
    effects: (field.config?.effects ?? []).map((effect) => effect.target),
  };
}

function withRenamedReferences(
  field: SheetFieldDefinition,
  names: ReadonlyMap<string, string>,
): SheetFieldDefinition {
  const next = { ...field, key: names.get(field.key) ?? field.key };
  if (field.formula) next.formula = renameReferences(field.formula, names);
  const notation = notationOf(field);
  if (notation) next.default = { ...field.default, notation: renameReferences(notation, names) };
  if (field.config?.effects) {
    next.config = {
      ...field.config,
      effects: field.config.effects.map((effect) => ({
        ...effect,
        target: names.get(effect.target) ?? effect.target,
      })),
    };
  }
  return next;
}

/** Lo que el módulo necesita y el borrador no le da. */
function missingFor(
  draft: SheetDefinition,
  copied: SheetModuleDefinition,
  source: SheetDefinition,
): { key: string; label: string }[] {
  // Los campos de un módulo apagado no llegan a la ficha; los del propio módulo cuentan siempre
  const available = [
    ...draft.modules.filter((module) => module.enabled !== false).flatMap((m) => m.fields),
    ...copied.fields,
  ];
  const variables = new Set(
    available
      .filter((field) => !["text", "dice", "slot"].includes(field.kind))
      .flatMap((field) => namesOf(field)),
  );
  const dice = new Set(available.filter((field) => field.kind === "dice").map((f) => f.key));
  const targets = new Set(
    definitionEffectTargets({
      modules: [...draft.modules, { ...copied, enabled: true }],
    }).map((target) => target.key),
  );
  const missing = new Set<string>();
  for (const field of copied.fields) {
    const used = referencesOf(field);
    for (const key of used.formula) if (!variables.has(key)) missing.add(key);
    for (const key of used.dice) if (!variables.has(key) && !dice.has(key)) missing.add(key);
    for (const key of used.effects) if (!targets.has(key)) missing.add(key);
  }
  const labels = new Map(
    source.modules
      .flatMap((module) => module.fields)
      .flatMap((field) => namesOf(field).map((name) => [name, field.label] as const)),
  );
  return [...missing].map((key) => ({ key, label: labels.get(key) ?? key }));
}

/**
 * Copia un módulo de otra plantilla al final del borrador. Si una clave ya está usada, el campo
 * recibe otra y lo que lo nombra dentro del módulo lo sigue. Lo que nombra de afuera se queda igual:
 * si esta plantilla tiene ese campo, lo usa; si no, sale en `missing`.
 */
export function copyModule({
  draft,
  kind,
  saved,
  source,
  moduleKey,
}: {
  draft: SheetDefinition;
  /** De qué es la plantilla que se edita. */
  kind: "character" | "mini";
  /** Lo último que se guardó de ella: un campo que las fichas ya usan no puede volver con otro tipo. */
  saved: SheetDefinition;
  source: SheetDefinition;
  moduleKey: string;
}): ModuleCopy {
  const original = source.modules.find((module) => module.key === moduleKey);
  if (!original) return { ok: false, reason: "notFound" };
  const block = moduleCopyBlock(draft, kind, moduleKey);
  if (block) return { ok: false, reason: block };

  const present = draft.modules.flatMap((module) => module.fields);
  const occupied = new Set(present.flatMap(namesOf));
  const savedKinds = new Map(
    saved.modules.flatMap((module) => module.fields.map((field) => [field.key, field.kind])),
  );
  // Una clave nueva tampoco puede ser una que alguien ya nombra: pasaría a apuntar a otra cosa
  const taken = [
    ...occupied,
    ...savedKinds.keys(),
    ...original.fields.flatMap(namesOf),
    ...[...present, ...original.fields].flatMap((field) =>
      Object.values(referencesOf(field)).flat(),
    ),
  ];
  const names = new Map<string, string>();
  const renamed: { label: string; from: string; to: string }[] = [];
  for (const field of original.fields) {
    const savedKind = savedKinds.get(field.key);
    const clashes =
      namesOf(field).some((name) => occupied.has(name)) ||
      (savedKind !== undefined && savedKind !== field.kind);
    if (!clashes) continue;
    let key = uniqueKey(field.key, taken);
    while (namesOf({ ...field, key }).some((name) => taken.includes(name))) {
      taken.push(key);
      key = uniqueKey(field.key, taken);
    }
    const next = namesOf({ ...field, key });
    namesOf(field).forEach((name, index) => names.set(name, next[index]!));
    taken.push(...next);
    renamed.push({ label: field.label, from: field.key, to: key });
  }

  const moduleKeys = draft.modules.map((module) => module.key);
  const copied: SheetModuleDefinition = {
    ...structuredClone(original),
    key: moduleKeys.includes(original.key) ? uniqueKey(original.key, moduleKeys) : original.key,
    fields: original.fields.map((field) => withRenamedReferences(structuredClone(field), names)),
  };
  // Se mira solo el módulo: lo que el borrador ya tenga por corregir no impide copiar
  const identity = { key: IDENTITY_MODULE, label: "-", group: "hud" as const, fields: [] };
  const alone = copied.key === IDENTITY_MODULE ? [copied] : [identity, copied];
  if (issuesOf({ modules: alone }).length > 0) return { ok: false, reason: "limits" };
  return {
    ok: true,
    draft: { ...draft, modules: [...draft.modules, copied] },
    renamed,
    missing: missingFor(draft, copied, source),
  };
}
