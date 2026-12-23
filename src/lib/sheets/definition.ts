import { z } from "zod";
import { ITEM_OPTION_COLORS } from "./option-colors";
import { MAX_FORMULA_LENGTH, parseFormula } from "@/engines/formula/parse";

// Forma de un molde de ficha y de los valores de sus campos. La base comprueba lo mismo en
// sheet_definition_is_valid y al escribir cada valor: esto es para avisar antes y mejor.

/** Lo que alguien puede agregar a una ficha: un espacio de equipo solo viene del molde. */
export const playerFieldKinds = [
  "number",
  "dice",
  "text",
  "checkbox",
  "resource",
  "training",
  "status",
] as const;
export type PlayerFieldKind = (typeof playerFieldKinds)[number];
export const sheetFieldKinds = [...playerFieldKinds, "slot"] as const;
export type SheetFieldKind = (typeof sheetFieldKinds)[number];

export const sheetModuleGroups = [
  "hud",
  "trasfondo",
  "stats",
  "inventario",
  "habilidades",
  "minifichas",
] as const;
export type SheetModuleGroup = (typeof sheetModuleGroups)[number];

export const resourceDisplays = ["bar", "pips", "boxes", "counter"] as const;
export type ResourceDisplay = (typeof resourceDisplays)[number];

/** El módulo que toda ficha tiene y que no se puede apagar. */
export const IDENTITY_MODULE = "identidad";
/** El módulo que representa la tabla de objetos: no tiene campos, y decide si es pública. */
export const OBJECTS_MODULE = "objetos";
/** El módulo de las habilidades: no tiene campos, y decide si los compañeros ven la lista. */
export const ABILITIES_MODULE = "habilidades";
/** El módulo de las mini-fichas: no tiene campos, y decide si los compañeros ven la lista. */
export const MINIS_MODULE = "minifichas";
export const MAX_COIN = 1_000_000_000_000;

const keySchema = z.string().regex(/^[a-z0-9_]{1,40}$/, "Solo minúsculas, números y guion bajo.");
const labelSchema = z.string().trim().min(1, "Falta el nombre.").max(120);
const numberOrEmpty = z.number().finite().nullable().optional();

const diceNotation = z
  .string()
  .max(MAX_FORMULA_LENGTH)
  .refine((text) => text.trim() === "" || parseFormula(text, { dice: true }).ok, {
    message: "No es una tirada válida.",
  });

const valueSchemas = {
  number: z.strictObject({ number: numberOrEmpty, override: numberOrEmpty }),
  dice: z.strictObject({ notation: diceNotation.optional() }),
  text: z.strictObject({ text: z.string().max(20000).optional() }),
  checkbox: z.strictObject({ checked: z.boolean().optional() }),
  resource: z.strictObject({ current: numberOrEmpty, max: numberOrEmpty }),
  training: z.strictObject({ current: numberOrEmpty, target: numberOrEmpty }),
  status: z.strictObject({ on: z.boolean().optional() }),
  slot: z.strictObject({ capacity: z.number().int().min(0).max(999).optional() }),
} satisfies Record<SheetFieldKind, z.ZodType>;

/** Qué forma tiene el valor de un campo de este tipo. */
export function fieldValueSchema(kind: SheetFieldKind) {
  return valueSchemas[kind];
}

export const MAX_STATUS_EFFECTS = 20;

/** Un efecto de un estado: cambia el número `target` con el paso `step` de la receta. */
export const statusEffectSchema = z.strictObject({
  target: z.string().regex(/^[a-z0-9_]{1,60}$/),
  step: z.string().regex(/^[a-z0-9_]{1,30}$/),
  value: z.number().min(-1_000_000).max(1_000_000),
});
export type StatusEffect = z.infer<typeof statusEffectSchema>;

const fieldConfigSchema = z.looseObject({
  effects: z.array(statusEffectSchema).max(MAX_STATUS_EFFECTS).optional(),
  unit: z.string().max(20).optional(),
  min: z.number().optional(),
  step: z.number().positive().optional(),
  display: z.enum(resourceDisplays).optional(),
  coin_value: z.number().int().min(1).max(MAX_COIN).optional(),
  /** Un recurso que puede quedar bajo 0 (hasta 1 − su máximo), como un maná que se pide prestado. */
  negative: z.boolean().optional(),
  /** El color de una barra o de una moneda (ver `resource-colors.ts`). */
  color: z.string().max(20).optional(),
});
export type SheetFieldConfig = z.infer<typeof fieldConfigSchema>;

const fieldSchema = z
  .strictObject({
    key: keySchema,
    label: labelSchema,
    kind: z.enum(sheetFieldKinds),
    config: fieldConfigSchema.optional(),
    default: z.record(z.string(), z.unknown()).optional(),
    formula: z.string().max(MAX_FORMULA_LENGTH).optional(),
    hidden: z.boolean().optional(),
  })
  .superRefine((field, context) => {
    if (field.kind === "resource" && !field.config?.display) {
      context.addIssue({
        code: "custom",
        path: ["config", "display"],
        message: "Un recurso se muestra como barra, puntitos, casillas o número.",
      });
    }
    if (field.config?.negative !== undefined && field.kind !== "resource") {
      context.addIssue({
        code: "custom",
        path: ["config", "negative"],
        message: "Solo un recurso puede quedar en negativo.",
      });
    }
    if (field.config?.effects !== undefined && field.kind !== "status") {
      context.addIssue({
        code: "custom",
        path: ["config", "effects"],
        message: "Los efectos solo van en un estado.",
      });
    }
    if (field.default && !fieldValueSchema(field.kind).safeParse(field.default).success) {
      context.addIssue({
        code: "custom",
        path: ["default"],
        message: "El valor por defecto no corresponde al tipo del campo.",
      });
    }
  });
export type SheetFieldDefinition = z.infer<typeof fieldSchema>;

const moduleSchema = z
  .strictObject({
    key: keySchema,
    label: labelSchema,
    group: z.enum(sheetModuleGroups),
    enabled: z.boolean().optional(),
    hud: z.boolean().optional(),
    public: z.boolean().optional(),
    fields: z.array(fieldSchema),
  })
  .superRefine((module, context) => {
    if (module.key === OBJECTS_MODULE && (module.group !== "inventario" || module.fields.length)) {
      context.addIssue({
        code: "custom",
        path: ["key"],
        message: "La tabla de objetos va en Inventario y no tiene campos.",
      });
    }
    if (
      module.key === ABILITIES_MODULE &&
      (module.group !== "habilidades" || module.fields.length)
    ) {
      context.addIssue({
        code: "custom",
        path: ["key"],
        message: "Las habilidades van en su propio grupo y no tienen campos.",
      });
    }
    if (module.key === MINIS_MODULE && (module.group !== "minifichas" || module.fields.length)) {
      context.addIssue({
        code: "custom",
        path: ["key"],
        message: "Las mini-fichas van en su propio grupo y no tienen campos.",
      });
    }
    module.fields.forEach((field, index) => {
      const coin = field.config?.coin_value !== undefined;
      if (module.group !== "inventario" && (coin || field.kind === "slot")) {
        context.addIssue({
          code: "custom",
          path: ["fields", index, "kind"],
          message: "Monedas y espacios van en un módulo de Inventario.",
        });
      }
      if (coin && (field.kind !== "number" || field.formula)) {
        context.addIssue({
          code: "custom",
          path: ["fields", index, "config"],
          message: "Una moneda es un número sin fórmula.",
        });
      }
      if (field.kind === "slot" && field.formula) {
        context.addIssue({
          code: "custom",
          path: ["fields", index, "formula"],
          message: "Un espacio no lleva fórmula.",
        });
      }
    });
  });
export type SheetModuleDefinition = z.infer<typeof moduleSchema>;

const itemOption = z.string().trim().min(1).max(60);
const itemOptionsSchema = z.strictObject({
  types: z.array(itemOption).max(40),
  rarities: z.array(itemOption).max(40),
  /** Nombre de la opción -> color del tema (ver `option-colors.ts`). Opcional: sin color se ve neutra. */
  colors: z.record(itemOption, z.enum(ITEM_OPTION_COLORS)).optional(),
  /** Los tipos cuyos objetos llevan una categoría de 1 a 10 (en el mundo del dueño, las reliquias). */
  graded: z.array(itemOption).max(40).optional(),
});
export type ItemOptions = z.infer<typeof itemOptionsSchema>;

export const MAX_ABILITY_CATEGORIES = 40;
const abilityCategory = z.string().trim().min(1).max(40);
const abilityOptionsSchema = z.strictObject({
  categories: z
    .array(abilityCategory)
    .max(MAX_ABILITY_CATEGORIES)
    .refine((list) => new Set(list).size === list.length, "Hay categorías repetidas."),
});
export type AbilityOptions = z.infer<typeof abilityOptionsSchema>;

export const sheetDefinitionSchema = z
  .strictObject({
    modules: z.array(moduleSchema),
    itemOptions: itemOptionsSchema.optional(),
    abilityOptions: abilityOptionsSchema.optional(),
  })
  .superRefine((definition, context) => {
    const moduleKeys = new Set<string>();
    const fieldKeys = new Set<string>();
    definition.modules.forEach((module, moduleIndex) => {
      if (moduleKeys.has(module.key)) {
        context.addIssue({
          code: "custom",
          path: ["modules", moduleIndex, "key"],
          message: `Hay dos módulos con la clave ${module.key}.`,
        });
      }
      moduleKeys.add(module.key);
      module.fields.forEach((field, fieldIndex) => {
        if (fieldKeys.has(field.key)) {
          context.addIssue({
            code: "custom",
            path: ["modules", moduleIndex, "fields", fieldIndex, "key"],
            message: `Hay dos campos con la clave ${field.key}.`,
          });
        }
        fieldKeys.add(field.key);
      });
    });
    const identity = definition.modules.find((module) => module.key === IDENTITY_MODULE);
    if (!identity || identity.enabled === false) {
      context.addIssue({
        code: "custom",
        path: ["modules"],
        message: "El módulo de identidad no se puede quitar ni apagar.",
      });
    }
  });
export type SheetDefinition = z.infer<typeof sheetDefinitionSchema>;
