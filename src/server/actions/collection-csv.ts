"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { es } from "@/i18n/es";
import type { Json } from "@/lib/database.types";
import type { ImportContext, PlannedRow } from "@/lib/collections/csv/plan";
import { parsePropertyValue, propertyTypes, type PropertyType } from "@/lib/infobox/schema";
import { insertEntry } from "@/server/collection-entry";
import { getCollection } from "@/server/queries/collections";
import { getWorldTree, type TreeNode } from "@/server/queries/pages";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

// Importar un CSV a una colección (F12b). Solo el GM. El navegador calcula la vista previa y manda tandas de
// hasta 50 filas; esta acción NO se fía de lo que llega: revalida cada fila. Devuelve null ante una entrada
// inválida o un usuario que no es GM, sin decir por qué. Nunca toca `maps` ni `map_fog`.

const MAX_ROWS = 50;
const MAX_CELLS = 200;
const id = z.uuid();
const slugSchema = z.string().min(1).max(200);
const IMPORTABLE = propertyTypes.filter((type) => type !== "image" && type !== "audio");

async function gmCollection(worldSlug: string, collectionId: string) {
  if (!slugSchema.safeParse(worldSlug).success || !id.safeParse(collectionId).success) return null;
  const world = await getWorldContext(worldSlug);
  if (!world || world.myRole !== "gm") return null;
  const supabase = await createSupabaseServerClient();
  const { data: row } = await supabase
    .from("collections")
    .select("world_id, root_page_id")
    .eq("id", collectionId)
    .maybeSingle();
  if (!row || row.world_id !== world.id) return null;
  const collection = await getCollection(collectionId);
  if (!collection) return null;
  return { world, supabase, collection, rootPageId: row.root_page_id };
}

function flatten(nodes: TreeNode[]): { id: string; title: string }[] {
  return nodes.flatMap((node) => [{ id: node.id, title: node.title }, ...flatten(node.children)]);
}

export async function getCsvImportContext(
  worldSlug: string,
  collectionId: string,
): Promise<ImportContext | null> {
  try {
    const ctx = await gmCollection(worldSlug, collectionId);
    if (!ctx) return null;
    const tree = await getWorldTree(ctx.world.id);
    return {
      columns: ctx.collection.columns,
      entries: ctx.collection.entries.map((entry) => ({ id: entry.id, title: entry.title })),
      pages: flatten(tree),
    };
  } catch (error) {
    console.error("getCsvImportContext", error);
    return null;
  }
}

export async function applyCsvBatch(
  worldSlug: string,
  collectionId: string,
  rows: PlannedRow[],
): Promise<{
  created: number;
  updated: number;
  failed: { line: number; reason: string }[];
} | null> {
  if (!Array.isArray(rows) || rows.length > MAX_ROWS) return null;
  try {
    const ctx = await gmCollection(worldSlug, collectionId);
    if (!ctx) return null;
    const columnType = new Map(ctx.collection.columns.map((c) => [c.id, c.type as string]));
    const entryIds = new Set(ctx.collection.entries.map((entry) => entry.id));

    let created = 0;
    let updated = 0;
    const failed: { line: number; reason: string }[] = [];

    for (const raw of rows) {
      const line = Number(raw?.line) || 0;
      const reject = (reason: string) => failed.push({ line, reason });
      const title = typeof raw?.title === "string" ? raw.title.trim().slice(0, 200) : "";
      if (!raw || !Array.isArray(raw.cells) || raw.cells.length > MAX_CELLS) {
        reject(es.csv.apply.invalidRow);
        continue;
      }
      const isNew = raw.entryId === null;
      if (isNew ? !title : typeof raw.entryId !== "string" || !entryIds.has(raw.entryId)) {
        reject(isNew ? es.csv.apply.invalidRow : es.csv.apply.notInCollection);
        continue;
      }

      // Revalida todas las celdas antes de escribir nada de la fila.
      const cells: { columnId: string; value: Json }[] = [];
      let valid = true;
      for (const cell of raw.cells) {
        const type = columnType.get(cell?.columnId);
        const parsed =
          type && cell.type === type && (IMPORTABLE as readonly string[]).includes(type)
            ? parsePropertyValue(type as PropertyType, cell.value)
            : null;
        if (!parsed?.success) {
          valid = false;
          break;
        }
        cells.push({ columnId: cell.columnId, value: parsed.data as Json });
      }
      if (!valid) {
        reject(es.csv.apply.invalidCell);
        continue;
      }

      let pageId = raw.entryId;
      if (isNew) {
        const result = await insertEntry(ctx.supabase, {
          worldId: ctx.world.id,
          collectionId,
          rootPageId: ctx.rootPageId,
          title,
        });
        if ("code" in result) {
          console.error("applyCsvBatch insert", result.code);
          reject(es.csv.apply.writeFailed);
          continue;
        }
        pageId = result.id;
      }

      let ok = true;
      for (const cell of cells) {
        const { error } = await ctx.supabase.rpc("set_cell_values", {
          p_property_id: cell.columnId,
          p_page_ids: [pageId as string],
          p_value: cell.value as { [key: string]: Json | undefined },
        });
        if (error) {
          console.error("applyCsvBatch set_cell_values", error.code);
          ok = false;
          break;
        }
      }
      if (!ok) {
        reject(es.csv.apply.writeFailed);
        continue;
      }
      if (isNew) created += 1;
      else updated += 1;
    }

    refresh();
    return { created, updated, failed };
  } catch (error) {
    console.error("applyCsvBatch", error);
    return null;
  }
}
