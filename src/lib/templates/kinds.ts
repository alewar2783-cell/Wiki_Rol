import { es } from "@/i18n/es";

// Para qué tipo de tarjeta es una plantilla de página. Los mismos que acepta la base (`templates.kind`).

export type TemplateKind = keyof typeof es.pageTemplates.kinds;
export const TEMPLATE_KINDS = Object.keys(es.pageTemplates.kinds) as TemplateKind[];

export const isTemplateKind = (value: unknown): value is TemplateKind =>
  typeof value === "string" && Object.hasOwn(es.pageTemplates.kinds, value);
