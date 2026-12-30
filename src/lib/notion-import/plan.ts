import { csvToText, parseCsv } from "./csv";
import { type FlatList, flatParents, isFlatExport } from "./flat";
import { type LinkResolver, linksOnOwnLine, markdownToBlocks } from "./markdown";
import { basename, dirname, normalizePath, parseName, resolveRelative } from "./names";
import type {
  AssetDraft,
  BlockDraft,
  Entry,
  ImportPlan,
  PageDraft,
  ReviewItem,
  TableDraft,
} from "./types";

// Arma el plan de importación a partir de los archivos de la exportación. Todo es mecánico (sin IA) y puro:
// no guarda nada. La cuenta cierra siempre: archivos = páginas + tablas + imágenes usadas + ignorados,
// y cada ignorado deja una línea en «Para revisar».

const IMAGE_MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  bmp: "image/bmp",
};
const MAX_TITLE = 200;
const MAX_CODE = 20_000;
const decoder = new TextDecoder("utf-8");
const text = (entry: Entry) => decoder.decode(entry.data);

const stripAnchor = (href: string) => href.replace(/[#?].*$/, "");

export function buildPlan(rawEntries: Entry[]): ImportPlan {
  const entries = rawEntries.map((e) => ({ ...e, path: normalizePath(e.path) }));
  const byPath = new Map(entries.map((e) => [e.path, e]));
  const review: ReviewItem[] = [];

  const mdEntries = entries.filter((e) => e.path.toLowerCase().endsWith(".md"));
  const csvEntries = entries.filter((e) => e.path.toLowerCase().endsWith(".csv"));
  const imageEntries = entries.filter((e) => parseName(basename(e.path)).ext in IMAGE_MIME);

  const pages = new Map<string, PageDraft>();
  const pageByPath = new Map<string, string>(); // ruta de un .md o .csv → clave de su página
  const pageById = new Map<string, string>();

  // 1) Una página por cada .md, antes de armar el árbol
  for (const entry of mdEntries) {
    const name = parseName(basename(entry.path));
    pages.set(entry.path, {
      key: entry.path,
      id: name.id,
      title: name.title || basename(entry.path),
      kind: "page",
      parentKey: null,
      order: 0,
      blocks: [],
      properties: [],
    });
    pageByPath.set(entry.path, entry.path);
    if (name.id) pageById.set(name.id, entry.path);
  }

  // 2) Una página por cada CSV. Notion entrega cada base dos veces («X.csv» con lo que se ve y «X_all.csv»
  //    con todas las columnas): se usa la completa y la otra no se repite.
  const tables: TableDraft[] = [];
  const csvText = new Map<string, string>();
  for (const entry of csvEntries) csvText.set(entry.path, text(entry));
  const dbDirs = new Set<string>();
  const lists: FlatList[] = [];
  const omittedLists = new Set<string>(); // carpetas de una lista de nombres que no se trae: no suman un nivel
  for (const entry of csvEntries) {
    const name = parseName(basename(entry.path));
    const isAll = /_all\.csv$/i.test(entry.path);
    const twin = entry.path.replace(/\.csv$/i, "_all.csv");
    if (!isAll && csvText.has(twin)) {
      review.push({ kind: "csv_repetido", detail: name.title });
      continue;
    }
    const content = csvText.get(entry.path)!;
    const title = name.title || basename(entry.path);
    const table = parseCsv(content);
    lists.push({ key: entry.path, ...table });
    // Una base que solo lista los nombres de sus páginas no dice nada que las páginas no digan
    if (table.columns.length <= 1) {
      dbDirs.add(entry.path.replace(/(_all)?\.csv$/i, ""));
      omittedLists.add(`${dirname(entry.path)}\u0000${title}`);
      review.push({ kind: "indice_omitido", detail: title });
      continue;
    }
    pages.set(entry.path, {
      key: entry.path,
      id: name.id,
      title,
      kind: "page",
      parentKey: null,
      order: 0,
      blocks: [],
      properties: [],
    });
    pageByPath.set(entry.path, entry.path);
    if (name.id) pageById.set(name.id, entry.path);
    dbDirs.add(entry.path.replace(/(_all)?\.csv$/i, ""));
    tables.push({ path: entry.path, id: name.id, title, parentKey: null, ...table });
    review.push({ kind: "base_de_datos", pageKey: entry.path, detail: title });
  }
  // Los enlaces que apuntaban a «X.csv» llevan a la versión completa
  for (const entry of csvEntries) {
    if (pages.has(entry.path)) continue;
    const full = entry.path.replace(/\.csv$/i, "_all.csv");
    const id = parseName(basename(entry.path)).id;
    if (pages.has(full) && id) pageById.set(id, full);
    if (pages.has(full)) pageByPath.set(entry.path, full);
  }

  // 3) El padre de cada página: la página con el mismo nombre que su carpeta, o una carpeta nueva
  // Notion a veces nombra la carpeta sin el id de su página («Info/» junto a «Info <id>.md»): se la reconoce
  // también por el título, en la misma carpeta, para que la página sea el padre y no queden dos «Info»
  const byTitleInDir = new Map<string, string>();
  for (const page of pages.values()) {
    if (page.kind !== "page") continue;
    const slot = `${dirname(page.key)}\u0000${page.title}`;
    const current = byTitleInDir.get(slot);
    if (
      !current ||
      (current.toLowerCase().endsWith(".csv") && page.key.toLowerCase().endsWith(".md"))
    )
      byTitleInDir.set(slot, page.key);
  }
  const parentOfDir = (dir: string): string | null => {
    if (dir === "") return null;
    for (const candidate of [`${dir}.md`, `${dir}_all.csv`, `${dir}.csv`]) {
      if (pages.has(candidate)) return candidate;
    }
    const sameTitle = byTitleInDir.get(`${dirname(dir)}\u0000${parseName(basename(dir)).title}`);
    if (sameTitle && !pages.has(dir)) return sameTitle;
    if (omittedLists.has(`${dirname(dir)}\u0000${parseName(basename(dir)).title}`)) {
      return parentOfDir(dirname(dir));
    }
    if (!pages.has(dir)) {
      const name = parseName(basename(dir));
      pages.set(dir, {
        key: dir,
        id: name.id,
        title: name.title || basename(dir),
        kind: "folder",
        parentKey: parentOfDir(dirname(dir)),
        order: 0,
        blocks: [],
        properties: [],
      });
    }
    return dir;
  };
  for (const page of [...pages.values()]) {
    if (page.kind === "page") page.parentKey = parentOfDir(dirname(page.key));
  }
  for (const table of tables) table.parentKey = pages.get(table.path)?.parentKey ?? null;

  // 4) Los cuerpos: Markdown → bloques, con los enlaces y las imágenes ya resueltos
  const usedAssets = new Map<string, AssetDraft>();
  const imageByPath = new Map(imageEntries.map((e) => [e.path, e]));
  for (const entry of mdEntries) {
    const page = pages.get(entry.path)!;
    const dir = dirname(entry.path);
    const report: LinkResolver["report"] = (kind, detail) =>
      review.push({ kind, pageKey: page.key, ...(detail ? { detail: detail.slice(0, 120) } : {}) });
    const links: LinkResolver = {
      page(href) {
        const clean = stripAnchor(href);
        const byRoute = pageByPath.get(resolveRelative(dir, clean));
        if (byRoute) return byRoute;
        const id = parseName(basename(resolveRelative("", clean))).id;
        return id ? (pageById.get(id) ?? null) : null;
      },
      isFile(href) {
        return byPath.has(resolveRelative(dir, stripAnchor(href)));
      },
      image(src) {
        const path = resolveRelative(dir, stripAnchor(src));
        const found =
          imageByPath.get(path) ?? imageByPath.get(resolveRelative("", stripAnchor(src)));
        if (!found) return null;
        const asset = usedAssets.get(found.path) ?? {
          path: found.path,
          bytes: found.data.byteLength,
          mime: IMAGE_MIME[parseName(basename(found.path)).ext]!,
          pageKeys: [],
        };
        if (!asset.pageKeys.includes(page.key)) asset.pageKeys.push(page.key);
        usedAssets.set(found.path, asset);
        return found.path;
      },
      report,
    };
    const source = text(entry)
      .replace(/^\uFEFF/, "")
      .replaceAll("\r\n", "\n");
    const lines = source.split("\n");
    // La primera línea «# Título» es el título de la página: no se repite como bloque
    const first = lines.findIndex((l) => l.trim() !== "");
    let body = source;
    if (first >= 0 && /^#\s+\S/.test(lines[first]!)) {
      page.title = lines[first]!.replace(/^#\s+/, "").trim() || page.title;
      body = lines.slice(first + 1).join("\n");
    }
    page.title = page.title.slice(0, MAX_TITLE);
    page.source = body;
    page.blocks = markdownToBlocks(body, links);
    if (dbDirs.has(dir)) page.properties = leadingProperties(body);
  }
  for (const table of tables) {
    const page = pages.get(table.path)!;
    page.title = page.title.slice(0, MAX_TITLE);
    page.blocks = tableBlocks(table, page.key, review);
  }

  // 4a) Una descarga sin carpetas: el orden sale de las listas y de los enlaces, no de las rutas
  if (isFlatExport([...mdEntries, ...csvEntries].map((e) => e.path))) {
    const listKeys = new Map(lists.map((l) => [l.key, l.key]));
    for (const list of lists) listKeys.set(list.key.replace(/_all\.csv$/i, ".csv"), list.key);
    const properties = new Map(
      mdEntries.map((e) => [e.path, leadingProperties(pages.get(e.path)!.source ?? "")]),
    );
    const parents = flatParents(
      mdEntries.map(({ path }) => {
        const page = pages.get(path)!;
        return {
          key: path,
          title: page.title,
          links: linksOnOwnLine(page.source ?? "").flatMap((href) => {
            const target = resolveRelative(dirname(path), stripAnchor(href));
            return listKeys.get(target) ?? pageByPath.get(target) ?? [];
          }),
          properties: properties.get(path)!.map((p) => p.key),
        };
      }),
      lists,
    );
    const isList = new Set(lists.map((l) => l.key));
    for (const page of pages.values()) {
      let parent = parents.get(page.key) ?? null;
      if (parent && isList.has(parent)) page.properties = properties.get(page.key) ?? [];
      // Una lista de nombres no se trae como página: lo suyo cuelga de donde estaba la lista
      while (parent && !pages.has(parent)) parent = parents.get(parent) ?? null;
      if (parent) page.parentKey = parent;
    }
    for (const table of tables) table.parentKey = pages.get(table.path)?.parentKey ?? null;
  }

  // 4b) Las plantillas vacías de Notion («Nuevo objeto», «Sin título») no se traen: se avisan
  const PLACEHOLDER = /^(nuev[oa]s?\b|new\b|sin t[ií]tulo$|untitled$)/i;
  const DEFAULT_CELL = /^(1|0|no|-)?$/i;
  const isTemplateRow = (row: string[]) =>
    PLACEHOLDER.test(row[0]?.trim() ?? "") &&
    row.slice(1).every((c) => DEFAULT_CELL.test(c.trim()));
  const parentKeys = new Set([...pages.values()].map((p) => p.parentKey));
  for (const table of [...tables]) {
    if (table.rows.length > 0 && !table.rows.every(isTemplateRow)) continue;
    pages.delete(table.path);
    tables.splice(tables.indexOf(table), 1);
    review.push({ kind: "plantilla", detail: table.title });
  }
  for (const page of [...pages.values()]) {
    if (page.kind !== "page" || parentKeys.has(page.key) || !PLACEHOLDER.test(page.title)) continue;
    const isRow = page.parentKey !== null && page.parentKey.toLowerCase().endsWith(".csv");
    if (page.blocks.length === 0 || isRow) {
      pages.delete(page.key);
      review.push({ kind: "plantilla", detail: page.title });
    }
  }

  // 5) Lo que no entra: nada se descarta en silencio
  const mdOrCsv = new Set([...mdEntries, ...csvEntries].map((e) => e.path));
  let ignored = 0;
  for (const entry of entries) {
    if (mdOrCsv.has(entry.path) || usedAssets.has(entry.path)) continue;
    ignored++;
    review.push({ kind: "archivo_ignorado", detail: basename(entry.path).slice(0, 120) });
  }

  const ordered = orderPages([...pages.values()]);
  return {
    pages: ordered,
    tables,
    assets: [...usedAssets.values()],
    review,
    stats: {
      files: entries.length,
      pages: mdEntries.length,
      tables: csvEntries.length,
      assets: usedAssets.size,
      ignored,
    },
  };
}

/** Una base de Notion como tabla del editor (50 filas por bloque, 12 columnas); si no cabe, como texto. */
function tableBlocks(table: TableDraft, pageKey: string, review: ReviewItem[]): BlockDraft[] {
  if (table.columns.length > 12) {
    review.push({ kind: "tabla", pageKey });
    return chunkCode(csvToText({ columns: table.columns, rows: table.rows }), pageKey, review);
  }
  const cell = (value: string) => value.replaceAll("\n", " ").trim().slice(0, 2000);
  const all = [table.columns, ...table.rows].map((row) =>
    Array.from({ length: table.columns.length }, (_, i) => cell(row[i] ?? "")),
  );
  const blocks: BlockDraft[] = [];
  for (let at = 0; at < all.length; at += 50) {
    blocks.push({
      tempId: blocks.length,
      parentTempId: null,
      type: "table",
      content: { header: at === 0, rows: all.slice(at, at + 50) },
    });
  }
  return blocks;
}

function chunkCode(textValue: string, pageKey: string, review: ReviewItem[]): BlockDraft[] {
  const blocks: BlockDraft[] = [];
  for (let at = 0; at === 0 || at < textValue.length; at += MAX_CODE) {
    if (at > 0) review.push({ kind: "bloque_largo", pageKey });
    blocks.push({
      tempId: blocks.length,
      parentTempId: null,
      type: "code",
      content: { code: textValue.slice(at, at + MAX_CODE) },
    });
  }
  return blocks;
}

const PROPERTY = /^([^:#|<>[\]()*]{1,60}):\s+(\S.*)$/;

/** Las líneas «Clave: valor» seguidas que abren el cuerpo (así exporta Notion las propiedades de una fila). */
function leadingProperties(body: string): { key: string; value: string }[] {
  const out: { key: string; value: string }[] = [];
  const lines = body.split("\n");
  let i = lines.findIndex((l) => l.trim() !== "");
  if (i < 0) return out;
  for (; i < lines.length && lines[i]!.trim() !== ""; i++) {
    const match = PROPERTY.exec(lines[i]!);
    if (!match) return [];
    out.push({ key: match[1]!.trim(), value: match[2]!.trim().slice(0, 200) });
    if (out.length >= 40) break;
  }
  return out;
}

/**
 * Quita los niveles que solo repiten la carpeta de la mudanza: la página raíz de la exportación (su
 * contenido pasa directo a «Original de Notion») y las carpetas de primer nivel que solo agrupan.
 * La raíz se queda como página suelta solo si tenía texto propio; si no, desaparece.
 */
export function flattenRoot(plan: ImportPlan): ImportPlan {
  let pages = plan.pages.map((p) => ({ ...p }));
  const top = () => pages.filter((p) => p.parentKey === null);
  const dissolve = (node: PageDraft, keep: boolean) => {
    for (const p of pages) if (p.parentKey === node.key) p.parentKey = null;
    if (!keep) pages = pages.filter((p) => p.key !== node.key);
  };
  const roots = top();
  const root = roots.length === 1 ? roots[0]! : null;
  if (root && root.kind === "page" && pages.some((p) => p.parentKey === root.key)) {
    dissolve(root, root.blocks.length > 0);
  }
  // Un primer nivel que solo agrupa (carpeta, o página sin texto propio) no suma un nivel más
  for (const node of top()) {
    const groups = node.kind === "folder" || node.blocks.length === 0;
    if (groups && pages.some((p) => p.parentKey === node.key)) dissolve(node, false);
  }
  return { ...plan, pages: orderPages(pages) };
}

/** Padres antes que hijos, y hermanos por título (con el id para desempatar). */
function orderPages(all: PageDraft[]): PageDraft[] {
  const children = new Map<string | null, PageDraft[]>();
  for (const page of all) {
    const list = children.get(page.parentKey) ?? [];
    list.push(page);
    children.set(page.parentKey, list);
  }
  const out: PageDraft[] = [];
  const walk = (parent: string | null) => {
    const list = (children.get(parent) ?? []).sort(
      (a, b) => a.title.localeCompare(b.title, "es") || a.key.localeCompare(b.key),
    );
    list.forEach((page, index) => {
      page.order = index;
      out.push(page);
      walk(page.key);
    });
  };
  walk(null);
  return out;
}
