import { z } from "zod";
import { orderBy } from "./arrangement";

// Las pestañas propias de una ficha: cada jugador arma las suyas con bloques («Invocaciones»,
// «Contactos»…). Es todo del jugador: lo guarda en su ficha y solo lo ven él y el GM. Estas
// funciones son puras: devuelven la lista nueva y no tocan la vieja.

export const MAX_TABS = 12;
export const MAX_BLOCKS = 30;
export const MAX_ROWS = 100;

const id = z.string().min(1).max(40);
const title = z.string().trim().max(80);
const row = z.object({ id, text: z.string().max(300), done: z.boolean().default(false) });
const counter = z.object({ id, label: z.string().max(80), value: z.number().min(-1e9).max(1e9) });

export const MAX_STAGES = 12;
export const MAX_STAGE_STATS = 12;
export const MAX_STAGE_ABILITIES = 15;
const stage = z.object({
  id,
  name: z.string().max(80).default(""),
  /** Qué forma tiene en esa etapa («cría», «adulta»…). */
  form: z.string().max(80).default(""),
  price: z.string().max(40).default(""),
  stats: z
    .array(z.object({ id, label: z.string().max(20), value: z.string().max(40) }))
    .max(MAX_STAGE_STATS)
    .default([]),
  abilities: z
    .array(
      z.object({
        id,
        name: z.string().max(120),
        text: z.string().max(1000),
        passive: z.boolean().default(false),
      }),
    )
    .max(MAX_STAGE_ABILITIES)
    .default([]),
});
export type Stage = z.infer<typeof stage>;

export const customBlockSchema = z.discriminatedUnion("type", [
  // Una página de verdad de la wiki; nula mientras no se creó
  z.object({ id, type: z.literal("page"), title, pageId: z.uuid().nullable().default(null) }),
  // Las habilidades de una categoría de la ficha; nula = todas
  z.object({
    id,
    type: z.literal("abilities"),
    title,
    category: z.string().max(200).nullable().default(null),
  }),
  // Los objetos de un tipo; nulo = todos
  z.object({
    id,
    type: z.literal("objects"),
    title,
    itemType: z.string().max(80).nullable().default(null),
  }),
  // Un módulo de la ficha (Recursos, Atributos…); nulo mientras no se eligió
  z.object({ id, type: z.literal("module"), title, moduleId: z.uuid().nullable().default(null) }),
  z.object({ id, type: z.literal("text"), title, text: z.string().max(5000) }),
  z.object({ id, type: z.literal("checklist"), title, items: z.array(row).max(MAX_ROWS) }),
  z.object({ id, type: z.literal("counters"), title, items: z.array(counter).max(MAX_ROWS) }),
  // Una invocación que crece: cómo es y qué hace en cada etapa
  z.object({
    id,
    type: z.literal("stages"),
    title,
    text: z.string().max(1000).default(""),
    /** La etapa en la que está hoy; nula o de una que ya no existe = la primera. */
    current: id.nullable().default(null),
    stages: z.array(stage).max(MAX_STAGES),
  }),
]);
export type CustomBlock = z.infer<typeof customBlockSchema>;
export type StagesBlock = Extract<CustomBlock, { type: "stages" }>;
export type CustomBlockType = CustomBlock["type"];
export const customBlockTypes = [
  "page",
  "abilities",
  "objects",
  "module",
  "text",
  "checklist",
  "counters",
  "stages",
] as const;

export const customTabSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(40),
  blocks: z.array(customBlockSchema).max(MAX_BLOCKS),
});
export type CustomTab = z.infer<typeof customTabSchema>;

export const customTabsSchema = z.array(customTabSchema).max(MAX_TABS);

const looseTabSchema = customTabSchema.extend({ blocks: z.array(z.unknown()) });

/**
 * Lo que vino de la base: lo que no cumple la forma se descarta, no rompe la ficha. Un bloque que
 * no se entiende (de una versión más nueva) se saltea solo él, no toda su pestaña.
 */
export function readCustomTabs(raw: unknown): CustomTab[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_TABS).flatMap((one) => {
    const tab = looseTabSchema.safeParse(one);
    if (!tab.success) return [];
    const blocks = tab.data.blocks.flatMap((block) => {
      const parsed = customBlockSchema.safeParse(block);
      return parsed.success ? [parsed.data] : [];
    });
    return [{ ...tab.data, blocks: blocks.slice(0, MAX_BLOCKS) }];
  });
}

export function emptyStage(stageId: string): Stage {
  return { id: stageId, name: "", form: "", price: "", stats: [], abilities: [] };
}

/** El lugar de la etapa actual en la lista. */
export function currentStageIndex(block: StagesBlock): number {
  return Math.max(
    0,
    block.stages.findIndex((one) => one.id === block.current),
  );
}

/** Lo que sabe hacer en una etapa: lo de esa y, aparte, lo que conserva de las anteriores. */
export function stageAbilities(block: StagesBlock, index: number) {
  return {
    own: block.stages[index]?.abilities ?? [],
    kept: block.stages
      .slice(0, index)
      .flatMap((one, from) => one.abilities.map((ability) => ({ from, ability }))),
  };
}

export function emptyBlock(type: CustomBlockType, blockId: string): CustomBlock {
  if (type === "page") return { id: blockId, type, title: "", pageId: null };
  if (type === "abilities") return { id: blockId, type, title: "", category: null };
  if (type === "objects") return { id: blockId, type, title: "", itemType: null };
  if (type === "module") return { id: blockId, type, title: "", moduleId: null };
  if (type === "text") return { id: blockId, type, title: "", text: "" };
  if (type === "stages") {
    return {
      id: blockId,
      type,
      title: "",
      text: "",
      current: null,
      stages: [emptyStage(`${blockId}-1`)],
    };
  }
  return { id: blockId, type, title: "", items: [] };
}

/** Una pestaña nueva arranca con una página, lista para escribir. */
export function addTab(
  tabs: CustomTab[],
  tabId: string,
  name: string,
  pageBlockId: string,
): CustomTab[] {
  const clean = name.trim().slice(0, 40);
  if (!clean || tabs.length >= MAX_TABS) return tabs;
  return [...tabs, { id: tabId, name: clean, blocks: [emptyBlock("page", pageBlockId)] }];
}

/** Las páginas que usa una pestaña (o un solo bloque de ella). */
export function pageIdsOf(blocks: readonly CustomBlock[]): string[] {
  return blocks.flatMap((block) => (block.type === "page" && block.pageId ? [block.pageId] : []));
}

export function renameTab(tabs: CustomTab[], tabId: string, name: string): CustomTab[] {
  const clean = name.trim().slice(0, 40);
  if (!clean) return tabs;
  return tabs.map((tab) => (tab.id === tabId ? { ...tab, name: clean } : tab));
}

export function removeTab(tabs: CustomTab[], tabId: string): CustomTab[] {
  return tabs.filter((tab) => tab.id !== tabId);
}

function editBlocks(
  tabs: CustomTab[],
  tabId: string,
  change: (blocks: CustomBlock[]) => CustomBlock[],
): CustomTab[] {
  return tabs.map((tab) => (tab.id === tabId ? { ...tab, blocks: change(tab.blocks) } : tab));
}

export function addBlock(tabs: CustomTab[], tabId: string, block: CustomBlock): CustomTab[] {
  return editBlocks(tabs, tabId, (blocks) =>
    blocks.length >= MAX_BLOCKS ? blocks : [...blocks, block],
  );
}

export function updateBlock(tabs: CustomTab[], tabId: string, block: CustomBlock): CustomTab[] {
  return editBlocks(tabs, tabId, (blocks) =>
    blocks.map((one) => (one.id === block.id ? block : one)),
  );
}

export function removeBlock(tabs: CustomTab[], tabId: string, blockId: string): CustomTab[] {
  return editBlocks(tabs, tabId, (blocks) => blocks.filter((one) => one.id !== blockId));
}

/** Sube (-1) o baja (+1) un bloque una posición; en el borde no hace nada. */
/** Los bloques en el orden de `ids`; lo que no esté ahí se queda donde estaba. */
export function orderBlocks(tabs: CustomTab[], tabId: string, ids: string[]): CustomTab[] {
  return editBlocks(tabs, tabId, (blocks) => orderBy(blocks, ids));
}

export function moveBlock(
  tabs: CustomTab[],
  tabId: string,
  blockId: string,
  direction: -1 | 1,
): CustomTab[] {
  return editBlocks(tabs, tabId, (blocks) => {
    const from = blocks.findIndex((one) => one.id === blockId);
    const to = from + direction;
    const moving = blocks[from];
    if (from < 0 || to < 0 || to >= blocks.length || !moving) return blocks;
    const next = [...blocks];
    next.splice(from, 1);
    next.splice(to, 0, moving);
    return next;
  });
}
