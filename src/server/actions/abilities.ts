"use server";

import { z } from "zod";
import { es } from "@/i18n/es";
import { parseAbilityCombat } from "@/lib/combat/ability-schema";
import type { Json } from "@/lib/database.types";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

// Habilidades de una ficha. Quién puede qué lo decide la base de datos; aquí solo se preparan los
// datos. La pantalla se refresca sola, con el aviso de la ficha.

export type AbilityOutcome = { ok: true; id?: string } | { ok: false; error: string };
/** Usar: se pudo, hace falta confirmar (quedaría bajo 0), o no se pudo. */
export type UseOutcome =
  | { ok: true; message: string }
  | { ok: false; error: string }
  | { ok: false; confirm: true; message: string };

type RpcError = { code?: string; hint?: string | null };
type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;
type RpcResult = { data?: unknown; error: RpcError | null };

const failure = (error: string) => ({ ok: false as const, error });
const invalid = () => failure(es.sheets.errors.invalid);

/** Los errores con un mensaje para mostrar traen su texto en el hint: "Esa habilidad ya no está." */
function abilityFailure(error: RpcError) {
  if (error.code === "P0001" && error.hint) return failure(error.hint);
  if (error.code === "42501") return failure(es.sheets.errors.notYours);
  if (error.code === "22023" || error.code === "23514") return invalid();
  return failure(es.sheets.errors.generic);
}

/** Ejecuta una escritura, salvo en "Ver como…", que es para mirar. */
async function run(
  worldSlug: string,
  rpc: (supabase: Supabase, worldId: string) => PromiseLike<RpcResult>,
  withId = false,
): Promise<AbilityOutcome> {
  const world = await getWorldContext(worldSlug);
  if (!world) return failure(es.sheets.errors.notYours);
  if (await getViewAs(world)) return failure(es.dice.errors.viewAs);
  const result = await rpc(await createSupabaseServerClient(), world.id);
  if (result.error) return abilityFailure(result.error);
  if (!withId) return { ok: true };
  return typeof result.data === "string"
    ? { ok: true, id: result.data }
    : failure(es.sheets.errors.generic);
}

const worldSlugSchema = z.string().min(1).max(100);
const nameSchema = z.string().trim().min(1).max(120);

const abilityCostSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("resource"),
    key: z.string().regex(/^[a-z0-9_]{1,40}$/),
    amount: z.number().int().min(1).max(1_000_000),
  }),
  z.strictObject({
    kind: z.literal("item"),
    itemId: z.uuid(),
    amount: z.number().int().min(1).max(1_000_000),
  }),
]);

/** Lo que se puede cambiar de una habilidad. */
const abilityPatch = z.strictObject({
  name: nameSchema.optional(),
  category: z.string().trim().min(1).max(40).nullable().optional(),
  level: z.number().int().min(0).max(9999).nullable().optional(),
  rangeText: z.string().max(120).nullable().optional(),
  description: z.string().max(2000).optional(),
  costs: z.array(abilityCostSchema).max(5).optional(),
  usesMax: z.number().int().min(1).max(9999).nullable().optional(),
  usesCurrent: z.number().int().min(0).max(9999).optional(),
  recovery: z.enum(["rest", "round", "manual"]).optional(),
  isActive: z.boolean().optional(),
  starred: z.boolean().optional(),
  notify: z.enum(["all", "gm"]).optional(),
  useName: z.string().trim().min(1).max(80).nullable().optional(),
  useKind: z.enum(["rounds", "rest"]).nullable().optional(),
  useRounds: z.number().int().min(0).max(9999).nullable().optional(),
  useMode: z.enum(["renew", "stack", "accumulate"]).optional(),
  position: z.string().min(1).max(200).optional(),
});
export type AbilityPatch = z.input<typeof abilityPatch>;

const abilityInput = z.object({ worldSlug: worldSlugSchema, id: z.uuid() });
const createInput = z.object({ worldSlug: worldSlugSchema, sheetId: z.uuid(), name: nameSchema });
const updateInput = abilityInput.extend({ patch: abilityPatch });
const hiddenInput = abilityInput.extend({ hidden: z.boolean() });
const categoryInput = z.object({
  worldSlug: worldSlugSchema,
  sheetId: z.uuid(),
  category: z.string().trim().min(1).max(40),
});

export async function createAbility(raw: z.input<typeof createInput>): Promise<AbilityOutcome> {
  const parsed = createInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug, sheetId, name } = parsed.data;
  return run(
    worldSlug,
    (supabase) => supabase.rpc("create_sheet_ability", { p_sheet_id: sheetId, p_name: name }),
    true,
  );
}

export async function updateAbility(raw: z.input<typeof updateInput>): Promise<AbilityOutcome> {
  const parsed = updateInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug, id, patch } = parsed.data;
  return run(worldSlug, (supabase) =>
    supabase.rpc("update_sheet_ability", { p_id: id, p_patch: patch as unknown as Json }),
  );
}

export async function deleteAbility(raw: z.input<typeof abilityInput>): Promise<AbilityOutcome> {
  const parsed = abilityInput.safeParse(raw);
  if (!parsed.success) return invalid();
  return run(parsed.data.worldSlug, (supabase) =>
    supabase.rpc("delete_sheet_ability", { p_id: parsed.data.id }),
  );
}

export async function restoreAbility(raw: z.input<typeof abilityInput>): Promise<AbilityOutcome> {
  const parsed = abilityInput.safeParse(raw);
  if (!parsed.success) return invalid();
  return run(parsed.data.worldSlug, (supabase) =>
    supabase.rpc("restore_sheet_ability", { p_id: parsed.data.id }),
  );
}

/** Ocultar una habilidad al jugador: solo el GM (la base lo comprueba). */
export async function setAbilityHidden(raw: z.input<typeof hiddenInput>): Promise<AbilityOutcome> {
  const parsed = hiddenInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug, id, hidden } = parsed.data;
  return run(worldSlug, (supabase) =>
    supabase.rpc("set_sheet_ability_hidden", { p_id: id, p_hidden: hidden }),
  );
}

const natureInput = abilityInput.extend({ nature: z.enum(["active", "passive"]).nullable() });

/** Activa, Pasiva o sin decidir (nulo: se deduce del texto). */
export async function setAbilityNature(raw: z.input<typeof natureInput>): Promise<AbilityOutcome> {
  const parsed = natureInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug, id, nature } = parsed.data;
  return run(worldSlug, (supabase) =>
    // La base acepta el nulo (sin decidir); los tipos generados no lo dicen
    supabase.rpc("set_sheet_ability_nature", { p_id: id, p_nature: nature as string }),
  );
}

export async function addAbilityCategory(
  raw: z.input<typeof categoryInput>,
): Promise<AbilityOutcome> {
  const parsed = categoryInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug, sheetId, category } = parsed.data;
  return run(worldSlug, (supabase) =>
    supabase.rpc("add_sheet_ability_category", { p_sheet_id: sheetId, p_category: category }),
  );
}

/** La página de bloques de la habilidad: se crea la primera vez que se quiere escribir en ella. */
export async function ensureAbilityPage(
  raw: z.input<typeof abilityInput>,
): Promise<AbilityOutcome> {
  const parsed = abilityInput.safeParse(raw);
  if (!parsed.success) return invalid();
  return run(
    parsed.data.worldSlug,
    (supabase) => supabase.rpc("ensure_ability_page", { p_id: parsed.data.id }),
    true,
  );
}

// ── Usar y deshacer ────────────────────────────────────────────────────

const useInput = abilityInput.extend({
  confirm: z.boolean().optional(),
  /** El máximo calculado de cada recurso con fórmula o efectos. */
  maxes: z.record(z.string().regex(/^[a-z0-9_]{1,40}$/), z.number().finite().min(0).max(1_000_000)),
});
const undoInput = z.object({ worldSlug: worldSlugSchema, sheetId: z.uuid() });

const answer = z.object({ status: z.enum(["used", "confirm"]).optional(), message: z.string() });

async function runUse(
  worldSlug: string,
  rpc: (supabase: Supabase) => PromiseLike<RpcResult>,
): Promise<UseOutcome> {
  let data: unknown = null;
  const outcome = await run(worldSlug, async (supabase) => {
    const result = await rpc(supabase);
    data = result.data;
    return result;
  });
  if (!outcome.ok) return outcome;
  const parsed = answer.safeParse(data);
  if (!parsed.success) return failure(es.sheets.errors.generic);
  if (parsed.data.status === "confirm") {
    return { ok: false, confirm: true, message: parsed.data.message };
  }
  return { ok: true, message: parsed.data.message };
}

/** Usa la habilidad: descuenta lo que cueste, avisa a la mesa y aplica lo que corresponda. */
export async function activateAbility(raw: z.input<typeof useInput>): Promise<UseOutcome> {
  const parsed = useInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug, id, confirm, maxes } = parsed.data;
  return runUse(worldSlug, (supabase) =>
    supabase.rpc("use_sheet_ability", {
      p_id: id,
      p_confirm: confirm ?? false,
      p_maxes: maxes as unknown as Json,
    }),
  );
}

/** Deshace el último uso de la ficha. */
export async function undoAbilityUse(raw: z.input<typeof undoInput>): Promise<UseOutcome> {
  const parsed = undoInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug, sheetId } = parsed.data;
  return runUse(worldSlug, (supabase) =>
    supabase.rpc("undo_sheet_ability_use", { p_sheet_id: sheetId }),
  );
}

// ── Política del mundo ─────────────────────────────────────────────────

const policyInput = z.object({ worldSlug: worldSlugSchema, policy: z.enum(["warn", "block"]) });

/** Qué pasa si no alcanza el costo y la barra queda bajo 0: avisar o bloquear. Solo el GM. */
export async function setAbilityUsePolicy(
  raw: z.input<typeof policyInput>,
): Promise<AbilityOutcome> {
  const parsed = policyInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug, policy } = parsed.data;
  return run(worldSlug, (supabase, worldId) =>
    supabase.rpc("set_world_ability_policy", { p_world_id: worldId, p_policy: policy }),
  );
}

// ── Catálogo de habilidades del mundo ──────────────────────────────────

const resourceCostSchema = z.strictObject({
  kind: z.literal("resource"),
  key: z.string().regex(/^[a-z0-9_]{1,40}$/),
  amount: z.number().int().min(1).max(1_000_000),
});

/** Lo que se puede cambiar de una habilidad del catálogo: sin lo que es de cada ficha y sin costos de objeto. */
const catalogPatch = abilityPatch
  .omit({ usesCurrent: true, isActive: true, starred: true })
  .extend({ costs: z.array(resourceCostSchema).max(5).optional() });
export type CatalogAbilityPatch = z.input<typeof catalogPatch>;

const createCatalogInput = z.object({ worldSlug: worldSlugSchema, name: nameSchema });
const updateCatalogInput = abilityInput.extend({ patch: catalogPatch });
const publicInput = abilityInput.extend({ isPublic: z.boolean() });
const takeInput = z.object({ worldSlug: worldSlugSchema, sheetId: z.uuid(), abilityId: z.uuid() });

export async function createCatalogAbility(
  raw: z.input<typeof createCatalogInput>,
): Promise<AbilityOutcome> {
  const parsed = createCatalogInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug, name } = parsed.data;
  return run(
    worldSlug,
    (supabase, worldId) =>
      supabase.rpc("create_world_ability", { p_world_id: worldId, p_name: name }),
    true,
  );
}

export async function updateCatalogAbility(
  raw: z.input<typeof updateCatalogInput>,
): Promise<AbilityOutcome> {
  const parsed = updateCatalogInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug, id, patch } = parsed.data;
  return run(worldSlug, (supabase) =>
    supabase.rpc("update_world_ability", { p_id: id, p_patch: patch as unknown as Json }),
  );
}

/** Publicar una habilidad del catálogo: los jugadores la ven (y su página) y pueden tomarla. */
export async function setCatalogAbilityPublic(
  raw: z.input<typeof publicInput>,
): Promise<AbilityOutcome> {
  const parsed = publicInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug, id, isPublic } = parsed.data;
  return run(worldSlug, (supabase) =>
    supabase.rpc("set_world_ability_public", { p_id: id, p_public: isPublic }),
  );
}

export async function deleteCatalogAbility(
  raw: z.input<typeof abilityInput>,
): Promise<AbilityOutcome> {
  const parsed = abilityInput.safeParse(raw);
  if (!parsed.success) return invalid();
  return run(parsed.data.worldSlug, (supabase) =>
    supabase.rpc("delete_world_ability", { p_id: parsed.data.id }),
  );
}

export async function ensureCatalogAbilityPage(
  raw: z.input<typeof abilityInput>,
): Promise<AbilityOutcome> {
  const parsed = abilityInput.safeParse(raw);
  if (!parsed.success) return invalid();
  return run(
    parsed.data.worldSlug,
    (supabase) => supabase.rpc("ensure_world_ability_page", { p_id: parsed.data.id }),
    true,
  );
}

/** Tomar una habilidad del catálogo: la ficha recibe una copia independiente. */
export async function takeCatalogAbility(raw: z.input<typeof takeInput>): Promise<AbilityOutcome> {
  const parsed = takeInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug, sheetId, abilityId } = parsed.data;
  return run(
    worldSlug,
    (supabase) =>
      supabase.rpc("take_world_ability", { p_sheet_id: sheetId, p_ability_id: abilityId }),
    true,
  );
}

/** Guardar una habilidad de la ficha en el catálogo (solo el GM): queda oculta hasta que la publique. */
export async function saveAbilityToCatalog(
  raw: z.input<typeof abilityInput>,
): Promise<AbilityOutcome> {
  const parsed = abilityInput.safeParse(raw);
  if (!parsed.success) return invalid();
  return run(
    parsed.data.worldSlug,
    (supabase) => supabase.rpc("save_sheet_ability_to_catalog", { p_ability_id: parsed.data.id }),
    true,
  );
}

// ── Datos de combate ───────────────────────────────────────────────────

const combatInput = z.object({
  worldSlug: worldSlugSchema,
  source: z.enum(["sheet", "catalog"]),
  id: z.uuid(),
  combat: z.unknown(),
});

/** Guarda (o, con null, quita) la parte de combate de una habilidad de ficha o del catálogo. Se valida aquí; los permisos, en la base. */
export async function setAbilityCombat(raw: {
  worldSlug: string;
  source: "sheet" | "catalog";
  id: string;
  combat: unknown;
}): Promise<AbilityOutcome> {
  const parsed = combatInput.safeParse(raw);
  if (!parsed.success) return invalid();
  const { worldSlug, source, id } = parsed.data;
  const combat = parsed.data.combat === null ? null : parseAbilityCombat(parsed.data.combat);
  if (parsed.data.combat === undefined || (parsed.data.combat !== null && !combat)) {
    return invalid();
  }
  // La función acepta null para quitarlo (los tipos generados no lo reflejan)
  const p_combat = combat as unknown as Json;
  return run(worldSlug, (supabase) =>
    source === "sheet"
      ? supabase.rpc("set_sheet_ability_combat", { p_id: id, p_combat })
      : supabase.rpc("set_world_ability_combat", { p_id: id, p_combat }),
  );
}
