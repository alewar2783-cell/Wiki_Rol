import { z } from "zod";
import { MAX_FORMULA_LENGTH, parseFormula } from "@/engines/formula/parse";

// Forma de un molde de ficha y de los valores de sus campos. La base comprueba lo mismo en
// sheet_definition_is_valid y al escribir cada valor: esto es para avisar antes y mejor.

export const sheetFieldKinds = [
  "number",
  "dice",
  "text",
  "checkbox",
  "resource",
  "training",
  "status",
] as const;
export type SheetFieldKind = (typeof sheetFieldKinds)[number];

export const sheetModuleGroups = ["hud", "trasfondo", "stats"] as const;
export type SheetModuleGroup = (typeof sheetModuleGroups)[number];

export const resourceDisplays = ["bar", "pips", "counter"] as const;
export type ResourceDisplay = (typeof resourceDisplays)[number];

/** El módulo que toda ficha tiene y que no se puede apagar. */
export const IDENTITY_MODULE = "identidad";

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
} satisfies Record<SheetFieldKind, z.ZodType>;

/** Qué forma tiene el valor de un campo de este tipo. */
export function fieldValueSchema(kind: SheetFieldKind) {
  return valueSchemas[kind];
}

const fieldConfigSchema = z.looseObject({
  unit: z.string().max(20).optional(),
  min: z.number().optional(),
  step: z.number().positive().optional(),
  display: z.enum(resourceDisplays).optional(),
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
        message: "Un recurso se muestra como barra, casillas o contador.",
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

const moduleSchema = z.strictObject({
  key: keySchema,
  label: labelSchema,
  group: z.enum(sheetModuleGroups),
  enabled: z.boolean().optional(),
  hud: z.boolean().optional(),
  public: z.boolean().optional(),
  fields: z.array(fieldSchema),
});
export type SheetModuleDefinition = z.infer<typeof moduleSchema>;

export const sheetDefinitionSchema = z
  .strictObject({ modules: z.array(moduleSchema) })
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
