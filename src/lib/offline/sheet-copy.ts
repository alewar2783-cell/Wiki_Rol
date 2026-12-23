import { withoutLinkMarks } from "@/lib/links/text-links";
import {
  type SheetAbilities,
  type SheetAbility,
  costSummary,
  costText,
} from "@/lib/sheets/abilities";
import type { CustomTab } from "@/lib/sheets/custom-tabs";
import {
  effectTargets,
  liveEffectLines,
  resolveSheetEffects,
  type SheetEffects,
} from "@/lib/sheets/effects";
import { defaultEffectRecipe } from "@/lib/sheets/effect-steps";
import { type SheetInventory, typeLabels } from "@/lib/sheets/inventory";
import type { SheetView } from "@/lib/sheets/variables";
import type { VariableResult } from "@/engines/formula/variables";
import type { SheetCopy, SheetCopyTabBlock } from "./own-copy";
import { buildCopyContent, type CopyBlock, type CopySourceBlock } from "./reading-copy";

// La copia de mi ficha (T6a, NFR-04c). Función pura: recibe lo que la base ya filtró para su dueño y pasa SOLO lo que hace
// falta para leerla. Lo que no está escrito acá no viaja: ni ids de objetos o habilidades, ni la papelera, ni envíos, ni
// compañeros, ni qué efecto está oculto.

/** El texto y las imágenes de una página propia. `variables`: las de la ficha, que sus notas pueden usar. */
export function ownBlocks(
  blocks: CopySourceBlock[],
  {
    locked = [],
    variables,
    editable = false,
  }: {
    locked?: string[];
    variables?: Record<string, VariableResult>;
    editable?: boolean;
  } = {},
): CopyBlock[] {
  return buildCopyContent({
    worldName: "",
    worldSlug: "",
    title: "",
    knownByActive: true,
    blocks,
    properties: [],
    locked,
    ...(variables ? { variables } : {}),
    withImages: true,
    editable,
  }).blocks;
}

export function buildSheetCopy(input: {
  worldName: string;
  worldSlug: string;
  playthrough: string;
  path: string;
  sheet: SheetView;
  locked: readonly string[];
  effects: SheetEffects | null;
  inventory: SheetInventory | null;
  abilities: SheetAbilities | null;
  tabs: readonly CustomTab[];
  /** Las páginas que se pudieron leer, por id: las notas, las de los objetos y habilidades y las de las pestañas. */
  pages: ReadonlyMap<string, CopySourceBlock[]>;
  portrait: string | null;
}): SheetCopy {
  const { sheet, inventory } = input;
  // A su dueño no le llega nada oculto; por las dudas, acá tampoco pasa
  const fields = sheet.fields.filter((field) => !field.isHidden);
  const items = inventory?.items ?? [];
  // Un compañero recibe un resumen sin costos ni usos; el dueño, la habilidad entera
  const abilities = ((input.abilities?.abilities ?? []) as SheetAbility[]).filter(
    (ability) => !ability.isHidden,
  );
  const targets = new Set(effectTargets(fields).map((target) => target.key));
  const effects: SheetEffects = input.effects ?? {
    recipe: defaultEffectRecipe(),
    ownRecipe: false,
    lines: [],
    temps: [],
  };
  const { variables } = resolveSheetEffects(fields, input.locked, effects, items, abilities);
  const page = (id: string | null) =>
    ownBlocks((id ? input.pages.get(id) : undefined) ?? [], { variables });
  const slotLabels = new Map(
    fields.filter((field) => field.kind === "slot").map((field) => [field.key, field.label]),
  );
  const moduleIds = new Set(sheet.modules.map((module) => module.id));

  const tabBlock = (block: CustomTab["blocks"][number]): SheetCopyTabBlock[] => {
    const { title } = block;
    switch (block.type) {
      case "page":
        return [{ kind: "page", title, blocks: page(block.pageId) }];
      case "abilities":
        return [{ kind: "abilities", title, category: block.category }];
      case "objects":
        return [{ kind: "objects", title, itemType: block.itemType }];
      // Un módulo que no ve es igual que uno que no eligió: no aparece
      case "module":
        return block.moduleId && moduleIds.has(block.moduleId)
          ? [{ kind: "module", title, moduleId: block.moduleId }]
          : [];
      case "text":
        return [{ kind: "text", title, text: withoutLinkMarks(block.text) }];
      case "checklist":
        return [
          {
            kind: "checklist",
            title,
            items: block.items.map(({ text, done }) => ({ text: withoutLinkMarks(text), done })),
          },
        ];
      case "counters":
        return [
          {
            kind: "counters",
            title,
            items: block.items.map(({ label, value }) => ({ label, value })),
          },
        ];
    }
  };

  return {
    id: sheet.id,
    worldName: input.worldName,
    worldSlug: input.worldSlug,
    name: sheet.character.name,
    playthrough: input.playthrough,
    path: input.path,
    portrait: input.portrait,
    modules: sheet.modules.map((module) => ({
      id: module.id,
      label: module.label,
      group: module.group,
      fields: fields
        .filter((field) => field.moduleId === module.id)
        .map((field) => ({
          key: field.key,
          label: field.label,
          kind: field.kind,
          ...(field.config.unit ? { unit: field.config.unit } : {}),
          value: field.value,
          formula: field.formula,
        })),
    })),
    locked: [...input.locked],
    effects: {
      steps: effects.recipe.steps,
      lines: liveEffectLines(effects, { fields, items, abilities })
        .filter((line) => line.active && targets.has(line.target))
        .map(({ target, step, value }) => ({ target, step, value })),
    },
    temps: effects.temps.filter((temp) => temp.isActive).map((temp) => temp.name),
    items: items.map((item) => ({
      name: item.name,
      equipped: item.equipped,
      quantity: item.quantity,
      uses: item.uses,
      types: item.types,
      typeLabels: typeLabels(item, inventory?.options.graded),
      rarity: item.rarity,
      slot: item.slotKey ? (slotLabels.get(item.slotKey) ?? null) : null,
      description: withoutLinkMarks(item.description),
      notes: page(item.pageId),
    })),
    categories: [
      ...new Set([
        ...(input.abilities?.categories ?? []),
        ...(input.abilities?.extraCategories ?? []),
      ]),
    ],
    abilities: abilities.map((ability) => ({
      name: ability.name,
      category: ability.category,
      level: ability.level,
      range: ability.rangeText,
      uses:
        ability.usesMax === null
          ? null
          : { current: ability.usesCurrent ?? ability.usesMax, max: ability.usesMax },
      active: ability.isActive,
      // Un costo que apunta a algo que no ve no dice a qué: se omite
      costs: costSummary(
        ability.costs.filter((cost) => !costText(cost, { fields, items }).broken),
        { fields, items },
      ),
      description: withoutLinkMarks(ability.description),
      notes: page(ability.pageId),
    })),
    tabs: input.tabs.map((tab) => ({ name: tab.name, blocks: tab.blocks.flatMap(tabBlock) })),
    notes: page(sheet.pageId),
  };
}

/** Las páginas que hacen falta para la copia de una ficha. */
export function sheetCopyPages(input: {
  sheet: SheetView;
  inventory: SheetInventory | null;
  abilities: SheetAbilities | null;
  tabPageIds: readonly string[];
}): string[] {
  const own = [
    ...(input.inventory?.items ?? []),
    ...((input.abilities?.abilities ?? []) as SheetAbility[]).filter((one) => !one.isHidden),
  ];
  return [
    ...new Set([
      input.sheet.pageId,
      ...input.tabPageIds,
      ...own.flatMap((one) => (one.pageId ? [one.pageId] : [])),
    ]),
  ];
}
