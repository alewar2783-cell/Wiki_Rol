import { generateKeyBetween } from "fractional-indexing";
import type { BlockDraft, ImportPlan, ReviewItem } from "./types";

// Del plan (lo que se leyó de la exportación) a los pedazos que entiende la base (`import_notion_batch`).
// Dos pasadas: primero todas las páginas, vacías; después sus bloques (así las menciones apuntan a
// páginas que ya existen). Lógica pura: los ids se eligen acá, y la pantalla los guarda para reintentar.

export const BATCH_LIMITS = {
  pages: 30,
  blocks: 400,
  /** El tope de la base es 60 000; se deja margen. */
  blockBytes: 55_000,
  pagesPerMove: 2000,
} as const;

export type WireBlock = {
  id: string;
  parent_id: string | null;
  type: string;
  content: Record<string, unknown>;
  position: string;
};
export type WirePage = {
  id: string;
  parent_id?: string | null;
  title?: string;
  kind?: "page" | "folder";
  position?: string;
  blocks?: WireBlock[];
};
export type WireBatch = {
  seq: number;
  /** Solo la tanda 0. */
  title?: string;
  planned?: string[];
  /** Solo la tanda 0: dónde cae la carpeta. «personaje» = colgada de la ficha (Obsidian); por defecto, el diario. */
  destino?: "diario" | "personaje";
  pages: WirePage[];
};

export type PreparedMove = {
  moveId: string;
  /** Para cada pedazo, el id con el que se manda (así un reintento no duplica). */
  batches: (WireBatch & { importId: string })[];
  /** Id de cada página por su clave: para abrir una al terminar. */
  pageIds: Map<string, string>;
  /** Avisos nuevos que salen de armar los pedazos (algo que no se pudo traer). */
  review: ReviewItem[];
};

/** Cambia en un texto enriquecido las menciones por clave («page_key») por menciones reales. */
function withMentions(value: unknown, pageIds: Map<string, string>, lost: () => void): unknown {
  if (Array.isArray(value)) return value.map((item) => withMentions(item, pageIds, lost));
  if (value && typeof value === "object") {
    const node = value as Record<string, unknown>;
    if (node.type === "mention") {
      const { page_key: key, alias } = (node.attrs ?? {}) as { page_key?: string; alias?: string };
      const id = key ? pageIds.get(key) : undefined;
      if (!id) lost();
      return id
        ? { type: "mention", attrs: { page_id: id, ...(alias ? { alias } : {}) } }
        : { type: "text", text: alias ?? "(enlace perdido)" };
    }
    return Object.fromEntries(
      Object.entries(node).map(([k, v]) => [k, withMentions(v, pageIds, lost)]),
    );
  }
  return value;
}

/** Las claves fraccionarias de una lista de hermanos, en orden. */
function positions(count: number): string[] {
  const out: string[] = [];
  let previous: string | null = null;
  for (let i = 0; i < count; i++) {
    previous = generateKeyBetween(previous, null);
    out.push(previous);
  }
  return out;
}

function wireBlocks(
  blocks: BlockDraft[],
  pageKey: string,
  pageIds: Map<string, string>,
  assetIds: Map<string, string>,
  newId: () => string,
  review: ReviewItem[],
): WireBlock[] {
  const ids = new Map<number, string>();
  const siblings = new Map<number | null, number>();
  const lastPosition = new Map<number | null, string>();
  const out: WireBlock[] = [];
  const skipped = new Set<number>();
  for (const block of blocks) {
    // Un hijo de un bloque que no entró tampoco entra
    if (block.parentTempId !== null && skipped.has(block.parentTempId)) {
      skipped.add(block.tempId);
      continue;
    }
    let type = block.type;
    let content = withMentions(block.content, pageIds, () =>
      review.push({ kind: "enlace_sin_destino", pageKey }),
    ) as Record<string, unknown>;
    if (type === "image") {
      const asset = block.assetPath ? assetIds.get(block.assetPath) : undefined;
      if (asset) content = { ...content, asset_id: asset };
      else {
        review.push({ kind: "imagen_faltante", pageKey, detail: "no se pudo subir" });
        type = "paragraph";
        content = {
          rich: {
            type: "doc",
            content: [
              { type: "paragraph", content: [{ type: "text", text: "(imagen no traída)" }] },
            ],
          },
        };
      }
    }
    if (JSON.stringify(content).length > BATCH_LIMITS.blockBytes) {
      review.push({ kind: "bloque_largo", pageKey });
      skipped.add(block.tempId);
      continue;
    }
    const id = newId();
    ids.set(block.tempId, id);
    const slot = block.parentTempId;
    const position = generateKeyBetween(lastPosition.get(slot) ?? null, null);
    lastPosition.set(slot, position);
    siblings.set(slot, (siblings.get(slot) ?? 0) + 1);
    out.push({
      id,
      parent_id: slot === null ? null : (ids.get(slot) ?? null),
      type,
      content,
      position,
    });
  }
  return out;
}

/** Arma todo lo que hay que mandar. `assetIds`: la ruta de cada imagen en la exportación → su id ya subido. */
export function prepareMove(
  plan: ImportPlan,
  assetIds: Map<string, string>,
  title: string,
  newId: () => string = () => crypto.randomUUID(),
  destino?: "diario" | "personaje",
): PreparedMove {
  const review: ReviewItem[] = [];
  const pageIds = new Map(plan.pages.map((page) => [page.key, newId()]));

  // Posición entre hermanos (el plan ya viene ordenado, con `order` entre hermanos)
  const byParent = new Map<string | null, string[]>();
  for (const page of plan.pages) {
    const list = byParent.get(page.parentKey) ?? [];
    list.push(page.key);
    byParent.set(page.parentKey, list);
  }
  const position = new Map<string, string>();
  for (const keys of byParent.values())
    keys.forEach((key, i) => position.set(key, positions(keys.length)[i]!));

  const wirePages: WirePage[] = plan.pages.map((page) => ({
    id: pageIds.get(page.key)!,
    parent_id: page.parentKey ? (pageIds.get(page.parentKey) ?? null) : null,
    title: page.title || "Sin título",
    kind: page.kind,
    position: position.get(page.key)!,
  }));

  const batches: PreparedMove["batches"] = [];
  const planned = [...pageIds.values()];
  const push = (batch: Omit<WireBatch, "seq">) =>
    batches.push({ ...batch, seq: batches.length, importId: newId() });

  // Pasada 1: las páginas
  for (let at = 0; at < wirePages.length; at += BATCH_LIMITS.pages) {
    push({
      ...(at === 0 ? { title, planned, ...(destino ? { destino } : {}) } : {}),
      pages: wirePages.slice(at, at + BATCH_LIMITS.pages),
    });
  }
  if (batches.length === 0) push({ title, planned, ...(destino ? { destino } : {}), pages: [] });

  // Pasada 2: los bloques, hasta 30 páginas y 400 bloques por pedazo
  let current: WirePage[] = [];
  let count = 0;
  const flush = () => {
    if (current.length) push({ pages: current });
    current = [];
    count = 0;
  };
  for (const page of plan.pages) {
    if (page.kind !== "page" || page.blocks.length === 0) continue;
    const blocks = wireBlocks(page.blocks, page.key, pageIds, assetIds, newId, review);
    const id = pageIds.get(page.key)!;
    for (let at = 0; at < blocks.length;) {
      if (current.length >= BATCH_LIMITS.pages || count >= BATCH_LIMITS.blocks) flush();
      const room = BATCH_LIMITS.blocks - count;
      const part = blocks.slice(at, at + room);
      current.push({ id, blocks: part });
      count += part.length;
      at += part.length;
    }
  }
  flush();
  return { moveId: newId(), batches, pageIds, review };
}
