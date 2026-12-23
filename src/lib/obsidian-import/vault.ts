import { generateKeyBetween } from "fractional-indexing";
import { esNotionImport } from "@/i18n/notion-import";
import { type AbilityDraft, abilitiesFromMarkdown } from "@/lib/import-tree/abilities";
import { flattenFolders } from "@/lib/import-tree/flatten";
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
import { claveCampo, normalizar } from "./texto.mjs";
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
export function readVault(
  rawEntries: Entry[],
  options: { attachments?: Entry[]; only?: string } = {},
) {
  let entries = rawEntries
    .map((e) => ({ path: normalizePath(e.path), data: e.data }))
    // Lo oculto (.obsidian, .trash, .git…) no es contenido
    .filter((e) => !e.path.split("/").some((part) => part.startsWith(".")));
  // Una carpeta comprimida trae su nombre adelante: se saca si todo está dentro de ella
  const firsts = new Set(entries.map((e) => e.path.split("/")[0]));
  if (firsts.size === 1 && entries.every((e) => e.path.includes("/"))) {
    entries = entries.map((e) => ({ ...e, path: e.path.split("/").slice(1).join("/") }));
  }
  // Las carpetas de más arriba que tienen notas: sirven para elegir cuál traer si se sube la bóveda entera
  const folderSet = new Set<string>();
  for (const e of entries)
    if (e.path.toLowerCase().endsWith(".md") && e.path.includes("/"))
      folderSet.add(e.path.split("/")[0]!);
  // Solo una bóveda entera (con su .obsidian) ofrece elegir carpeta; una carpeta de personaje, no
  const wholeVault = rawEntries.some((e) => normalizePath(e.path).split("/").includes(".obsidian"));
  const folders = wholeVault ? [...folderSet].sort((a, b) => a.localeCompare(b, "es")) : [];
  // Las imágenes que no están dentro de lo que se trae (la carpeta de adjuntos, o el resto de la bóveda)
  const external = new Set<string>();
  const only = options.only ? normalizePath(options.only).replace(/\/$/, "") : "";
  if (only) {
    entries = entries.flatMap((e) => {
      const inside = e.path.startsWith(`${only}/`);
      const isImage = extOf(e.path) in IMAGE_MIME;
      if (inside) return [{ ...e, path: e.path.slice(only.length + 1) }];
      if (isImage) {
        external.add(e.path);
        return [e];
      }
      return [];
    });
  }
  for (const att of options.attachments ?? []) {
    const path = `adjuntos/${normalizePath(att.path).split("/").pop()}`;
    if (!(extOf(path) in IMAGE_MIME) || entries.some((e) => e.path === path)) continue;
    external.add(path);
    entries.push({ path, data: att.data });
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
  return { files, bytes, external, folders };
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
  /** Las habilidades de la nota de habilidades (y las notas de su carpeta), para el módulo de habilidades. */
  abilities: AbilityDraft[];
  /** El archivo de la ficha ya armado (`wikirol-ficha/1`), o null si no había nota de personaje. */
  ficha: Record<string, unknown> | null;
  fichaSummary: { values: number; created: number; notes: number } | null;
  /** Los renglones de «## Notas»: van a los recordatorios de la ficha. */
  reminders: string[];
  /** Los lienzos de Obsidian, listos para armarse como tableros (solo el GM puede crearlos). */
  boards: ObsidianBoard[];
  /** Nombres de las imágenes que las notas piden y no se encontraron (sin repetir). */
  missingImages: string[];
  /** Las carpetas de más arriba que tienen notas (para elegir cuál traer si se sube la bóveda entera). */
  folders: string[];
  /** Los bytes de las imágenes, por la ruta que usa el plan (`assets[].path`). */
  bytes: Map<string, Uint8Array>;
  /** Por página, las imágenes que vienen de afuera (adjuntos): para sumarlas a una importación ya hecha. */
  imagePatches: {
    pageKey: string;
    title: string;
    /** Los títulos de las carpetas y páginas de arriba (de la raíz hacia abajo). */
    path: string[];
    /** Todas las imágenes de la página en el plan, y de ellas las que vienen de afuera. */
    total: number;
    blocks: BlockDraft[];
  }[];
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
    recordatorios: string[];
    resumen: { valores: number; nuevos: number; notas: number };
  };
};

/** Las menciones por id de página → por clave (la que usa la mudanza); el ancla a un título se pierde. */
function withKeys(value: unknown, lostAnchor: () => void): unknown {
  if (Array.isArray(value)) return value.map((v) => withKeys(v, lostAnchor));
  if (value && typeof value === "object") {
    const node = value as Record<string, unknown>;
    if (node.type === "mention") {
      const attrs = (node.attrs ?? {}) as { page_id?: string; block_id?: string; alias?: string };
      if (attrs.block_id) lostAnchor();
      return {
        type: "mention",
        attrs: { page_key: attrs.page_id, ...(attrs.alias ? { alias: attrs.alias } : {}) },
      };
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
  incrustado_como_enlace: "incrustado",
  enlace_ambiguo: "enlace_ambiguo",
};

const SKILL_NOTE = /^habilidades( y rasgos)?$/;

/** La nota «Habilidades (y Rasgos)» y las notas de su carpeta: cada título con texto es una habilidad. */
function vaultAbilities(files: { rel: string; nombre: string; ext: string; cuerpo?: string }[]) {
  const markdown = files.filter((f) => f.ext === "md" && typeof f.cuerpo === "string");
  const root = markdown.find((f) => SKILL_NOTE.test(normalizar(f.nombre)));
  if (!root) return [];
  const out: AbilityDraft[] = abilitiesFromMarkdown(root.cuerpo!, root.nombre);
  for (const file of markdown) {
    if (file === root) continue;
    const folders = file.rel
      .split("/")
      .slice(0, -1)
      .map((part) => normalizar(part));
    if (folders.some((part) => SKILL_NOTE.test(part))) {
      out.push(...abilitiesFromMarkdown(file.cuerpo!, file.nombre, file.nombre));
    }
  }
  return out;
}

/** Lee la bóveda y arma todo lo que se va a traer, sin guardar nada. */
export function buildObsidianPlan(
  entries: Entry[],
  options: { sheetId?: string; attachments?: Entry[]; only?: string; imagesHref?: string } = {},
): ObsidianPlan {
  const { files, bytes, external, folders } = readVault(entries, options);
  const vault = { raiz: "", nombre: "", archivos: files };
  const raw = planificar(vault, { web: true }) as unknown as Raw;

  const review: ReviewItem[] = [];
  let lostAnchors = 0;
  const lostAnchor = () => {
    lostAnchors++;
  };

  const drafted: PageDraft[] = raw.paginas.map((page, order) => {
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
  // Si faltan imágenes, la carpeta «Original de Obsidian» lleva el aviso con el enlace para traerlas
  const missingNames = missingImageNames(raw);
  const original = drafted.find((page) => page.title === "Original de Obsidian");
  if (original && options.imagesHref && missingNames.length > 0) {
    original.kind = "page";
    original.blocks.push(missingNoticeBlock(missingNames.length, options.imagesHref));
  }
  // Ordenado: sin carpetas que solo guardan una cosa ni la raíz repetida (lo de «Original de Obsidian» se deja)
  const { pages, removed } = flattenFolders(drafted, {
    keep: (page) => page.title === "Original de Obsidian",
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
  const byKey = new Map(pages.map((page) => [page.key, page]));
  const pathOf = (page: PageDraft) => {
    const titles: string[] = [];
    for (let up = page.parentKey ? byKey.get(page.parentKey) : undefined; up;) {
      titles.unshift(up.title);
      up = up.parentKey ? byKey.get(up.parentKey) : undefined;
    }
    return titles;
  };
  const imagePatches = pages
    .map((page) => {
      const images = page.blocks.filter((b) => b.type === "image" && b.assetPath);
      const outside = images.filter((b) => external.has(b.assetPath!));
      return {
        pageKey: page.key,
        title: page.title,
        path: pathOf(page),
        total: images.length,
        blocks: outside,
      };
    })
    .filter((patch) => patch.blocks.length > 0);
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

  const missingImages = missingNames;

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

  const abilities = vaultAbilities(files);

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
    abilities,
    ficha,
    fichaSummary,
    reminders: raw.ficha?.recordatorios ?? [],
    missingImages,
    folders,
    bytes,
    imagePatches,
    boards: raw.lienzos
      .filter((l) => l.nodos.length > 0)
      .map((l) => ({
        name: l.nombre,
        // Una tarjeta que apuntaba a una carpeta que ya no se crea se va (con sus conexiones)
        nodes: l.nodos
          .filter((n) => !n.pageId || !removed.has(n.pageId))
          .map((n) => ({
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

/** Los nombres de las imágenes que las notas piden y no se encontraron (sin repetir). */
function missingImageNames(raw: Raw): string[] {
  return [
    ...new Set(
      raw.avisos.detalle
        .filter(
          (d) =>
            d.tipo === "imagen_sin_archivo" && d.detalle && !/^(markdown|externa)$/.test(d.detalle),
        )
        .map((d) => d.detalle.split("/").pop()!.split("|")[0]!),
    ),
  ];
}

/** «Faltan N imágenes de tus notas. Traerlas»: el texto que se escribe en la carpeta «Original de Obsidian». */
function missingNoticeBlock(count: number, href: string): BlockDraft {
  return {
    tempId: 0,
    parentTempId: null,
    type: "paragraph",
    content: noticeContent(count, href),
  };
}

/** El contenido del aviso (un párrafo con el enlace «Traerlas»); también lo usa la pantalla al actualizarlo. */
export function noticeContent(count: number, href: string): Record<string, unknown> {
  const t = esNotionImport.obsidian;
  return {
    rich: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: t.missingNotice(count) },
            {
              type: "text",
              text: t.missingNoticeLink,
              marks: [{ type: "link", attrs: { href } }],
            },
          ],
        },
      ],
    },
  };
}
