import "server-only";
import { createHash } from "node:crypto";
import { chunks } from "@/lib/chunks";
import { buildCopyContent, type ReadingCopy, usesFormulas } from "@/lib/offline/reading-copy";
import { getLockedVariables, getPageBlocks } from "@/server/queries/blocks";
import { getPageInfobox } from "@/server/queries/infobox";
import { getPageView, type PageView } from "@/server/queries/pages";
import { readOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";

// Leer sin internet (T4, NFR-04c): la copia de lectura de una página y si las copias guardadas siguen valiendo.
// Todo se lee con la sesión de quien pregunta. Lo que no se puede copiar (oculta, borrada, inexistente, de otro mundo, de un
// mundo donde es GM, o una ficha, un diario o una carpeta) sale igual: simplemente no está (PERMISSIONS F-20 y F-38).

/** Sube cuando cambia la forma de la copia: así las guardadas se vuelven a bajar. */
const FORMAT = "1";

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

type World = { id: string; name: string; slug: string };

/** Los mundos donde esta persona es jugadora. Donde es GM no se copia nada, tampoco con «Ver como…». */
async function playerWorlds(account: string): Promise<Map<string, World>> {
  const supabase = await createSupabaseServerClient();
  const rows = await readOrThrow(
    supabase
      .from("world_members")
      .select("worlds(id, name, slug)")
      .eq("user_id", account)
      .eq("role", "player"),
    "offline.mundos",
  );
  return new Map((rows ?? []).flatMap((row) => (row.worlds ? [[row.worlds.id, row.worlds]] : [])));
}

/**
 * De esas páginas, las de la wiki que esta persona ve (RLS): ni carpetas, ni diarios, ni páginas internas. Las de la papelera
 * las descarta después get_page_view (`deleted_at` no se puede leer por la API).
 */
async function wikiPages(ids: string[], worlds: Map<string, World>): Promise<string[]> {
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

async function mapLimited<T, R>(items: readonly T[], run: (item: T) => Promise<R>): Promise<R[]> {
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
  const worlds = await playerWorlds(account);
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
      blocks,
      properties: infobox.properties,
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

/** La copia de lectura de una página, o null si no hay nada que copiar para esta persona. */
export async function getReadingCopy(
  account: string,
  worldSlug: string,
  pageId: string,
): Promise<ReadingCopy | null> {
  return (await buildCopies(account, [pageId], worldSlug))[0] ?? null;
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
