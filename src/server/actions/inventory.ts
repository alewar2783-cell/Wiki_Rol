"use server";

import { z } from "zod";
import { es } from "@/i18n/es";
import type { Json } from "@/lib/database.types";
import { MAX_COIN } from "@/lib/sheets/definition";
import { isGrade } from "@/lib/sheets/inventory";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";
import type { SheetOutcome } from "./sheets";

// Inventario: monedas, objetos y catálogo. Quién puede qué lo decide la base de datos; aquí solo
// se preparan los datos. La pantalla se refresca sola, con el aviso de la ficha.

export type InventoryOutcome = { ok: true; id: string } | { ok: false; error: string };

type RpcError = { code?: string; hint?: string | null };
type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;
type RpcResult = { data?: unknown; error: RpcError | null };

const failure = (error: string) => ({ ok: false as const, error });
const invalid = () => failure(es.sheets.errors.invalid);

/** Los errores con un mensaje para mostrar traen su texto en el hint: "Lentes está lleno (1/1)." */
function itemFailure(error: RpcError) {
  if (error.code === "P0001" && error.hint) return failure(error.hint);
  if (error.code === "42501") return failure(es.sheets.errors.notYours);
  if (error.code === "22023" || error.code === "23514") return invalid();
  return failure(es.sheets.errors.generic);
}

/** Ejecuta una escritura, salvo en "Ver como…", que es para mirar. */
async function write(
  worldSlug: string,
  rpc: (supabase: Supabase, worldId: string) => PromiseLike<RpcResult>,
): Promise<RpcResult | { blocked: ReturnType<typeof failure> }> {
  const world = await getWorldContext(worldSlug);
  if (!world) return { blocked: failure(es.sheets.errors.notYours) };
  if (await getViewAs(world)) return { blocked: failure(es.dice.errors.viewAs) };
  return rpc(await createSupabaseServerClient(), world.id);
}

async function run(
  worldSlug: string,
  rpc: (supabase: Supabase, worldId: string) => PromiseLike<RpcResult>,
): Promise<SheetOutcome> {
  const result = await write(worldSlug, rpc);
  if ("blocked" in result) return result.blocked;
  return result.error ? itemFailure(result.error) : { ok: true };
}

async function runForId(
  worldSlug: string,
  rpc: (supabase: Supabase, worldId: string) => PromiseLike<RpcResult>,
): Promise<InventoryOutcome> {
  const result = await write(worldSlug, rpc);
  if ("blocked" in result) return result.blocked;
  if (result.error) return itemFailure(result.error);
  return typeof result.data === "string"
    ? { ok: true, id: result.data }
    : failure(es.sheets.errors.generic);
}

const worldSlugSchema = z.string().min(1).max(100);
const nameSchema = z.string().trim().min(1).max(120);
const quantitySchema = z.number().int().min(1).max(1_000_000);

/** Lo que se puede cambiar de un objeto, en una ficha o en el catálogo. */
const itemPatch = z.strictObject({
  name: nameSchema.optional(),
  quantity: z.number().int().min(0).max(1_000_000).optional(),
  uses: z.number().int().min(0).max(1_000_000).nullable().optional(),
  types: z.array(z.string().trim().min(1).max(60)).max(40).optional(),
  rarity: z.string().trim().min(1).max(60).nullable().optional(),
  grade: z.number().refine(isGrade).nullable().optional(),
  slot_key: z
    .string()
    .regex(/^[a-z0-9_]{1,40}$/)
    .nullable()
    .optional(),
  slot_cost: z.number().int().min(1).max(99).optional(),
  description: z.string().max(2000).optional(),
  position: z.string().min(1).max(200).optional(),
});
export type ItemPatch = z.input<typeof itemPatch>;

const itemInput = z.object({ worldSlug: worldSlugSchema, itemId: z.uuid() });
const updateItemInput = itemInput.extend({ patch: itemPatch });

// ── Monedas ────────────────────────────────────────────────────────────

const convertInput = z.object({
  worldSlug: worldSlugSchema,
  sheetId: z.uuid(),
  from: z.string().min(1).max(40),
  to: z.string().min(1).max(40),
  amount: z.number().int().min(1).max(MAX_COIN),
});

/** Convierte de una moneda a otra; lo que no alcanza para una moneda queda donde estaba. */
export async function convertSheetCurrency(
  raw: z.input<typeof convertInput>,
): Promise<SheetOutcome> {
  const parsed = convertInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug, sheetId, from, to, amount } = parsed.data;
  return run(worldSlug, (supabase) =>
    supabase.rpc("convert_sheet_currency", {
      p_sheet_id: sheetId,
      p_from: from,
      p_to: to,
      p_amount: amount,
    }),
  );
}

// ── Objetos de una ficha ───────────────────────────────────────────────

const createItemInput = z.object({
  worldSlug: worldSlugSchema,
  sheetId: z.uuid(),
  name: nameSchema,
});

export async function createSheetItem(
  raw: z.input<typeof createItemInput>,
): Promise<InventoryOutcome> {
  const parsed = createItemInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug, sheetId, name } = parsed.data;
  return runForId(worldSlug, (supabase) =>
    supabase.rpc("create_sheet_item", { p_sheet_id: sheetId, p_name: name }),
  );
}

export async function updateSheetItem(raw: z.input<typeof updateItemInput>): Promise<SheetOutcome> {
  const parsed = updateItemInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug, itemId, patch } = parsed.data;
  return run(worldSlug, (supabase) =>
    supabase.rpc("update_sheet_item", { p_item_id: itemId, p_patch: patch as unknown as Json }),
  );
}

const equippedInput = itemInput.extend({ equipped: z.boolean() });

export async function setSheetItemEquipped(
  raw: z.input<typeof equippedInput>,
): Promise<SheetOutcome> {
  const parsed = equippedInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug, itemId, equipped } = parsed.data;
  return run(worldSlug, (supabase) =>
    supabase.rpc("set_sheet_item_equipped", { p_item_id: itemId, p_equipped: equipped }),
  );
}

export async function deleteSheetItem(raw: z.input<typeof itemInput>): Promise<SheetOutcome> {
  const parsed = itemInput.safeParse(raw);
  if (!parsed.success) return invalid();
  return run(parsed.data.worldSlug, (supabase) =>
    supabase.rpc("delete_sheet_item", { p_item_id: parsed.data.itemId }),
  );
}

export async function restoreSheetItem(raw: z.input<typeof itemInput>): Promise<SheetOutcome> {
  const parsed = itemInput.safeParse(raw);
  if (!parsed.success) return invalid();
  return run(parsed.data.worldSlug, (supabase) =>
    supabase.rpc("restore_sheet_item", { p_item_id: parsed.data.itemId }),
  );
}

/** La página de bloques del objeto: se crea la primera vez que se quiere escribir en ella. */
export async function ensureItemPage(raw: z.input<typeof itemInput>): Promise<InventoryOutcome> {
  const parsed = itemInput.safeParse(raw);
  if (!parsed.success) return invalid();
  return runForId(parsed.data.worldSlug, (supabase) =>
    supabase.rpc("ensure_item_page", { p_item_id: parsed.data.itemId }),
  );
}

// ── Dar ────────────────────────────────────────────────────────────────

const sendInput = itemInput.extend({ toSheetId: z.uuid(), quantity: quantitySchema });

export async function sendSheetItem(raw: z.input<typeof sendInput>): Promise<InventoryOutcome> {
  const parsed = sendInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug, itemId, toSheetId, quantity } = parsed.data;
  return runForId(worldSlug, (supabase) =>
    supabase.rpc("send_sheet_item", {
      p_item_id: itemId,
      p_to_sheet_id: toSheetId,
      p_quantity: quantity,
    }),
  );
}

export async function acceptSheetItem(raw: z.input<typeof itemInput>): Promise<SheetOutcome> {
  const parsed = itemInput.safeParse(raw);
  if (!parsed.success) return invalid();
  return run(parsed.data.worldSlug, (supabase) =>
    supabase.rpc("accept_sheet_item", { p_item_id: parsed.data.itemId }),
  );
}

export async function rejectSheetItem(raw: z.input<typeof itemInput>): Promise<SheetOutcome> {
  const parsed = itemInput.safeParse(raw);
  if (!parsed.success) return invalid();
  return run(parsed.data.worldSlug, (supabase) =>
    supabase.rpc("reject_sheet_item", { p_item_id: parsed.data.itemId }),
  );
}

export async function cancelSheetItem(raw: z.input<typeof itemInput>): Promise<SheetOutcome> {
  const parsed = itemInput.safeParse(raw);
  if (!parsed.success) return invalid();
  return run(parsed.data.worldSlug, (supabase) =>
    supabase.rpc("cancel_sheet_item", { p_item_id: parsed.data.itemId }),
  );
}

// ── Catálogo ───────────────────────────────────────────────────────────

const createCatalogInput = z.object({ worldSlug: worldSlugSchema, name: nameSchema });

export async function createCatalogItem(
  raw: z.input<typeof createCatalogInput>,
): Promise<InventoryOutcome> {
  const parsed = createCatalogInput.safeParse(raw);
  if (!parsed.success) return invalid();
  return runForId(parsed.data.worldSlug, (supabase, worldId) =>
    supabase.rpc("create_catalog_item", { p_world_id: worldId, p_name: parsed.data.name }),
  );
}

export async function updateCatalogItem(
  raw: z.input<typeof updateItemInput>,
): Promise<SheetOutcome> {
  const parsed = updateItemInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug, itemId, patch } = parsed.data;
  return run(worldSlug, (supabase) =>
    supabase.rpc("update_catalog_item", { p_id: itemId, p_patch: patch as unknown as Json }),
  );
}

const catalogPublicInput = itemInput.extend({ isPublic: z.boolean() });

export async function setCatalogItemPublic(
  raw: z.input<typeof catalogPublicInput>,
): Promise<SheetOutcome> {
  const parsed = catalogPublicInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug, itemId, isPublic } = parsed.data;
  return run(worldSlug, (supabase) =>
    supabase.rpc("set_catalog_item_public", { p_id: itemId, p_public: isPublic }),
  );
}

export async function deleteCatalogItem(raw: z.input<typeof itemInput>): Promise<SheetOutcome> {
  const parsed = itemInput.safeParse(raw);
  if (!parsed.success) return invalid();
  return run(parsed.data.worldSlug, (supabase) =>
    supabase.rpc("delete_catalog_item", { p_id: parsed.data.itemId }),
  );
}

export async function ensureCatalogPage(raw: z.input<typeof itemInput>): Promise<InventoryOutcome> {
  const parsed = itemInput.safeParse(raw);
  if (!parsed.success) return invalid();
  return runForId(parsed.data.worldSlug, (supabase) =>
    supabase.rpc("ensure_catalog_page", { p_id: parsed.data.itemId }),
  );
}

const takeInput = itemInput.extend({ sheetId: z.uuid(), quantity: quantitySchema });

/** Una copia independiente del objeto del catálogo, en esta ficha. */
export async function takeCatalogItem(raw: z.input<typeof takeInput>): Promise<InventoryOutcome> {
  const parsed = takeInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug, sheetId, itemId, quantity } = parsed.data;
  return runForId(worldSlug, (supabase) =>
    supabase.rpc("take_catalog_item", {
      p_sheet_id: sheetId,
      p_item_id: itemId,
      p_quantity: quantity,
    }),
  );
}

export async function saveItemToCatalog(raw: z.input<typeof itemInput>): Promise<InventoryOutcome> {
  const parsed = itemInput.safeParse(raw);
  if (!parsed.success) return invalid();
  return runForId(parsed.data.worldSlug, (supabase) =>
    supabase.rpc("save_item_to_catalog", { p_item_id: parsed.data.itemId }),
  );
}
