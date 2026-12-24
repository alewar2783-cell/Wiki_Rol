import "server-only";
import { createHash } from "node:crypto";
import { chunks } from "@/lib/chunks";
import { type ImageWeight, pageImages, savedWeight } from "@/lib/offline/copy-images";
import { buildCopyContent, type ReadingCopy, usesFormulas } from "@/lib/offline/reading-copy";
import { getLockedVariables, getPageBlocks } from "@/server/queries/blocks";
import { getPageInfobox } from "@/server/queries/infobox";
import { SECTION_BATCH, sizeOf } from "@/lib/offline/policy";
import {
  looseId,
  type OfflineSection,
  offlineSections,
  wholeId,
} from "@/lib/offline/wiki-sections";
import { pageAddressHref, pageHref } from "@/lib/page-path";
import { getPageAddress } from "@/server/queries/addresses";
import { getPageView, getWorldTree, type PageView, type TreeNode } from "@/server/queries/pages";
import { splitDiaries } from "@/server/queries/workspace";
import { readOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";

// La wiki sin internet (T4 y T6a, NFR-04c): la copia de lectura de una página, las secciones que se pueden guardar y si lo
// guardado sigue valiendo. La ficha y el diario propios están en offline-own.ts.
// Todo se lee con la sesión de quien pregunta. Lo que no se puede copiar (oculta, borrada, inexistente, de otro mundo, o una
// ficha, un diario o una carpeta) sale igual: simplemente no está (PERMISSIONS F-20 y F-38). El GM guarda lo que él ve, con una
// marca en lo que no ven todos.

/** Sube cuando cambia la forma de la copia: así las guardadas se vuelven a bajar. */
const FORMAT = "2";

/** Cuántas páginas se arman a la vez al comprobar (cada una son tres lecturas o más). */
const AT_ONCE = 8;

/** Quién pregunta; null si no hay sesión. Si no se pudo averiguar, lanza: no es lo mismo que no tener sesión. */
export async function getOfflineAccount(): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (data.user) return data.user.id;
  const status = error?.status;
  // El servicio de sesiones no contestó o está saturado (0 = sin respuesta): nadie perdió su sesión por esto
  if (
    error &&
    (error.name === "AuthRetryableFetchError" ||
      status === 0 ||
      status === 429 ||
      (status !== undefined && status >= 500))
  ) {
    throw new Error("auth_unavailable");
  }
  return null;
}

export type World = { id: string; name: string; slug: string };

export type MyWorld = World & { gm: boolean };

/** Los mundos de esta persona, y si los dirige. La copia es siempre lo que ve ella, nunca lo de «Ver como…». */
export async function myWorlds(account: string): Promise<Map<string, MyWorld>> {
  const supabase = await createSupabaseServerClient();
  const rows = await readOrThrow(
    supabase.from("world_members").select("role, worlds(id, name, slug)").eq("user_id", account),
    "offline.mundos",
  );
  return new Map(
    (rows ?? []).flatMap((row) =>
      row.worlds ? [[row.worlds.id, { ...row.worlds, gm: row.role === "gm" }]] : [],
    ),
  );
}

/**
 * De esas páginas, las de la wiki que esta persona ve (RLS): ni carpetas, ni diarios, ni páginas internas. Las de la papelera
 * las descarta después get_page_view (`deleted_at` no se puede leer por la API).
 */
async function wikiPages(ids: string[], worlds: ReadonlyMap<string, World>): Promise<string[]> {
  if (worlds.size === 0) return [];
  const supabase = await createSupabaseServerClient();
  const found = await Promise.all(
    chunks(ids).map((part) =>
      readOrThrow(
        supabase
          .from("pages")
          .select("id, world_id")
          .in("id", part)
          .eq("kind", "page")
          .is("journal_participation_id", null),
        "offline.paginas",
      ),
    ),
  );
  return found.flat().flatMap((row) => (row && worlds.has(row.world_id) ? [row.id] : []));
}

/** La página y los ancestros que se ven. */
const lineage = (page: PageView) => [
  page.id,
  ...page.breadcrumbs.flatMap((crumb) => ("id" in crumb ? [crumb.id] : [])),
];

/** De esas páginas, cuáles son de una ficha: sus notas, o la carpeta de fichas de una partida. */
async function sheetPages(ids: string[]): Promise<Set<string>> {
  const supabase = await createSupabaseServerClient();
  const found = await Promise.all(
    chunks([...new Set(ids)]).map(async (part) => {
      const [sheets, participations, folders] = await Promise.all([
        readOrThrow(
          supabase.from("character_sheets").select("page_id").in("page_id", part),
          "offline.fichas",
        ),
        readOrThrow(
          supabase.from("participations").select("sheet_page_id").in("sheet_page_id", part),
          "offline.fichas-de-partida",
        ),
        readOrThrow(
          supabase.from("playthroughs").select("sheets_folder_id").in("sheets_folder_id", part),
          "offline.carpetas-de-fichas",
        ),
      ]);
      return [
        ...(sheets ?? []).map((row) => row.page_id),
        ...(participations ?? []).map((row) => row.sheet_page_id),
        ...(folders ?? []).map((row) => row.sheets_folder_id),
      ];
    }),
  );
  return new Set(found.flat().filter((id): id is string => id !== null));
}

export async function mapLimited<T, R>(
  items: readonly T[],
  run: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = [];
  for (const part of chunks(items, AT_ONCE)) results.push(...(await Promise.all(part.map(run))));
  return results;
}

/**
 * Las copias de esas páginas para quien pregunta. La que falta en la respuesta no se puede copiar, sin decir por qué.
 * Si una lectura falla, lanza: nadie debe borrar una copia porque la base estuvo caída.
 */
async function buildCopies(
  account: string,
  ids: string[],
  worldSlug?: string,
): Promise<ReadingCopy[]> {
  const worlds = await myWorlds(account);
  const visible = await wikiPages(ids, worlds);
  const views = (await mapLimited(visible, (id) => getPageView(id))).filter(
    (page): page is PageView => page !== null && page.kind === "page",
  );
  const fromSheets = await sheetPages(views.flatMap(lineage));
  const pages = views.filter((page) => {
    const world = worlds.get(page.worldId);
    return (
      world !== undefined &&
      (worldSlug === undefined || world.slug === worldSlug) &&
      !lineage(page).some((id) => fromSheets.has(id))
    );
  });

  return mapLimited(pages, async (page) => {
    const world = worlds.get(page.worldId);
    const [blocks, infobox] = await Promise.all([
      getPageBlocks(page.id),
      getPageInfobox(page.id, null, { strict: true }),
    ]);
    const content = buildCopyContent({
      worldName: world?.name ?? "",
      worldSlug: world?.slug ?? "",
      title: page.title,
      knownByActive: page.knownByActive,
      ...(world?.gm ? { gm: true, visibility: page.visibility } : {}),
      blocks,
      properties: infobox.properties,
      pictures: infobox.images,
      locked: usesFormulas(blocks) ? await getLockedVariables(page.id) : [],
    });
    // La versión sale de la copia ya filtrada: si cambia algo que esta persona no ve, no se mueve
    const version = createHash("sha256")
      .update(`${FORMAT}:${JSON.stringify(content)}`)
      .digest("base64url")
      .slice(0, 22);
    return { account, id: page.id, version, ...content };
  });
}

/** Una copia con la dirección de su página (la linda, si tiene), para reconocerla sin internet. */
export type PlacedCopy = ReadingCopy & { path: string };

async function placed(copy: ReadingCopy): Promise<PlacedCopy> {
  const address = await getPageAddress(copy.id);
  const path = address
    ? pageAddressHref(copy.worldSlug, address)
    : pageHref(copy.worldSlug, copy.id, copy.title);
  return { ...copy, path };
}

/** La copia de lectura de una página, o null si no hay nada que copiar para esta persona. */
export async function getReadingCopy(
  account: string,
  worldSlug: string,
  pageId: string,
): Promise<PlacedCopy | null> {
  const [copy] = await buildCopies(account, [pageId], worldSlug);
  return copy ? placed(copy) : null;
}

/** Las partes de la Wiki de un mundo, según el árbol que ve quien pregunta. */
async function visibleSections(worldId: string): Promise<OfflineSection[]> {
  const { tree } = await splitDiaries(worldId, await getWorldTree(worldId));
  return offlineSections(tree, worldId);
}

export type WorldSections = MyWorld & {
  sections: { id: string; title: string | null; pages: number }[];
};

/** Qué se puede guardar de cada mundo de esta persona. */
export async function getOfflineSections(account: string): Promise<WorldSections[]> {
  const worlds = [...(await myWorlds(account)).values()];
  return Promise.all(
    worlds.map(async (world) => ({
      ...world,
      sections: (await visibleSections(world.id)).map((one) => ({
        ...one,
        pages: one.pages.length,
      })),
    })),
  );
}

const pageIdsIn = (nodes: readonly TreeNode[]): string[] =>
  nodes.flatMap((node) => [
    ...(node.kind === "page" ? [node.id] : []),
    ...pageIdsIn(node.children),
  ]);

/** Cuánto van a ocupar esas imágenes, más o menos. La que esta persona no puede leer (RLS) no está. */
export async function weighImages(ids: readonly string[]): Promise<Map<string, ImageWeight>> {
  const supabase = await createSupabaseServerClient();
  const found = await Promise.all(
    chunks([...new Set(ids)]).map((part) =>
      readOrThrow(
        supabase
          .from("assets")
          .select("id, size_bytes, width, height")
          .in("id", part)
          .is("deleted_at", null),
        "offline.imagenes",
      ),
    ),
  );
  return new Map(
    found
      .flatMap((rows) => rows ?? [])
      .map(({ id, size_bytes, width, height }) => [
        id,
        { id, bytes: savedWeight({ bytes: size_bytes, width, height }) },
      ]),
  );
}

export type SectionPart = {
  account: string;
  /** Cuánto ocupa cada una y su versión (en «Toda la wiki», también de qué sección es); con `withCopies`, también las copias. */
  pages: {
    id: string;
    version: string;
    bytes: number;
    group?: { id: string; title: string };
    /** Sus imágenes y cuánto van a ocupar, solo si se pidió medir. */
    images?: ImageWeight[];
  }[];
  copies?: PlacedCopy[];
  /** Desde dónde seguir (el último id mirado); null si no hay más. */
  next: string | null;
};

/**
 * Una tanda de las páginas de una sección, en orden de id. Todo sale de las copias ya filtradas: lo que esta persona no ve ni
 * se cuenta ni suma en el tamaño. Null si la sección no está para ella, sin decir por qué.
 */
export async function getSectionPart(
  account: string,
  worldSlug: string,
  sectionId: string,
  after: string | null,
  { withCopies = false, weigh = false }: { withCopies?: boolean; weigh?: boolean } = {},
): Promise<SectionPart | null> {
  const world = [...(await myWorlds(account)).values()].find((one) => one.slug === worldSlug);
  if (!world) return null;
  const sections = await visibleSections(world.id);
  const whole = sectionId === wholeId(world.id);
  const section = sections.find((one) => one.id === sectionId);
  // «Toda la wiki» y las sueltas existen siempre, aunque hoy no tengan páginas: lo elegido no se apaga solo
  if (!section && !whole && sectionId !== looseId(world.id)) return null;
  const groups = new Map(
    (whole ? sections : []).flatMap(({ id, title, pages }) =>
      title === null ? [] : pages.map((page) => [page, { id, title }] as const),
    ),
  );
  const rest = (whole ? sections.flatMap((one) => one.pages) : (section?.pages ?? []))
    .sort()
    .filter((id) => after === null || id > after);
  const ids = rest.slice(0, SECTION_BATCH);
  const copies = await buildCopies(account, ids, worldSlug);
  const weights = weigh ? await weighImages(copies.flatMap(pageImages)) : null;
  return {
    account,
    pages: copies.map((copy) => {
      const group = groups.get(copy.id);
      return {
        id: copy.id,
        version: copy.version,
        bytes: sizeOf(copy),
        ...(group ? { group } : {}),
        ...(weights ? { images: pageImages(copy).flatMap((id) => weights.get(id) ?? []) } : {}),
      };
    }),
    ...(withCopies ? { copies: await mapLimited(copies, placed) } : {}),
    next: rest.length > ids.length ? (ids.at(-1) ?? null) : null,
  };
}

/** De esas páginas, las que esta persona ya no ve. Es barato (un árbol por mundo): se pregunta cada vez que se abre la app. */
export async function lostPages(account: string, ids: string[]): Promise<string[]> {
  const worlds = [...(await myWorlds(account)).values()];
  const trees = await Promise.all(worlds.map((world) => getWorldTree(world.id)));
  const seen = new Set(trees.flatMap(pageIdsIn));
  return ids.filter((id) => !seen.has(id));
}

export type CopyCheck = {
  account: string;
  /** Siguen igual. */
  valid: string[];
  /** Cambió lo que esta persona ve: hay que bajarlas de nuevo. */
  changed: { id: string; worldSlug: string }[];
  /** Ya no están para esta persona: ocultas, borradas o inexistentes, sin distinguir. */
  gone: string[];
};

/** Qué copias guardadas siguen valiendo. */
export async function checkCopies(
  account: string,
  saved: { id: string; version: string }[],
): Promise<CopyCheck> {
  const current = new Map(
    (
      await buildCopies(
        account,
        saved.map((copy) => copy.id),
      )
    ).map((copy) => [copy.id, copy]),
  );
  const check: CopyCheck = { account, valid: [], changed: [], gone: [] };
  for (const { id, version } of saved) {
    const copy = current.get(id);
    if (!copy) check.gone.push(id);
    else if (copy.version === version) check.valid.push(id);
    else check.changed.push({ id, worldSlug: copy.worldSlug });
  }
  return check;
}
