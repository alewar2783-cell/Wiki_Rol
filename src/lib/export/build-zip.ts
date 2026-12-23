import { strToU8, Zip, ZipDeflate, ZipPassThrough } from "fflate";
import { type ExportBlock, pageToMarkdown } from "./markdown";
import { safeName, uniquePath } from "./paths";

// Arma el ZIP de la exportación (F12a) en el navegador. Baja las tablas por lotes, los archivos por URL firmada
// y convierte las páginas a Markdown. No usa APIs de DOM (solo `Blob`), así que también corre en Vitest/node.

type Row = Record<string, unknown>;

export type ExportPlan = {
  worldId: string;
  tables: { name: string; count: number }[];
  files: { id: string; path: string; mime: string; size: number }[];
  totalFileBytes: number;
  /** La última migración de la base: al restaurar dice si el ZIP es más nuevo que la app. */
  schemaVersion: string;
};

export type ExportActions = {
  plan: (worldSlug: string) => Promise<ExportPlan | null>;
  chunk: (
    worldSlug: string,
    table: string,
    offset: number,
  ) => Promise<{ rows: Row[]; next: number | null } | null>;
  fileUrls: (worldSlug: string, assetIds: string[]) => Promise<Record<string, string> | null>;
};

export type ExportProgress = {
  stage: "tables" | "files" | "pages" | "zip";
  done: number;
  total: number;
};

export type MissingFile = { id: string; path: string };

export type BuildWorldZipOptions = {
  worldSlug: string;
  signal: AbortSignal;
  onProgress: (p: ExportProgress) => void;
  actions?: ExportActions;
  fetchFile?: (url: string, signal?: AbortSignal) => Promise<Uint8Array>;
};

const URL_BATCH = 50;
const PARALLEL = 4;

const LEEME = `Exportación de un mundo de Wiki_Rol
===================================

Qué hay en este ZIP
-------------------
- manifest.json: resumen de la exportación (fecha, mundo, versión de la base, cantidad de filas por tabla y archivos que no se pudieron bajar).
- datos/: una tabla por archivo JSON, con todas las filas del mundo tal como están en la base.
- archivos/: los archivos originales (imágenes, audios, etc.), con el nombre <id del archivo>.<extensión>.
- paginas/: las páginas en Markdown, en carpetas según su árbol. Los vínculos a archivos son relativos a cada .md.

Ojo
---
- Este ZIP contiene secretos sin revelar: páginas, bloques y datos solo para el GM. No lo compartas con los jugadores.
- Los ids de usuario (user_id, created_by, etc.) son internos de la base: no son nombres ni emails.
- Las páginas de la papelera no se incluyen.
`;

function abortError() {
  return new DOMException("Aborted", "AbortError");
}

function check(signal: AbortSignal) {
  if (signal.aborted) throw abortError();
}

function extOf(path: string): string {
  const base = path.split("/").pop() ?? "";
  const dot = base.lastIndexOf(".");
  return dot > 0 && dot < base.length - 1 ? base.slice(dot + 1).toLowerCase() : "bin";
}

function localDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

async function defaultActions(): Promise<ExportActions> {
  const m = await import("@/server/actions/export-world");
  return { plan: m.exportWorldPlan, chunk: m.exportWorldChunk, fileUrls: m.exportWorldFileUrls };
}

async function defaultFetch(url: string, signal?: AbortSignal): Promise<Uint8Array> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

const str = (v: unknown) => (typeof v === "string" ? v : null);

export async function buildWorldZip(opts: BuildWorldZipOptions): Promise<{
  blob: Blob;
  fileName: string;
  missing: MissingFile[];
}> {
  const { worldSlug, signal, onProgress } = opts;
  const actions = opts.actions ?? (await defaultActions());
  const fetchFile = opts.fetchFile ?? defaultFetch;
  check(signal);

  const parts: BlobPart[] = [];
  let zipError: Error | null = null;
  const zip = new Zip((err, chunk) => {
    if (err) zipError = err;
    else parts.push(chunk as BlobPart);
  });
  const addData = (name: string, data: Uint8Array, compress: boolean) => {
    const entry = compress ? new ZipDeflate(name, { level: 6 }) : new ZipPassThrough(name);
    zip.add(entry);
    entry.push(data, true);
  };

  const plan = await actions.plan(worldSlug);
  check(signal);
  if (!plan) throw new Error("No se pudo preparar la exportación.");

  // 1) Tablas, por lotes.
  const data = new Map<string, Row[]>();
  const counts: Record<string, number> = {};
  const totalRows = plan.tables.reduce((s, t) => s + t.count, 0);
  let doneRows = 0;
  onProgress({ stage: "tables", done: 0, total: totalRows });
  for (const t of plan.tables) {
    const all: Row[] = [];
    let offset: number | null = 0;
    while (offset !== null) {
      check(signal);
      const res = await actions.chunk(worldSlug, t.name, offset);
      check(signal);
      if (!res) throw new Error(`No se pudo bajar la tabla ${t.name}.`);
      for (const r of res.rows) all.push(r);
      doneRows += res.rows.length;
      onProgress({ stage: "tables", done: Math.min(doneRows, totalRows), total: totalRows });
      if (res.next !== null && res.next <= offset) {
        throw new Error(`La tabla ${t.name} no avanza al bajarla.`);
      }
      offset = res.next;
    }
    data.set(t.name, all);
    counts[t.name] = all.length;
    addData(`datos/${t.name}.json`, strToU8(JSON.stringify(all)), true);
  }

  // 2) Archivos: URLs en tandas de 50, 4 descargas en paralelo, un reintento.
  const fileNames = new Map<string, string>();
  const missing: MissingFile[] = [];
  let okCount = 0;
  let doneFiles = 0;
  onProgress({ stage: "files", done: 0, total: plan.files.length });
  for (let i = 0; i < plan.files.length; i += URL_BATCH) {
    check(signal);
    const batch = plan.files.slice(i, i + URL_BATCH);
    const urls =
      (await actions.fileUrls(
        worldSlug,
        batch.map((f) => f.id),
      )) ?? {};
    check(signal);
    const queue = [...batch];
    const worker = async () => {
      for (let f = queue.shift(); f; f = queue.shift()) {
        check(signal);
        const url = urls[f.id];
        let bytes: Uint8Array | null = null;
        if (url) {
          for (let attempt = 0; attempt < 2 && !bytes; attempt++) {
            try {
              bytes = await fetchFile(url, signal);
            } catch {
              bytes = null;
            }
            check(signal);
          }
        }
        if (bytes) {
          const name = `${f.id}.${extOf(f.path)}`;
          addData(`archivos/${name}`, bytes, false);
          fileNames.set(f.id, name);
          okCount++;
        } else {
          missing.push({ id: f.id, path: f.path });
        }
        doneFiles++;
        onProgress({ stage: "files", done: doneFiles, total: plan.files.length });
      }
    };
    await Promise.all(Array.from({ length: Math.min(PARALLEL, batch.length) }, worker));
  }

  // 3) Páginas en Markdown.
  const pages = (data.get("pages") ?? []).filter((p) => p.deleted_at == null);
  const pageById = new Map(pages.map((p) => [p.id as string, p]));
  const pageTitleById = new Map(pages.map((p) => [p.id as string, String(p.title ?? "")]));
  const collectionRoots = new Set((data.get("collections") ?? []).map((c) => str(c.root_page_id)));

  const blocksByPage = new Map<string, ExportBlock[]>();
  for (const b of data.get("blocks") ?? []) {
    const pid = str(b.page_id);
    if (!pid || b.deleted_at != null) continue;
    const list = blocksByPage.get(pid) ?? [];
    list.push({
      id: String(b.id),
      parent_block_id: str(b.parent_block_id),
      type: String(b.type),
      content: (b.content as Record<string, unknown>) ?? {},
      position: String(b.position ?? ""),
    });
    blocksByPage.set(pid, list);
  }
  const labelById = new Map(
    (data.get("property_definitions") ?? []).map((d) => [String(d.id), String(d.label ?? "")]),
  );
  const propsByPage = new Map<string, { label: string; value: unknown }[]>();
  for (const v of data.get("page_property_values") ?? []) {
    const pid = str(v.page_id);
    const label = labelById.get(String(v.property_id));
    if (!pid || label === undefined) continue;
    const list = propsByPage.get(pid) ?? [];
    list.push({ label, value: v.value });
    propsByPage.set(pid, list);
  }

  // Cadena de ancestros (del más lejano al padre); un padre ausente corta la cadena (va a la raíz).
  const ancestorsOf = (id: string): Row[] => {
    const chain: Row[] = [];
    const seen = new Set([id]);
    let parent = str(pageById.get(id)?.parent_id);
    while (parent && pageById.has(parent) && !seen.has(parent)) {
      seen.add(parent);
      chain.unshift(pageById.get(parent) as Row);
      parent = str(pageById.get(parent)?.parent_id);
    }
    return chain;
  };

  // Nombre de carpeta por página, sin choques entre hermanas.
  const dirNameById = new Map<string, string>();
  const usedDirNames = new Map<string, Set<string>>();
  const dirName = (p: Row): string => {
    const id = p.id as string;
    const cached = dirNameById.get(id);
    if (cached) return cached;
    const parentKey =
      str(p.parent_id) && pageById.has(str(p.parent_id) as string) ? (p.parent_id as string) : "";
    const used = usedDirNames.get(parentKey) ?? new Set<string>();
    usedDirNames.set(parentKey, used);
    let name = safeName(String(p.title ?? ""));
    if (used.has(name.toLowerCase())) name = `${name} (${id.slice(0, 8)})`;
    used.add(name.toLowerCase());
    dirNameById.set(id, name);
    return name;
  };

  const assetFileById = fileNames;
  const usedPaths = new Set<string>();
  const written = pages.filter((p) => p.kind !== "folder");
  onProgress({ stage: "pages", done: 0, total: written.length });
  let donePages = 0;
  for (const p of written) {
    check(signal);
    const id = p.id as string;
    const chain = ancestorsOf(id);
    const dir = ["paginas", ...chain.map(dirName)].join("/");
    const collectionRoot = [...chain].reverse().find((a) => collectionRoots.has(a.id as string));
    const path = uniquePath(usedPaths, dir, safeName(String(p.title ?? "")), "md", id.slice(0, 8));
    const md = pageToMarkdown({
      page: {
        id,
        title: String(p.title ?? ""),
        icon: str(p.icon),
        kind: "page",
        visibility: String(p.visibility ?? ""),
      },
      collectionTitle: collectionRoot ? String(collectionRoot.title ?? "") : null,
      properties: propsByPage.get(id) ?? [],
      blocks: blocksByPage.get(id) ?? [],
      pageTitleById,
      assetFileById,
      depth: chain.length,
    });
    addData(path, strToU8(md), true);
    donePages++;
    onProgress({ stage: "pages", done: donePages, total: written.length });
  }

  // 4) Manifest, LEEME y cierre.
  check(signal);
  onProgress({ stage: "zip", done: 0, total: 1 });
  const now = new Date();
  const manifest = {
    formatVersion: 1,
    schemaVersion: plan.schemaVersion,
    exportedAt: now.toISOString(),
    world: { id: plan.worldId, slug: worldSlug },
    tables: counts,
    files: { count: okCount, missing },
  };
  addData("manifest.json", strToU8(JSON.stringify(manifest, null, 2)), true);
  addData("LEEME.txt", strToU8(LEEME), true);
  zip.end();
  if (zipError) throw zipError;
  const blob = new Blob(parts, { type: "application/zip" });
  onProgress({ stage: "zip", done: 1, total: 1 });
  return { blob, fileName: `mundo-${worldSlug}-${localDate(now)}.zip`, missing };
}
