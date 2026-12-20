import { z } from "zod";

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

export const customBlockSchema = z.discriminatedUnion("type", [
  z.object({ id, type: z.literal("text"), title, text: z.string().max(5000) }),
  z.object({ id, type: z.literal("checklist"), title, items: z.array(row).max(MAX_ROWS) }),
  z.object({ id, type: z.literal("counters"), title, items: z.array(counter).max(MAX_ROWS) }),
]);
export type CustomBlock = z.infer<typeof customBlockSchema>;
export type CustomBlockType = CustomBlock["type"];
export const customBlockTypes = ["text", "checklist", "counters"] as const;

export const customTabSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(40),
  blocks: z.array(customBlockSchema).max(MAX_BLOCKS),
});
export type CustomTab = z.infer<typeof customTabSchema>;

export const customTabsSchema = z.array(customTabSchema).max(MAX_TABS);

/** Lo que vino de la base: lo que no cumple la forma se descarta, no rompe la ficha. */
export function readCustomTabs(raw: unknown): CustomTab[] {
  const parsed = customTabsSchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((one) => {
    const tab = customTabSchema.safeParse(one);
    return tab.success ? [tab.data] : [];
  });
}

export function emptyBlock(type: CustomBlockType, blockId: string): CustomBlock {
  if (type === "text") return { id: blockId, type, title: "", text: "" };
  return { id: blockId, type, title: "", items: [] };
}

export function addTab(tabs: CustomTab[], tabId: string, name: string): CustomTab[] {
  const clean = name.trim().slice(0, 40);
  if (!clean || tabs.length >= MAX_TABS) return tabs;
  return [...tabs, { id: tabId, name: clean, blocks: [] }];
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
