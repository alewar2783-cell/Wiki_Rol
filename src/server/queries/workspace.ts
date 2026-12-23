import "server-only";
import { es } from "@/i18n/es";
import { extractFolder, extractNodes } from "@/lib/panels/diaries";
import { pageHref } from "@/lib/page-path";
import type { Card, CardGroup, Section } from "@/lib/panels/cards";
import { type PlaythroughScope, playthroughInScope } from "@/lib/scope/playthrough-scope";
import { sheetPath } from "@/lib/sheet-path";
import { listPlayerDungeons } from "@/server/queries/dungeon-player";
import { listDungeons } from "@/server/queries/dungeons";
import { getMapList } from "@/server/queries/maps";
import type { TreeNode } from "@/server/queries/pages";
import { type GmRequest, getGmRequests } from "@/server/queries/requests";
import type { WorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

// Las tarjetas del marco: todo lo que la persona puede abrir en un panel, con su título. Sale de las mismas consultas que
// las pantallas (la base filtra); en «Ver como…» se recorta a lo que ve ese personaje. Si algo falla, falta en la lista: no
// se rompe ninguna página del mundo.

const text = es.panels;
const ANSWERED_SHOWN = 12;

type SheetRow = {
  id: string;
  participationId: string;
  pageId: string | null;
  character: string;
  playthrough: string;
  playthroughId: string | null;
};

async function listSheets(worldId: string): Promise<SheetRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("character_sheets")
    .select(
      "id, participations!character_sheets_participation_id_world_id_fkey ( id, sheet_page_id, playthroughs ( id, name ), characters ( name ) )",
    )
    .eq("world_id", worldId)
    .eq("kind", "character");
  return (data ?? [])
    .flatMap((row) =>
      row.participations
        ? [
            {
              id: row.id,
              participationId: row.participations.id,
              pageId: row.participations.sheet_page_id,
              character: row.participations.characters?.name ?? "—",
              playthrough: row.participations.playthroughs?.name ?? "—",
              playthroughId: row.participations.playthroughs?.id ?? null,
            },
          ]
        : [],
    )
    .sort(
      (a, b) =>
        a.playthrough.localeCompare(b.playthrough, "es") ||
        a.character.localeCompare(b.character, "es"),
    );
}

/** Las páginas del árbol, en orden, con su carpeta como línea chica. */
function pageCards(worldSlug: string, nodes: TreeNode[], path: string): Card[] {
  return nodes.flatMap((node) => [
    {
      href: pageHref(worldSlug, node.id, node.title),
      id: node.id,
      title: node.title,
      kind: node.ownCollectionId ? "collection" : node.kind === "folder" ? "folder" : "page",
      ...(path ? { note: path } : {}),
      icon: node.icon,
      visibility: node.visibility,
      unknown: !node.knownByActive,
    } satisfies Card,
    ...pageCards(worldSlug, node.children, path ? `${path} / ${node.title}` : node.title),
  ]);
}

/**
 * Lo de Personajes no va en la Wiki: la carpeta «Diarios», las fichas de personaje y lo que cuelga de ellas (por ejemplo
 * las páginas «Original de Notion»). La base ya filtró qué ve cada persona (vienen dentro del árbol), así que acá solo se
 * reubican: `diaries` (la carpeta de diarios) y `apart` (fichas con todo lo suyo, para poder abrirlas desde Personajes).
 */
export async function splitDiaries(
  worldId: string,
  tree: TreeNode[],
): Promise<{ tree: TreeNode[]; diaries: TreeNode[]; apart: TreeNode[] }> {
  const supabase = await createSupabaseServerClient();
  const [{ data }, { data: folders }, sheets] = await Promise.all([
    supabase.from("worlds").select("journals_folder_id").eq("id", worldId).maybeSingle(),
    supabase.from("playthroughs").select("sheets_folder_id").eq("world_id", worldId),
    listSheets(worldId).catch((): SheetRow[] => []),
  ]);
  const { tree: rest, entries } = extractFolder(tree, data?.journals_folder_id ?? null);
  const ids = new Set<string>();
  for (const sheet of sheets) if (sheet.pageId) ids.add(sheet.pageId);
  for (const row of folders ?? []) if (row.sheets_folder_id) ids.add(row.sheets_folder_id);
  const { tree: wiki, removed } = extractNodes(rest, ids, (node) => node.kind === "folder");
  return { tree: wiki, diaries: entries, apart: removed };
}

export async function getWorkspaceCards({
  world,
  viewAs,
  scope = null,
  tree,
  diaries = [],
  apart = [],
  hasSimulator,
  hasCombat,
}: {
  world: WorldContext;
  viewAs: { id: string } | null;
  /** Filtro de vista por partida (solo GM): las fichas de otras partidas no entran en las listas. */
  scope?: PlaythroughScope | null;
  tree: TreeNode[];
  diaries?: TreeNode[];
  apart?: TreeNode[];
  hasSimulator: boolean;
  /** Combate en vivo: el sistema del mundo es Rolleandou. */
  hasCombat: boolean;
}): Promise<{ cards: Card[]; sections: Section[] }> {
  const root = `/w/${world.slug}`;
  const editing = world.myRole === "gm" && !viewAs;
  const [allSheets, maps, dungeons, requests] = await Promise.all([
    listSheets(world.id).catch((): SheetRow[] => []),
    getMapList(world.id).catch(() => []),
    editing
      ? listDungeons(world.id).catch(() => [])
      : listPlayerDungeons(world).then(
          (result) => (result.status === "ok" ? result.data : []),
          () => [],
        ),
    editing ? getGmRequests(world.id).catch((): GmRequest[] => []) : Promise.resolve([]),
  ]);

  const pages = pageCards(world.slug, tree, "");
  // Los diarios son páginas (se abren como cualquier otra), pero se listan en Personajes y no en la Wiki
  const diaryCards = pageCards(world.slug, diaries, "").map((card): Card => ({
    ...card,
    kind: "journal",
    apart: true,
  }));
  const apartCards = pageCards(world.slug, apart, "").map((card): Card => ({
    ...card,
    apart: true,
  }));
  const seen = new Set([...pages, ...diaryCards, ...apartCards].map((card) => card.id));
  const sheets = (
    viewAs
      ? allSheets.filter((sheet) => sheet.pageId !== null && seen.has(sheet.pageId))
      : allSheets
  ).filter((sheet) => !sheet.playthroughId || playthroughInScope(scope, sheet.playthroughId));
  const sheetCard = (sheet: SheetRow): Card => ({
    href: sheetPath(world.slug, sheet.id),
    title: sheet.character,
    kind: "sheet",
    note: sheet.playthrough,
    ...(editing && sheet.pageId ? { pageId: sheet.pageId } : {}),
  });
  // «Ver como…»: la lista de mapas llega con los permisos del GM, así que no se muestra mapa por
  // mapa (solo el acceso a «Mapas», que ya filtra la base): así no asoma nada que el jugador no vea
  const mapCards = (viewAs ? [] : maps).map((map): Card => ({
    href: `${root}/mapas/${map.id}`,
    title: map.name,
    kind: "map",
  }));
  const dungeonCards = dungeons.map((dungeon): Card => ({
    href: `${root}/mazmorras/${dungeon.id}`,
    title: dungeon.name,
    kind: "dungeon",
  }));
  const tool = (path: string, kind: Card["kind"], title: string): Card => ({
    href: `${root}/${path}`,
    title,
    kind,
    tool: true,
  });

  const catalog = tool("catalogo", "catalog", es.nav.catalog);
  const allMaps = tool("mapas", "maps", es.nav.maps);
  const quests = tool("misiones", "quests", es.nav.quests);
  const time = [
    tool("calendario", "calendar", es.nav.calendar),
    tool("linea", "timeline", es.nav.timeline),
  ];
  const allDungeons = tool("mazmorras", "dungeons", es.nav.dungeons);
  const inbox = tool("solicitudes", "requests", es.nav.requests);
  const graph = tool("grafo", "graph", text.graph);
  // Las pantallas de los apartados
  const people = tool("personajes", "people", text.sections.people);
  const worldHome = tool("mundo", "world", text.sections.world);
  const wikiHome = tool("wiki", "wiki", es.wikiHome.card);
  const combat = tool("combate", "combat", es.nav.liveCombat);
  const roulette = tool("ruleta", "roulette", es.nav.roulette);
  const group = (title: string, cards: (Card | false)[]): CardGroup => ({
    title,
    cards: cards.filter((card) => card !== false),
  });

  if (editing) {
    const bestiary = tool("bestiario", "bestiary", es.nav.bestiary);
    const music = tool("musica", "music", es.nav.music);
    const simulator = tool("simulador", "simulator", es.nav.simulator);
    const allSheetsCard = tool("fichas", "sheets", es.nav.sheets);
    const requestCard = (request: GmRequest): Card => ({
      href: `${root}/solicitudes/${request.id}`,
      title: request.page.title,
      kind: "request",
      note: request.participationLabel,
      tool: true,
    });
    const pending = requests.filter((request) => request.status === "pending");
    const answered = requests.filter((request) => request.status !== "pending");
    const byPlaythrough = Map.groupBy(sheets, (sheet) => sheet.playthrough);
    const currentName = world.currentPlaythrough?.name ?? null;
    const calendarsCard = tool("ajustes/calendarios", "calendars", text.kinds.calendars);
    const admin = [
      tool("ajustes", "settings", es.nav.settings),
      calendarsCard,
      tool("papelera", "trash", es.pages.trashTitle),
      tool("auditoria", "audit", es.audit.title),
    ];
    return {
      cards: [
        ...pages,
        ...diaryCards,
        ...apartCards,
        ...apartCards,
        ...sheets.map(sheetCard),
        ...mapCards,
        ...dungeonCards,
        graph,
        wikiHome,
        people,
        worldHome,
        allMaps,
        quests,
        ...time,
        allDungeons,
        ...(hasCombat ? [combat] : []),
        ...(hasSimulator ? [simulator] : []),
        music,
        roulette,
        bestiary,
        allSheetsCard,
        catalog,
        inbox,
        ...requests.map(requestCard),
        ...admin,
      ],
      sections: [
        { id: "wiki", title: text.sections.wiki, groups: [] },
        {
          id: "people",
          title: text.sections.people,
          groups: [
            // Primero, a mano: los personajes de la partida elegida
            ...(currentName && byPlaythrough.has(currentName)
              ? [
                  group(
                    currentName,
                    (byPlaythrough.get(currentName) ?? []).map((sheet) => ({
                      ...sheetCard(sheet),
                      note: undefined,
                    })),
                  ),
                ]
              : []),
            group(text.groups.reference, [catalog]),
            // «Fichas» es una carpeta: el listado, y las fichas de las demás partidas
            {
              ...group(text.groups.sheets, [
                allSheetsCard,
                ...sheets.filter((sheet) => sheet.playthrough !== currentName).map(sheetCard),
              ]),
              folder: true,
            },
            { ...group(text.groups.diaries, diaryCards), folder: true },
          ],
        },
        {
          id: "world",
          title: text.sections.world,
          groups: [
            group(text.groups.quests, [quests]),
            group(text.groups.time, [...time, calendarsCard]),
            group(text.groups.creatures, [bestiary]),
            // mockup v3: los mapas van al final
            group(text.groups.maps, [...mapCards, allMaps]),
          ],
        },
        {
          id: "dungeons",
          title: text.sections.dungeons,
          groups: [
            group(text.groups.dungeons, [...dungeonCards, allDungeons]),
            group(text.groups.tools, [
              hasCombat && combat,
              hasSimulator && simulator,
              music,
              roulette,
            ]),
          ],
        },
        {
          id: "requests",
          title: text.sections.requests,
          count: pending.length,
          groups: [
            group(text.groups.pending, pending.map(requestCard)),
            group(text.groups.answered, [
              ...answered.slice(0, ANSWERED_SHOWN).map(requestCard),
              inbox,
            ]),
          ],
        },
      ],
    };
  }

  // Jugador (o el GM «viendo como» uno)
  const mine = new Set(world.myParticipations.map((one) => one.id));
  if (viewAs) mine.add(viewAs.id);
  const active = world.myParticipations.find((one) => one.id === world.activeParticipationId);
  const journal: Card | null = viewAs
    ? null
    : {
        href: active?.journalPageId ? pageHref(world.slug, active.journalPageId) : `${root}/diario`,
        title: es.journals.myJournal,
        kind: "journal",
        tool: true,
      };
  return {
    cards: [
      ...pages,
      ...diaryCards,
      ...sheets.map(sheetCard),
      ...mapCards,
      ...dungeonCards,
      graph,
      wikiHome,
      people,
      worldHome,
      allMaps,
      quests,
      ...time,
      ...(hasCombat ? [combat] : []),
      roulette,
      ...(dungeonCards.length > 0 ? [allDungeons] : []),
      catalog,
      inbox,
      ...(journal ? [journal] : []),
    ],
    sections: [
      { id: "wiki", title: text.sections.wiki, groups: [] },
      {
        id: "people",
        title: text.sections.people,
        groups: [
          group(text.groups.mine, [
            ...sheets.filter((sheet) => mine.has(sheet.participationId)).map(sheetCard),
            journal ?? false,
          ]),
          group(
            text.groups.party,
            sheets.filter((sheet) => !mine.has(sheet.participationId)).map(sheetCard),
          ),
          group(text.groups.reference, [catalog]),
          { ...group(text.groups.diaries, diaryCards), folder: true },
        ],
      },
      {
        id: "world",
        title: text.sections.world,
        groups: [
          group(text.groups.combat, [hasCombat && combat, roulette]),
          group(text.groups.quests, [quests, inbox]),
          group(text.groups.time, time),
          group(text.groups.maps, [...mapCards, allMaps]),
        ],
      },
      // Solo si la base le mostró alguna: sin mazmorras visibles, ni el apartado aparece
      ...(dungeonCards.length > 0
        ? [
            {
              id: "dungeons" as const,
              title: text.sections.dungeons,
              groups: [group(text.groups.dungeons, [...dungeonCards, allDungeons])],
            },
          ]
        : []),
    ],
  };
}
