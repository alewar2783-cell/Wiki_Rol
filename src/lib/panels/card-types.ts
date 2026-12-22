import { es } from "@/i18n/es";
import type { TemplateKind } from "@/lib/templates/kinds";
import { fold } from "./sort";

// Los tipos del menú «Tarjeta». Cada uno usa la plantilla habitual de ese tipo, se llame como se llame.

export type CardTypeId = keyof typeof es.panels.create.types;
export const CARD_TYPE_IDS = Object.keys(es.panels.create.types) as CardTypeId[];

export type TemplateRef = {
  id: string;
  name: string;
  icon: string | null;
  kind: TemplateKind;
  isDefault: boolean;
};
export type CardChoice = {
  key: string;
  name: string;
  /** null: una plantilla que no es la habitual de un tipo, sin ícono fijo. */
  type: CardTypeId | null;
  /** undefined: el mundo no tiene plantilla de este tipo y la página nace en blanco. */
  templateId: string | undefined;
};

/** Los tipos de siempre más las otras plantillas del mundo, filtrados por lo que se escribió. */
export function cardChoices(templates: readonly TemplateRef[], query = ""): CardChoice[] {
  const types = CARD_TYPE_IDS.map((type): CardChoice => {
    const ofType = templates.filter((template) => template.kind === type);
    // Si se borró la habitual, la primera que quede
    const used = ofType.find((template) => template.isDefault) ?? ofType[0];
    return { key: type, name: es.panels.create.types[type], type, templateId: used?.id };
  });
  const used = new Set(types.map((one) => one.templateId));
  const own = templates
    .filter((template) => !used.has(template.id))
    .map((t): CardChoice => ({ key: t.id, name: t.name, type: null, templateId: t.id }));
  const needle = fold(query.trim());
  return [...types, ...own].filter((one) => fold(one.name).includes(needle));
}
