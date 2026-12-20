import { generateKeyBetween } from "fractional-indexing";
import { normalizePath } from "@/lib/notion-import/names";
import type {
  AssetDraft,
  BlockDraft,
  Entry,
  ImportPlan,
  PageDraft,
  ReviewItem,
} from "@/lib/notion-import/types";
import { separarFrontmatter } from "./boveda.mjs";
import { claveCampo } from "./texto.mjs";
import { planificar } from "./plan.mjs";

// Una carpeta o .zip de Obsidian, ya en memoria, hacia lo mismo que usa la mudanza de Notion (`ImportPlan`),
// más lo que Notion no tiene: los objetos de la ficha y el archivo de la ficha. La lectura de las notas
// (enlaces, avisos, callouts, tareas, objetos) es la misma del script `scripts/mudanza-obsidian`.

const IMAGE_MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  bmp: "image/bmp",
};
const decoder = new TextDecoder("utf-8");
const extOf = (path: string) => (path.includes(".") ? path.split(".").pop()!.toLowerCase() : "");

/** Cuántas notas se miran para reconocer una bóveda sin la carpeta `.obsidian`. */
const SAMPLE = 400;

/**
 * ¿Es una bóveda de Obsidian? Trae la carpeta `.obsidian`, o notas con [[enlaces]] y encabezado
 * (frontmatter). Una exportación de Notion se reconoce antes (por los códigos en los nombres).
 */
export function isObsidianVault(entries: Entry[]): boolean {
  if (entries.some((e) => normalizePath(e.path).split("/").includes(".obsidian"))) return true;
  let links = false;
  let front = false;
  for (const entry of entries
    .filter((e) => e.path.toLowerCase().endsWith(".md"))
    .slice(0, SAMPLE)) {
    const text = decoder.decode(entry.data.subarray(0, 20_000));
    if (/\[\[[^\]\n]+\]\]/.test(text)) links = true;
    if (/^\uFEFF?---\r?\n[\s\S]*?\r?\n---/.test(text)) front = true;
    if (links && front) return true;
  }
  return false;
}

export type VaultFile = {
  rel: string;
  nombre: string;
  ext: string;
  fm?: Record<string, unknown>;
  cuerpo?: string;
  texto?: string;
};

/** Lo que la lectura de la bóveda espera: las notas con su encabezado y los lienzos. Las fotos van aparte. */
export function readVault(rawEntries: Entry[]) {
  let entries = rawEntries
    .map((e) => ({ path: normalizePath(e.path), data: e.data }))
    // Lo oculto (.obsidian, .trash, .git…) no es contenido
    .filter((e) => !e.path.split("/").some((part) => part.startsWith(".")));
  // Una carpeta comprimida trae su nombre adelante: se saca si todo está dentro de ella
  const firsts = new Set(entries.map((e) => e.path.split("/")[0]));
  if (firsts.size === 1 && entries.every((e) => e.path.includes("/"))) {
    entries = entries.map((e) => ({ ...e, path: e.path.split("/").slice(1).join("/") }));
  }
  const files: VaultFile[] = [];
  const bytes = new Map<string, Uint8Array>();
  for (const entry of entries) {
    const base = entry.path.slice(entry.path.lastIndexOf("/") + 1);
    const ext = extOf(base);
    const file: VaultFile = {
      rel: entry.path,
      nombre: ext ? base.slice(0, -(ext.length + 1)) : base,
      ext,
    };
    if (ext === "md") {
      const { fm, cuerpo } = separarFrontmatter(decoder.decode(entry.data));
      Object.assign(file, { fm, cuerpo });
    } else if (ext === "canvas" || ext === "base") {
      file.texto = decoder.decode(entry.data);
    } else if (ext in IMAGE_MIME) {
      bytes.set(entry.path, entry.data);
    }
    files.push(file);
  }
  files.sort((a, b) => a.rel.localeCompare(b.rel, "es", { numeric: true }));
  return { files, bytes };
}

// ---------------------------------------------------------------------------------------------
// Del plan de la mudanza al plan de la web
// ---------------------------------------------------------------------------------------------

type Nested = {
  id: string;
  type: string;
  content: Record<string, unknown>;
  hijos: Nested[];
  ruta?: string;
  extras?: Nested[];
};

export type ObsidianItem = {
  name: string;
  quantity: number;
  uses: number | null;
  types: string[];
  rarity: string | null;
  description: string;
  equipped: boolean;
  /** Las operaciones para escribir el texto de la página del objeto (`apply_block_ops`). */
  ops: Record<string, unknown>[];
};

export type ObsidianPlan = {
  plan: ImportPlan;
  items: ObsidianItem[];
  /** El archivo de la ficha ya armado (`wikirol-ficha/1`), o null si no había nota de personaje. */
  ficha: Record<string, unknown> | null;
  fichaSummary: { values: number; created: number; notes: number } | null;
  /** Los lienzos de Obsidian, listos para armarse como tableros (solo el GM puede crearlos). */
  boards: ObsidianBoard[];
};

export type ObsidianBoard = {
  name: string;
  nodes: { id: string; pageKey?: string; note?: string; x: number; y: number }[];
  edges: { from: string; to: string; label: string; directed: boolean }[];
};

/** Lo que devuelve `planificar` (el script lo escribe en JavaScript): solo lo que se usa acá. */
type Raw = {
  paginas: {
    id: string;
    padreId: string | null;
    titulo: string;
    tipo: "page" | "folder";
    alias: string[];
    bloques: Nested[];
  }[];
  objetos: {
    nombre: string;
    cantidad: number;
    usos: number | null;
    tipos: string[];
    rareza: string | null;
    descripcion: string;
    equipado: boolean;
    bloques: Nested[];
  }[];
  avisos: { conteos: Record<string, number>; detalle: { tipo: string; detalle: string }[] };
  avisosObjetos: { objeto: string; tipo: string }[];
  sinLugar: { origen: string; motivo: string }[];
  lienzos: {
    nombre: string;
    nodos: { id: string; pageId?: string; nota?: string; x: number; y: number }[];
    conexiones: { desde: string; hacia: string; etiqueta: string; dirigida: boolean }[];
  }[];
  ficha: {
    archivo: {
      formato: string;
      valores: Record<string, unknown>;
      nuevos: { nombre: string; modulo?: string }[];
      notas: unknown[];
    };
    resumen: { valores: number; nuevos: number; notas: number };
  };
};

/** Las menciones por id de página → por clave (la que usa la mudanza); el ancla a un título se pierde. */
function withKeys(value: unknown, lostAnchor: () => void): unknown {
  if (Array.isArray(value)) return value.map((v) => withKeys(v, lostAnchor));
  if (value && typeof value === "object") {
    const node = value as Record<string, unknown>;
    if (node.type === "mention") {
      const attrs = (node.attrs ?? {}) as { page_id?: string; block_id?: string };
      if (attrs.block_id) lostAnchor();
      return { type: "mention", attrs: { page_key: attrs.page_id } };
    }
    return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, withKeys(v, lostAnchor)]));
  }
  return value;
}

function flatten(
  blocks: Nested[],
  parent: number | null,
  out: BlockDraft[],
  lostAnchor: () => void,
) {
  for (const block of blocks) {
    const tempId = out.length;
    out.push({
      tempId,
      parentTempId: parent,
      type: block.type,
      content: withKeys(block.content, lostAnchor) as Record<string, unknown>,
      ...(block.ruta ? { assetPath: block.ruta } : {}),
    });
    flatten(block.hijos, tempId, out, lostAnchor);
    // Las fotos que estaban dentro de un texto van como bloques que lo siguen
    flatten(block.extras ?? [], parent, out, lostAnchor);
  }
}

/** Operaciones `insert` para el texto de la página de un objeto (padres antes que hijos). */
function itemOps(blocks: Nested[], parentId: string | null = null): Record<string, unknown>[] {
  const ops: Record<string, unknown>[] = [];
  let previous: string | null = null;
  for (const block of blocks.filter((b) => b.type !== "image")) {
    previous = generateKeyBetween(previous, null);
    ops.push({
      op: "insert",
      id: block.id,
      parent_id: parentId,
      type: block.type,
      content: block.content,
      position: previous,
    });
    ops.push(...itemOps(block.hijos, block.id));
  }
  return ops;
}

const SIN_LUGAR: Record<string, ReviewItem["kind"]> = {
  plantilla_de_obsidian: "plantilla",
  vista_de_base_de_datos: "base_de_datos",
  archivo_no_importable: "archivo_ignorado",
};
const CONTEOS: Record<string, ReviewItem["kind"]> = {
  enlace_roto: "enlace_sin_destino",
  incrustado_sin_destino: "enlace_sin_destino",
  imagen_sin_archivo: "imagen_faltante",
  enlace_a_imagen: "enlace_a_archivo",
  md_tablas: "tabla",
  md_columnas: "columnas",
  ancla_sin_titulo: "ancla_perdida",
  alias_perdido: "alias_perdido",
  incrustado_como_enlace: "incrustado",
  enlace_ambiguo: "enlace_ambiguo",
};

/** Lee la bóveda y arma todo lo que se va a traer, sin guardar nada. */
export function buildObsidianPlan(
  entries: Entry[],
  options: { sheetId?: string } = {},
): ObsidianPlan {
  const { files, bytes } = readVault(entries);
  const vault = { raiz: "", nombre: "", archivos: files };
  const raw = planificar(vault, { web: true }) as unknown as Raw;

  const review: ReviewItem[] = [];
  let lostAnchors = 0;
  const lostAnchor = () => {
    lostAnchors++;
  };

  const pages: PageDraft[] = raw.paginas.map((page, order) => {
    const blocks: BlockDraft[] = [];
    flatten(page.bloques as Nested[], null, blocks, lostAnchor);
    return {
      key: page.id as string,
      id: null,
      title: page.titulo as string,
      kind: page.tipo as "page" | "folder",
      parentKey: (page.padreId as string | null) ?? null,
      order,
      blocks,
      properties: [],
    };
  });
  for (const page of raw.paginas as { titulo: string; alias: string[] }[]) {
    for (const alias of page.alias)
      review.push({ kind: "alias_perdido", detail: `${page.titulo}: ${alias}` });
  }

  const assetPages = new Map<string, Set<string>>();
  for (const page of pages)
    for (const block of page.blocks)
      if (block.assetPath) {
        assetPages.set(
          block.assetPath,
          (assetPages.get(block.assetPath) ?? new Set()).add(page.key),
        );
      }
  const assets: AssetDraft[] = [...assetPages].map(([path, keys]) => ({
    path,
    bytes: bytes.get(path)?.byteLength ?? 0,
    mime: IMAGE_MIME[extOf(path)] ?? "image/png",
    pageKeys: [...keys],
  }));

  for (const [kind, count] of Object.entries(raw.avisos.conteos as Record<string, number>)) {
    const mapped = CONTEOS[kind];
    if (!mapped) continue;
    const details = (raw.avisos.detalle as { tipo: string; detalle: string }[])
      .filter((d) => d.tipo === kind)
      .map((d) => d.detalle);
    for (let i = 0; i < count; i++) review.push({ kind: mapped, detail: details[i] });
  }
  for (let i = 0; i < lostAnchors; i++) review.push({ kind: "ancla_perdida" });
  for (const x of raw.sinLugar as { origen: string; motivo: string }[]) {
    review.push({ kind: SIN_LUGAR[x.motivo] ?? "archivo_ignorado", detail: x.origen });
  }
  for (const w of raw.avisosObjetos as { objeto: string; tipo: string }[]) {
    review.push({ kind: "objeto_ajustado", detail: w.objeto });
  }

  const items: ObsidianItem[] = raw.objetos.map((o) => ({
    name: o.nombre,
    quantity: o.cantidad,
    uses: o.usos,
    types: o.tipos,
    rarity: o.rareza,
    description: o.descripcion,
    equipped: o.equipado,
    ops: itemOps(o.bloques as Nested[]),
  }));

  let ficha: ObsidianPlan["ficha"] = null;
  let fichaSummary: ObsidianPlan["fichaSummary"] = null;
  if (raw.ficha && (raw.ficha.resumen.valores > 0 || raw.ficha.resumen.nuevos > 0)) {
    const file = raw.ficha.archivo as {
      formato: string;
      valores: Record<string, unknown>;
      nuevos: { nombre: string; modulo?: string }[];
      notas: unknown[];
    };
    ficha = {
      formato: file.formato,
      ficha_id: options.sheetId ?? "",
      valores: file.valores,
      // El formato público no lleva «modulo»; el «ref» hace que repetir la mudanza no duplique campos
      nuevos: file.nuevos.map((item) => {
        const rest = { ...item };
        delete rest.modulo;
        return { ref: `obsidian_${claveCampo(rest.nombre)}`, ...rest };
      }),
      notas: file.notas,
    };
    fichaSummary = {
      values: raw.ficha.resumen.valores,
      created: raw.ficha.resumen.nuevos,
      notes: raw.ficha.resumen.notas,
    };
  }

  const plan: ImportPlan = {
    pages,
    tables: [],
    assets,
    review,
    stats: {
      files: files.length,
      pages: pages.length,
      tables: 0,
      assets: assets.length,
      ignored: (raw.sinLugar as unknown[]).length,
    },
  };
  return {
    plan,
    items,
    ficha,
    fichaSummary,
    boards: raw.lienzos
      .filter((l) => l.nodos.length > 0)
      .map((l) => ({
        name: l.nombre,
        nodes: l.nodos.map((n) => ({
          id: n.id,
          ...(n.pageId ? { pageKey: n.pageId } : { note: n.nota }),
          x: n.x,
          y: n.y,
        })),
        edges: l.conexiones.map((c) => ({
          from: c.desde,
          to: c.hacia,
          label: c.etiqueta,
          directed: c.dirigida,
        })),
      })),
  };
}
