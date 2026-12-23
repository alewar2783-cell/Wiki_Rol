import "server-only";
import { es } from "@/i18n/es";
import { pageHref } from "@/lib/page-path";
import {
  byPlaythrough,
  folderPeople,
  npcFolder,
  type PeopleGroup,
  type Person,
  sheetClass,
  type SheetEntry,
  sheetLife,
} from "@/lib/people/people";
import { sheetPath } from "@/lib/sheet-path";
import { getImageUrls } from "@/server/queries/assets";
import { getWorldTree, type TreeNode } from "@/server/queries/pages";
import { getPlaythroughScope, scopeTree } from "@/server/queries/playthrough-scope";
import { getSheet, getWorldSheetList } from "@/server/queries/sheets";
import { getPageImages } from "@/server/queries/wiki-sections";
import { splitDiaries } from "@/server/queries/workspace";
import type { WorldContext } from "@/server/queries/worlds";

const text = es.people;

/**
 * Los personajes que ve quien mira, ya agrupados. Cada ficha pasa por `get_sheet`, que decide si se ve y con qué campos
 * (también en «Ver como…»): lo que devuelve null no existe para esta pantalla.
 */
export async function getPeople(
  world: WorldContext,
  viewAs: { id: string } | null,
): Promise<{ groups: PeopleGroup[]; npcFolderId: string | null }> {
  const editing = world.myRole === "gm" && !viewAs;
  const [list, fullTree, scope] = await Promise.all([
    getWorldSheetList(world.id),
    getWorldTree(world.id, viewAs?.id),
    getPlaythroughScope(world, viewAs),
  ]);
  const [sheets, wiki] = await Promise.all([
    Promise.all(list.map((one) => getSheet(one.sheetId, viewAs?.id))),
    scopeTree(world.id, fullTree, scope).then((tree) => splitDiaries(world.id, tree)),
  ]);

  const visible = list.flatMap((item, index) => {
    const sheet = sheets[index];
    // Un personaje sin jugador lo está preparando el GM: a un compañero no le llega (en «Ver como…» se lee como GM)
    if (!sheet || (sheet.viewer === "mate" && sheet.character.playerName === null)) return [];
    return [{ item, sheet }];
  });
  const portraits = await getImageUrls(
    visible.flatMap(({ sheet }) => sheet.character.portraitAssetId ?? []),
  );
  const entries = visible.map(({ item, sheet }): SheetEntry => {
    const portrait = sheet.character.portraitAssetId;
    const player = sheet.character.playerName ?? (editing ? es.gmCharacters.noPlayer : null);
    return {
      sheet,
      playthroughId: item.playthroughId,
      playthroughName: item.playthroughName,
      person: {
        id: item.sheetId,
        name: sheet.character.name,
        href: sheetPath(world.slug, item.sheetId),
        note: [player, sheetClass(sheet)].filter(Boolean).join(" · "),
        image: (portrait && portraits[portrait]?.thumbUrl) || null,
        // La barra de vida es de quien lo juega y del GM
        life: sheet.viewer === "mate" ? null : sheetLife(sheet),
        hidden: false,
      },
    };
  });

  const folder = npcFolder(wiki.tree);
  const npcs = folder ? await npcGroup(world.slug, folder, viewAs?.id, editing) : null;
  const groups = editing
    ? byPlaythrough(entries, world.currentPlaythrough?.id ?? null, text.playthrough)
    : playerGroups(entries);
  return {
    groups: npcs ? [...groups, npcs] : groups,
    npcFolderId: folder?.id ?? null,
  };
}

function playerGroups(entries: SheetEntry[]): PeopleGroup[] {
  const mine = entries.filter((one) => one.sheet.viewer === "owner");
  const mates = entries.filter((one) => one.sheet.viewer !== "owner");
  // Con personajes en varias mesas, cada grupo dice de cuál es
  const several = new Set(mates.map((one) => one.playthroughId)).size > 1;
  return [
    ...(mine.length > 0
      ? [
          {
            key: "mine",
            kind: "mine" as const,
            title: text.mine,
            people: mine.map((one) => one.person),
            folders: [],
          },
        ]
      : []),
    ...byPlaythrough(mates, null, (name) => (several ? text.matesOf(name) : text.mates)),
  ];
}

async function npcGroup(
  worldSlug: string,
  folder: TreeNode,
  viewAsId: string | undefined,
  editing: boolean,
): Promise<PeopleGroup | null> {
  const { loose, folders } = folderPeople(folder);
  const all = [...loose, ...folders.flatMap((one) => one.pages)];
  if (all.length === 0) return null;
  const images = await getPageImages(
    all.map((one) => one.id),
    viewAsId,
  );
  const person = (node: TreeNode): Person => ({
    id: node.id,
    name: node.title,
    href: pageHref(worldSlug, node.id, node.title),
    note: "",
    image: images[node.id] ?? null,
    life: null,
    hidden: editing && node.visibility === "gm",
  });
  return {
    key: "npc",
    kind: "npc",
    title: text.npc,
    people: loose.map(person),
    folders: folders.map((one) => ({
      id: one.id,
      title: one.title,
      people: one.pages.map(person),
    })),
  };
}
