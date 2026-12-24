import "server-only";
import { createHash } from "node:crypto";
import { pageAddressHref, pageHref } from "@/lib/page-path";
import type { JournalCopy, OwnAnswer, SheetCopy } from "@/lib/offline/own-copy";
import { OWN_FORMAT } from "@/lib/offline/policy";
import { usesFormulas } from "@/lib/offline/reading-copy";
import { buildSheetCopy, ownBlocks, sheetCopyPages } from "@/lib/offline/sheet-copy";
import { sheetPath } from "@/lib/sheet-path";
import type { SheetAbilities } from "@/lib/sheets/abilities";
import { pageIdsOf, readCustomTabs } from "@/lib/sheets/custom-tabs";
import type { SheetEffects } from "@/lib/sheets/effects";
import type { SheetInventory } from "@/lib/sheets/inventory";
import { getPageAddress, getSheetAddress } from "@/server/queries/addresses";
import { getLockedVariables, getPageBlocks } from "@/server/queries/blocks";
import { getNotebook } from "@/server/queries/journals";
import { mapLimited, playerWorlds, type World } from "@/server/queries/offline";
import { getSheet } from "@/server/queries/sheets";
import { readOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";

// Mi ficha y mi diario para usar sin internet (T6a, NFR-04c). Con la sesión de quien pregunta y solo de sus personajes, en los
// mundos donde es jugador: quien es GM de un mundo no guarda nada de ahí. Si una lectura falla, lanza: una ficha a medias
// pisaría la copia buena.

type Mine = {
  participationId: string;
  name: string;
  playthrough: string;
  world: World;
  sheetId: string | null;
  journalId: string | null;
};

/** Los personajes de esta persona, en los mundos donde juega. */
async function myCharacters(account: string): Promise<Mine[]> {
  const worlds = await playerWorlds(account);
  if (worlds.size === 0) return [];
  const supabase = await createSupabaseServerClient();
  const rows = await readOrThrow(
    supabase
      .from("participations")
      .select(
        "id, world_id, character_sheets!character_sheets_participation_id_world_id_fkey(id), journal:pages!participations_journal_page_id_fkey(id), characters!inner(name, player_user_id), playthroughs(name)",
      )
      .in("world_id", [...worlds.keys()])
      .eq("characters.player_user_id", account)
      .order("id"),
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

async function sheetCopy(sheetId: string, mine: Mine): Promise<SheetCopy | null> {
  const supabase = await createSupabaseServerClient();
  const of = { p_sheet_id: sheetId };
  const sheet = await getSheet(sheetId);
  if (!sheet || sheet.viewer !== "owner" || sheet.kind !== "character") return null;
  const [locked, effects, inventory, abilities, tabs, tabPages, address] = await Promise.all([
    readOrThrow(supabase.rpc("get_sheet_locked_variables", of), "offline.ficha.ocultas"),
    readOrThrow(supabase.rpc("get_sheet_effects", of), "offline.ficha.efectos"),
    readOrThrow(supabase.rpc("get_sheet_items", of), "offline.ficha.objetos"),
    readOrThrow(supabase.rpc("get_sheet_abilities", of), "offline.ficha.habilidades"),
    readOrThrow(supabase.rpc("get_sheet_tabs", of), "offline.ficha.pestanas"),
    readOrThrow(supabase.rpc("get_sheet_tab_page_ids", of), "offline.ficha.paginas"),
    getSheetAddress(sheetId),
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
    tabPageIds: customTabs.flatMap((tab) => pageIdsOf(tab.blocks)).filter((id) => ownPages.has(id)),
  });
  const pages = await mapLimited(pageIds, async (id) => [id, await getPageBlocks(id)] as const);
  return buildSheetCopy({
    ...parts,
    worldName: mine.world.name,
    worldSlug: mine.world.slug,
    playthrough: mine.playthrough,
    participation: mine.participationId,
    path: sheetPath(mine.world.slug, address ?? sheetId),
    locked: locked ?? [],
    effects: effects as unknown as SheetEffects | null,
    tabs: customTabs,
    pages: new Map(pages),
    portrait: sheet.character.portraitAssetId,
  });
}

/** Las fichas de los personajes de esta persona. */
export async function getMySheets(account: string): Promise<OwnAnswer<SheetCopy>> {
  const copies: SheetCopy[] = [];
  for (const mine of await myCharacters(account)) {
    const copy = mine.sheetId ? await sheetCopy(mine.sheetId, mine) : null;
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
  for (const mine of await myCharacters(account))
    if (mine.journalId) copies.push(await journalCopy(mine.journalId, mine));
  return answer(account, copies);
}
