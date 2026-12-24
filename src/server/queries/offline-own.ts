import "server-only";
import { createHash } from "node:crypto";
import { pageAddressHref, pageHref } from "@/lib/page-path";
import { copyLook } from "@/lib/offline/look";
import type { CopyLook, JournalCopy, OwnAnswer, SheetCopy } from "@/lib/offline/own-copy";
import { OWN_FORMAT } from "@/lib/offline/policy";
import { usesFormulas } from "@/lib/offline/reading-copy";
import { buildSheetCopy, ownBlocks, sheetCopyPages } from "@/lib/offline/sheet-copy";
import { sheetPath } from "@/lib/sheet-path";
import type { SheetAbilities } from "@/lib/sheets/abilities";
import { pageIdsOf, readCustomTabs } from "@/lib/sheets/custom-tabs";
import type { SheetEffects } from "@/lib/sheets/effects";
import type { SheetInventory } from "@/lib/sheets/inventory";
import { matchEntityImages, pickSheetImages } from "@/lib/sheets/sheet-images";
import { FACTORY_THEME } from "@/lib/theme/defaults";
import { presetToTheme, THEME_PRESETS } from "@/lib/theme/presets";
import { getPageAddress, getSheetAddress } from "@/server/queries/addresses";
import { getLockedVariables, getPageBlocks } from "@/server/queries/blocks";
import { getNotebook } from "@/server/queries/journals";
import { mapLimited, type MyWorld, myWorlds } from "@/server/queries/offline";
import { getWorldTree, type TreeNode } from "@/server/queries/pages";
import { getCharacterCover, getSubpageImages } from "@/server/queries/sheet-images";
import { getSheet } from "@/server/queries/sheets";
import { getResolvedTheme, getThemePrefs } from "@/server/queries/theme";
import { readOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";

// Mi ficha y mi diario para usar sin internet (T6a, NFR-04c). Con la sesión de quien pregunta: un jugador, lo de sus
// personajes; el GM, las fichas de los personajes de su mundo, solo para leer. Un diario lo guarda nada más que su autor. Si una lectura falla, lanza: una ficha a medias
// pisaría la copia buena.

type Mine = {
  participationId: string;
  name: string;
  playthrough: string;
  campaignId: string | null;
  world: MyWorld;
  sheetId: string | null;
  journalId: string | null;
};

/** Los personajes de esta persona en los mundos donde juega o, con `gm`, todos los de los mundos que dirige. */
async function charactersOf(account: string, gm: boolean): Promise<Mine[]> {
  const all = await myWorlds(account);
  const worlds = new Map([...all].filter(([, world]) => world.gm === gm));
  if (worlds.size === 0) return [];
  const supabase = await createSupabaseServerClient();
  const found = supabase
    .from("participations")
    .select(
      "id, world_id, character_sheets!character_sheets_participation_id_world_id_fkey(id), journal:pages!participations_journal_page_id_fkey(id), characters!inner(name, player_user_id), playthroughs(name, campaign_id)",
    )
    .in("world_id", [...worlds.keys()])
    .order("id");
  const rows = await readOrThrow(
    gm ? found : found.eq("characters.player_user_id", account),
    "offline.mis-personajes",
  );
  return (rows ?? []).flatMap((row) => {
    const world = worlds.get(row.world_id);
    if (!world) return [];
    return [
      {
        participationId: row.id,
        name: row.characters.name,
        playthrough: row.playthroughs?.name ?? "",
        campaignId: row.playthroughs?.campaign_id ?? null,
        world,
        sheetId: row.character_sheets[0]?.id ?? null,
        journalId: row.journal?.id ?? null,
      },
    ];
  });
}

function answer<T>(account: string, copies: T[]): OwnAnswer<T> {
  const version = createHash("sha256")
    .update(`${OWN_FORMAT}:${JSON.stringify(copies)}`)
    .digest("base64url")
    .slice(0, 22);
  return { account, format: OWN_FORMAT, version, copies };
}

type TreeOf = (worldId: string) => Promise<TreeNode[]>;

/** Con qué tema ve esta persona el mundo en esa campaña (como el marco de la web, src/app/w/[worldSlug]/layout.tsx). */
async function lookOf({ world, campaignId }: Mine): Promise<CopyLook> {
  const { useWorldThemes, personalTheme } = await getThemePrefs();
  if (useWorldThemes)
    return copyLook(await getResolvedTheme(world.id, campaignId, { strict: true }));
  const personal = THEME_PRESETS.find((preset) => preset.id === personalTheme);
  return copyLook(personal ? presetToTheme(personal) : FACTORY_THEME);
}

async function sheetCopy(sheetId: string, mine: Mine, treeOf: TreeOf): Promise<SheetCopy | null> {
  const supabase = await createSupabaseServerClient();
  const of = { p_sheet_id: sheetId };
  const sheet = await getSheet(sheetId);
  if (!sheet || sheet.viewer !== (mine.world.gm ? "gm" : "owner") || sheet.kind !== "character")
    return null;
  const [
    locked,
    effects,
    inventory,
    abilities,
    tabs,
    tabPages,
    address,
    look,
    chosenCover,
    subpageImages,
  ] = await Promise.all([
    readOrThrow(supabase.rpc("get_sheet_locked_variables", of), "offline.ficha.ocultas"),
    readOrThrow(supabase.rpc("get_sheet_effects", of), "offline.ficha.efectos"),
    readOrThrow(supabase.rpc("get_sheet_items", of), "offline.ficha.objetos"),
    readOrThrow(supabase.rpc("get_sheet_abilities", of), "offline.ficha.habilidades"),
    readOrThrow(supabase.rpc("get_sheet_tabs", of), "offline.ficha.pestanas"),
    readOrThrow(supabase.rpc("get_sheet_tab_page_ids", of), "offline.ficha.paginas"),
    getSheetAddress(sheetId),
    lookOf(mine),
    getCharacterCover(mine.participationId),
    treeOf(mine.world.id).then((tree) =>
      getSubpageImages(mine.world.id, sheet.pageId, null, { strict: true, tree }),
    ),
  ]);
  const customTabs = readCustomTabs(tabs);
  // El id que está en el bloque lo escribió el jugador: solo vale si es una página viva de esta ficha (como getSheetTabs)
  const ownPages = new Set(tabPages ?? []);
  const parts = {
    sheet,
    inventory: inventory as unknown as SheetInventory | null,
    abilities: abilities as unknown as SheetAbilities | null,
  };
  const pageIds = sheetCopyPages({
    ...parts,
    gm: mine.world.gm,
    tabPageIds: customTabs.flatMap((tab) => pageIdsOf(tab.blocks)).filter((id) => ownPages.has(id)),
  });
  // Las mismas que elige la web: lo importado trae las fotos en las páginas que cuelgan de la ficha
  const picked = pickSheetImages(subpageImages, sheet.character.portraitAssetId, chosenCover);
  const images = matchEntityImages(subpageImages, [
    ...(parts.abilities?.abilities ?? []),
    ...(parts.inventory?.items ?? []),
  ]);
  const pages = await mapLimited(pageIds, async (id) => [id, await getPageBlocks(id)] as const);
  return buildSheetCopy({
    ...parts,
    gm: mine.world.gm,
    worldName: mine.world.name,
    worldSlug: mine.world.slug,
    playthrough: mine.playthrough,
    participation: mine.participationId,
    path: sheetPath(mine.world.slug, address ?? sheetId),
    locked: locked ?? [],
    effects: effects as unknown as SheetEffects | null,
    tabs: customTabs,
    pages: new Map(pages),
    portrait: picked.portraitId,
    cover: picked.coverId,
    images,
    look,
  });
}

/** Las fichas de los personajes de esta persona, y las de los mundos que dirige. */
export async function getMySheets(account: string): Promise<OwnAnswer<SheetCopy>> {
  const copies: SheetCopy[] = [];
  // El árbol de cada mundo se lee una sola vez, aunque el GM guarde todas las fichas
  const trees = new Map<string, Promise<TreeNode[]>>();
  const treeOf: TreeOf = (worldId) => {
    const tree = trees.get(worldId) ?? getWorldTree(worldId);
    trees.set(worldId, tree);
    return tree;
  };
  const all = [...(await charactersOf(account, false)), ...(await charactersOf(account, true))];
  for (const mine of all) {
    const copy = mine.sheetId ? await sheetCopy(mine.sheetId, mine, treeOf) : null;
    if (copy) copies.push(copy);
  }
  return answer(account, copies);
}

async function journalCopy(folderId: string, mine: Mine): Promise<JournalCopy> {
  const [sections, address] = await Promise.all([getNotebook(folderId), getPageAddress(folderId)]);
  const { slug } = mine.world;
  return {
    id: folderId,
    worldName: mine.world.name,
    worldSlug: slug,
    name: mine.name,
    playthrough: mine.playthrough,
    participation: mine.participationId,
    path: address ? pageAddressHref(slug, address) : pageHref(slug, folderId),
    chapters: await mapLimited(sections, async (section) => {
      const blocks = await getPageBlocks(section.id);
      return {
        id: section.id,
        title: section.title,
        createdAt: section.createdAt,
        session: section.sessionTitle,
        shared: (section.sharedWith ?? []).length > 0,
        blocks: ownBlocks(blocks, {
          locked: usesFormulas(blocks) ? await getLockedVariables(section.id) : [],
          editable: true,
        }),
      };
    }),
  };
}

/** Los diarios de los personajes de esta persona (no los que otros le compartieron). */
export async function getMyJournals(account: string): Promise<OwnAnswer<JournalCopy>> {
  const copies: JournalCopy[] = [];
  for (const mine of await charactersOf(account, false))
    if (mine.journalId) copies.push(await journalCopy(mine.journalId, mine));
  return answer(account, copies);
}
