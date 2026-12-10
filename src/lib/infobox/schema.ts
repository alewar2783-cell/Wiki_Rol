import { z } from "zod";
import { slugify } from "@/lib/slug";

// Propiedades de la Infobox y columnas de colección (DB-02, DATA_MODEL §3.4): tipos, formato de
// cada valor y la "clave" que usarán las fórmulas más adelante ("Fuerza" → fuerza).

export const propertyTypes = [
  "text",
  "number",
  "select",
  "multi_select",
  "checkbox",
  "image",
  "audio",
  "relation",
  "date",
] as const;
export type PropertyType = (typeof propertyTypes)[number];

export const selectOptionSchema = z.object({
  id: z.string().min(1).max(40),
  label: z.string().trim().min(1).max(60),
});
export type SelectOption = z.infer<typeof selectOptionSchema>;

export const MAX_RELATED_PAGES = 50;

/** El mismo tope que exige la base para los números de día. */
const MAX_DAY = 1_000_000_000_000;

export const propertyConfigSchema = z.object({
  options: z.array(selectOptionSchema).max(50).optional(),
  /** Relación: solo páginas de esta colección. */
  collection_id: z.uuid().optional(),
  /** Relación: false = una sola página (por defecto, varias). */
  multiple: z.boolean().optional(),
  /** Fecha: con qué calendario se lee el número de día. */
  calendar_id: z.uuid().optional(),
});
export type PropertyConfig = z.infer<typeof propertyConfigSchema>;

/** Formato del valor según el tipo. */
export const propertyValueSchemas = {
  text: z.object({ text: z.string().max(500) }),
  number: z.object({ number: z.number().finite().nullable() }),
  select: z.object({ option_id: z.string().max(40).nullable() }),
  multi_select: z.object({ option_ids: z.array(z.string().max(40)).max(50) }),
  checkbox: z.object({ checked: z.boolean() }),
  image: z.object({ asset_id: z.uuid().nullable() }),
  audio: z.object({ asset_id: z.uuid().nullable() }),
  // Se guarda la lista de ids; al leer, la base la cambia por títulos o ??? (DB-06)
  relation: z.object({ page_ids: z.array(z.uuid()).max(MAX_RELATED_PAGES) }),
  date: z.object({
    day: z.int().min(-MAX_DAY).max(MAX_DAY).nullable(),
    precision: z.enum(["year", "month", "day"]),
  }),
} satisfies Record<PropertyType, z.ZodType>;

export type DateValue = z.infer<typeof propertyValueSchemas.date>;

export function parsePropertyValue(type: PropertyType, value: unknown) {
  return propertyValueSchemas[type].safeParse(value);
}

/** La clave de una propiedad a partir de su nombre, sin repetir las que ya hay en la página. */
export function propertyKey(label: string, taken: readonly string[]): string {
  let base = slugify(label).replace(/-/g, "_").slice(0, 36);
  if (!/^[a-z]/.test(base)) base = `p_${base}`.slice(0, 36).replace(/_+$/, "") || "p";
  const used = new Set(taken);
  if (!used.has(base)) return base;
  for (let n = 2; ; n += 1) {
    const candidate = `${base}_${n}`;
    if (!used.has(candidate)) return candidate;
  }
}
