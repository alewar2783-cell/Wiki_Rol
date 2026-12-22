import { es } from "@/i18n/es";
import { fold } from "./sort";

// Los tipos del menú «Tarjeta». Un tipo no es un dato aparte: usa la plantilla del mundo que se llama igual, si existe.

export type CardTypeId = keyof typeof es.panels.create.types;
export const CARD_TYPE_IDS = Object.keys(es.panels.create.types) as CardTypeId[];

export type TemplateRef = { id: string; name: string; icon: string | null };
export type CardChoice = {
  key: string;
  name: string;
  /** null: una plantilla propia del mundo, sin ícono fijo. */
  type: CardTypeId | null;
  /** undefined: el mundo no tiene plantilla de este tipo y la página nace en blanco. */
  templateId: string | undefined;
};

const same = (a: string, b: string) => fold(a.trim()) === fold(b.trim());

/** Los tipos de siempre más las plantillas propias del mundo, filtrados por lo que se escribió. */
export function cardChoices(templates: readonly TemplateRef[], query = ""): CardChoice[] {
  const types = CARD_TYPE_IDS.map((type): CardChoice => {
    const name = es.panels.create.types[type];
    return { key: type, name, type, templateId: templates.find((t) => same(t.name, name))?.id };
  });
  const own = templates
    .filter((template) => !types.some((one) => same(one.name, template.name)))
    .map((t): CardChoice => ({ key: t.id, name: t.name, type: null, templateId: t.id }));
  const needle = fold(query.trim());
  return [...types, ...own].filter((one) => fold(one.name).includes(needle));
}
