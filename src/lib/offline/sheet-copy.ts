import { offlineText } from "@/i18n/offline";
import { withoutLinkMarks } from "@/lib/links/text-links";
import { costText, type SheetAbilities, type SheetAbility } from "@/lib/sheets/abilities";
import { type CustomTab, currentStageIndex } from "@/lib/sheets/custom-tabs";
import {
  effectTargets,
  liveEffectLines,
  resolveSheetEffects,
  type SheetEffects,
} from "@/lib/sheets/effects";
import { defaultEffectRecipe } from "@/lib/sheets/effect-steps";
import type { SheetInventory } from "@/lib/sheets/inventory";
import type { SheetView } from "@/lib/sheets/variables";
import type { VariableResult } from "@/engines/formula/variables";
import type { CopyLook, SheetCopy, SheetCopyTabBlock } from "./own-copy";
import { buildCopyContent, type CopyBlock, type CopySourceBlock } from "./reading-copy";

// La copia de mi ficha (T6a, NFR-04c). Función pura: recibe lo que la base ya filtró para su dueño y pasa SOLO lo que hace
// falta para leerla y cambiarla (T6c). Al GM (`gm`) le llega entera, con una marca en el nombre de lo que el jugador no ve.
// Lo que no está escrito acá no viaja: ni la papelera, ni envíos, ni compañeros, ni qué
// efecto está oculto.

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
    editable,
  }).blocks;
}

export function buildSheetCopy(input: {
  /** La guarda el GM del mundo: solo para leer, con lo oculto. */
  gm?: boolean;
  worldName: string;
  worldSlug: string;
  playthrough: string;
  participation: string;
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
  cover: string | null;
  /** La imagen de cada habilidad y objeto que tiene una, por su id. */
  images: Readonly<Record<string, string>>;
  look: CopyLook;
}): SheetCopy {
  const { sheet, inventory } = input;
  // A su dueño no le llega nada oculto; por las dudas, acá tampoco pasa
  const gm = input.gm === true;
  const shown = (one: { isHidden: boolean }) => gm || !one.isHidden;
  const named = (name: string, hidden: boolean) =>
    hidden ? `${name} (${offlineText.copy.hidden})` : name;
  const fields = sheet.fields.filter(shown);
  const items = inventory?.items ?? [];
  // Un compañero recibe un resumen sin costos ni usos; el dueño, la habilidad entera
  const abilities = ((input.abilities?.abilities ?? []) as SheetAbility[]).filter(shown);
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
  const image = (id: string) => (input.images[id] ? { image: input.images[id] } : {});
  const slots = new Set(fields.filter((field) => field.kind === "slot").map((field) => field.key));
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
      case "stages": {
        const current = currentStageIndex(block);
        return [
          {
            kind: "stages",
            title,
            text: withoutLinkMarks(block.text),
            stages: block.stages.map(({ name, form, price, stats, abilities }, index) => ({
              name,
              current: index === current,
              form,
              price,
              stats: stats.map(({ label, value }) => ({ label, value })),
              abilities: abilities.map((ability) => ({
                name: ability.name,
                text: withoutLinkMarks(ability.text),
                passive: ability.passive,
              })),
            })),
          },
        ];
      }
    }
  };

  return {
    id: sheet.id,
    worldName: input.worldName,
    worldSlug: input.worldSlug,
    name: sheet.character.name,
    playthrough: input.playthrough,
    participation: input.participation,
    ...(gm ? { readOnly: true as const } : {}),
    path: input.path,
    portrait: input.portrait,
    cover: input.cover,
    look: input.look,
    modules: sheet.modules.map((module) => ({
      id: module.id,
      key: module.key,
      label: module.label,
      group: module.group,
      fields: fields
        .filter((field) => field.moduleId === module.id)
        .map((field) => ({
          id: field.id,
          key: field.key,
          label: named(field.label, field.isHidden),
          kind: field.kind,
          ...(field.config.unit ? { unit: field.config.unit } : {}),
          ...(field.config.step ? { step: field.config.step } : {}),
          ...(field.config.coin_value !== undefined ? { coin: true as const } : {}),
          ...(field.config.negative ? { negative: true as const } : {}),
          ...(field.config.display && field.config.display !== "bar"
            ? { display: field.config.display }
            : {}),
          ...(field.kind === "resource" && field.config.color ? { color: field.config.color } : {}),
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
    items: items.map((item) => {
      const description = withoutLinkMarks(item.description);
      // Un espacio que no ve en su ficha (oculto o borrado) no viaja: solo que eso se cambia con internet
      const slot = item.slotKey !== null && slots.has(item.slotKey) ? item.slotKey : null;
      const fixed = [
        ...(description !== item.description ? (["description"] as const) : []),
        ...(slot !== item.slotKey ? (["slot_key"] as const) : []),
      ];
      return {
        id: item.id,
        name: item.name,
        equipped: item.equipped,
        quantity: item.quantity,
        uses: item.uses,
        types: item.types,
        rarity: item.rarity,
        grade: item.grade,
        slot,
        slotCost: item.slotCost,
        description,
        ...(fixed.length > 0 ? { fixed } : {}),
        ...image(item.id),
        notes: page(item.pageId),
      };
    }),
    itemOptions: {
      types: inventory?.options.types ?? [],
      rarities: inventory?.options.rarities ?? [],
      graded: inventory?.options.graded ?? [],
    },
    categories: [
      ...new Set([
        ...(input.abilities?.categories ?? []),
        ...(input.abilities?.extraCategories ?? []),
      ]),
    ],
    abilityPolicy: input.abilities?.policy ?? "warn",
    abilities: abilities.map((ability) => {
      const description = withoutLinkMarks(ability.description);
      // Un costo que apunta a algo que no ve (oculto o borrado) no viaja: solo que eso se cambia con internet
      const costs = ability.costs.filter((cost) => !costText(cost, { fields, items }).broken);
      const fixed = [
        ...(description !== ability.description ? (["description"] as const) : []),
        ...(costs.length !== ability.costs.length ? (["costs"] as const) : []),
      ];
      return {
        id: ability.id,
        name: named(ability.name, ability.isHidden),
        category: ability.category,
        level: ability.level,
        rangeText: ability.rangeText,
        usesMax: ability.usesMax,
        usesCurrent: ability.usesMax === null ? null : (ability.usesCurrent ?? ability.usesMax),
        recovery: ability.recovery,
        isActive: ability.isActive,
        // (siempre en el mismo orden: se comparan como texto)
        costs: costs.map((cost) =>
          cost.kind === "item"
            ? { kind: cost.kind, itemId: cost.itemId, amount: cost.amount }
            : { kind: cost.kind, key: cost.key, amount: cost.amount },
        ),
        ...(ability.useKind !== null ? { leaves: true as const } : {}),
        description,
        ...(fixed.length > 0 ? { fixed } : {}),
        ...image(ability.id),
        notes: page(ability.pageId),
      };
    }),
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
  gm?: boolean;
}): string[] {
  const own = [
    ...(input.inventory?.items ?? []),
    ...((input.abilities?.abilities ?? []) as SheetAbility[]).filter(
      (one) => input.gm || !one.isHidden,
    ),
  ];
  return [
    ...new Set([
      input.sheet.pageId,
      ...input.tabPageIds,
      ...own.flatMap((one) => (one.pageId ? [one.pageId] : [])),
    ]),
  ];
}
