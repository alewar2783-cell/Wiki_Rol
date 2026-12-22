import { uniqueKey } from "@/lib/sheet/sheet";
import type { ItemOptionColor } from "@/lib/sheets/option-colors";
import { es } from "@/i18n/es";
import {
  type ItemOptions,
  ABILITIES_MODULE,
  OBJECTS_MODULE,
  type SheetDefinition,
  sheetDefinitionSchema,
  type SheetFieldDefinition,
  type SheetFieldKind,
  type StatusEffect,
} from "@/lib/sheets/definition";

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
