"use server";

import { generateKeyBetween } from "fractional-indexing";
import { refresh, revalidatePath } from "next/cache";
import { z } from "zod";
import { es } from "@/i18n/es";
import type { Json } from "@/lib/database.types";
import { uniqueKey } from "@/lib/sheet/sheet";
import { convertibleKinds } from "@/lib/sheets/arrangement";
import { fieldValueSchema, playerFieldKinds } from "@/lib/sheets/definition";
import { getPageBlocks } from "@/server/queries/blocks";
import { storeWebpImage, type UploadImageResult } from "@/server/upload-image";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

// Fichas de partida. El GM crea la ficha de cada personaje en su partida; el jugador la USA
// (stats, recursos, estados). Quién puede qué lo decide la base de datos (create_participation_sheet,
// change_sheet_field, use_sheet_block…); aquí solo se preparan los datos.

export type SheetOutcome = { ok: true } | { ok: false; error: string };

const failure = (error: string): SheetOutcome => ({ ok: false, error });

const changeSchema = z.union([
  z.object({ value: z.number().finite() }),
  z.object({ index: z.number().int().min(0).max(100), on: z.boolean() }),
]);

const changeInput = z.object({
  worldSlug: z.string().min(1).max(100),
  blockId: z.uuid(),
  change: changeSchema,
});

/** Cambia un valor de la ficha (contador, barra o casilla de estado). */
export async function changeSheetValue(raw: z.input<typeof changeInput>): Promise<SheetOutcome> {
  const parsed = changeInput.safeParse(raw);
  if (!parsed.success) return failure(es.playerSheets.errors.invalid);
  const world = await getWorldContext(parsed.data.worldSlug);
  if (!world) return failure(es.playerSheets.errors.notYours);
  // "Ver como…" es para mirar
  if (await getViewAs(world)) return failure(es.dice.errors.viewAs);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("use_sheet_block", {
    p_block_id: parsed.data.blockId,
    p_change: parsed.data.change as unknown as Json,
  });
  if (error) {
    return failure(
      error.code === "42501" ? es.playerSheets.errors.notYours : es.playerSheets.errors.invalid,
    );
  }
  // Las fórmulas que dependen de ese valor se vuelven a calcular en el servidor
  refresh();
  return { ok: true };
}

const sheetFailure = (code: string | undefined): SheetOutcome => {
  if (code === "42501") return failure(es.sheets.errors.notYours);
  if (code === "22023" || code === "23514") return failure(es.sheets.errors.invalid);
  if (code === "23505") return failure(es.sheets.errors.duplicate);
  return failure(es.sheets.errors.generic);
};

/**
 * Sube el retrato o la portada del personaje de esta participación a la carpeta de quien lo sube, y lo pone.
 * El retrato lo ven también los compañeros; la portada, solo quien la subió y el GM (`can_read_asset`).
 * Antes de guardar nada mira que pueda: un archivo rechazado después quedaría huérfano.
 */
export async function uploadSheetImage(formData: FormData): Promise<UploadImageResult> {
  const input = z
    .object({
      worldSlug: z.string().min(1).max(100),
      participationId: z.uuid(),
      target: z.enum(["portrait", "cover"]),
    })
    .safeParse({
      target: formData.get("target"),
      worldSlug: formData.get("worldSlug"),
      participationId: formData.get("participationId"),
    });
  if (!input.success) return { error: es.sheets.errors.invalid };
  const world = await getWorldContext(input.data.worldSlug);
  if (!world) return { error: es.sheets.errors.notYours };
  if (await getViewAs(world)) return { error: es.dice.errors.viewAs };

  const supabase = await createSupabaseServerClient();
  const [
    {
      data: { user },
    },
    { data: participation },
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from("participations")
      .select("world_id, character_id, characters ( player_user_id )")
      .eq("id", input.data.participationId)
      .maybeSingle(),
  ]);
  const userId = user?.id;
  const canSet =
    userId &&
    participation?.world_id === world.id &&
    (world.myRole === "gm" || participation.characters?.player_user_id === userId);
  if (!canSet) return { error: es.sheets.errors.notYours };

  formData.set("worldId", world.id);
  const stored = await storeWebpImage(formData, (worldId) => `${worldId}/portraits/${userId}`);
  if (!stored.image) return stored;
  const { error } = await supabase.rpc(
    input.data.target === "portrait" ? "set_character_portrait" : "set_character_cover",
    { p_character_id: participation.character_id, p_asset_id: stored.image.assetId },
  );
  return error ? { error: es.sheets.errors.generic } : stored;
}

const sheetImageInput = z.object({
  worldSlug: z.string().min(1).max(100),
  participationId: z.uuid(),
  assetId: z.uuid(),
  target: z.enum(["portrait", "cover"]),
});

/**
 * Pone como retrato o portada una imagen que ya está en la wiki (la elige del selector de la ficha).
 * Qué imagen puede usar cada uno lo decide la base: el GM, cualquiera del mundo; el jugador, las suyas.
 */
export async function setSheetImage(raw: z.input<typeof sheetImageInput>): Promise<SheetOutcome> {
  const parsed = sheetImageInput.safeParse(raw);
  if (!parsed.success) return failure(es.sheets.errors.invalid);
  const blocked = await blockedWriter(parsed.data.worldSlug);
  if (blocked) return blocked;
  const supabase = await createSupabaseServerClient();
  const { data: participation } = await supabase
    .from("participations")
    .select("character_id")
    .eq("id", parsed.data.participationId)
    .maybeSingle();
  if (!participation) return failure(es.sheets.errors.notYours);
  const { error } = await supabase.rpc(
    parsed.data.target === "portrait" ? "set_character_portrait" : "set_character_cover",
    { p_character_id: participation.character_id, p_asset_id: parsed.data.assetId },
  );
  if (error) return sheetFailure(error.code);
  refresh();
  return { ok: true };
}

/** Quién escribe: "Ver como…" es para mirar, así que ahí nada llega a la base. */
async function blockedWriter(worldSlug: string): Promise<SheetOutcome | null> {
  const world = await getWorldContext(worldSlug);
  if (!world) return failure(es.sheets.errors.notYours);
  return (await getViewAs(world)) ? failure(es.dice.errors.viewAs) : null;
}

const worldSlugSchema = z.string().min(1).max(100);
const labelSchema = z.string().trim().min(1).max(120);
const configSchema = z.record(z.string(), z.unknown());

const changeFieldInput = z.object({
  worldSlug: worldSlugSchema,
  fieldId: z.uuid(),
  value: z.record(z.string(), z.unknown()),
});

/** Cambia el valor de un campo de la ficha. */
export async function changeSheetField(
  raw: z.input<typeof changeFieldInput>,
): Promise<SheetOutcome> {
  const parsed = changeFieldInput.safeParse(raw);
  if (!parsed.success) return failure(es.sheets.errors.invalid);
  const { worldSlug, fieldId, value } = parsed.data;
  // La base guarda la tirada como texto: el que la entiende es el motor de dados
  if ("notation" in value && !fieldValueSchema("dice").safeParse(value).success) {
    return failure(es.sheets.errors.invalid);
  }
  const blocked = await blockedWriter(worldSlug);
  if (blocked) return blocked;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("change_sheet_field", {
    p_field_id: fieldId,
    p_value: value as unknown as Json,
  });
  return error ? sheetFailure(error.code) : { ok: true };
}

const addFieldInput = z.object({
  worldSlug: worldSlugSchema,
  moduleId: z.uuid(),
  label: labelSchema,
  kind: z.enum(playerFieldKinds),
  config: configSchema.optional(),
  /** Con qué valor arranca (una barra nueva: lleno hasta su máximo). */
  value: configSchema.optional(),
});

/** Agrega un campo propio a un módulo; su clave (@clave) sale de su nombre. */
export async function addSheetField(raw: z.input<typeof addFieldInput>): Promise<SheetOutcome> {
  const parsed = addFieldInput.safeParse(raw);
  if (!parsed.success) return failure(es.sheets.errors.invalid);
  const { worldSlug, moduleId, label, kind, config, value } = parsed.data;
  if (value && !fieldValueSchema(kind).safeParse(value).success) {
    return failure(es.sheets.errors.invalid);
  }
  const blocked = await blockedWriter(worldSlug);
  if (blocked) return blocked;
  const supabase = await createSupabaseServerClient();
  const { data: sheetModule } = await supabase
    .from("sheet_modules")
    .select("sheet_id")
    .eq("id", moduleId)
    .maybeSingle();
  if (!sheetModule) return failure(es.sheets.errors.notYours);
  const { data: taken } = await supabase
    .from("sheet_fields")
    .select("key")
    .eq("sheet_id", sheetModule.sheet_id);
  const { data: fieldId, error } = await supabase.rpc("add_sheet_field", {
    p_module_id: moduleId,
    p_key: uniqueKey(
      label,
      (taken ?? []).map((field) => field.key),
    ),
    p_label: label,
    p_kind: kind,
    ...(config ? { p_config: config as unknown as Json } : {}),
  });
  if (error) return sheetFailure(error.code);
  if (!value) return { ok: true };
  const { error: valueError } = await supabase.rpc("change_sheet_field", {
    p_field_id: fieldId,
    p_value: value as unknown as Json,
  });
  return valueError ? sheetFailure(valueError.code) : { ok: true };
}

const updateFieldInput = z.object({
  worldSlug: worldSlugSchema,
  fieldId: z.uuid(),
  label: labelSchema,
  /** Sin esto, la fórmula queda como está; vacía, se quita. */
  formula: z.string().max(500).optional(),
  config: configSchema.optional(),
});

/** Cambia el nombre, la fórmula o la configuración de un campo. */
export async function updateSheetField(
  raw: z.input<typeof updateFieldInput>,
): Promise<SheetOutcome> {
  const parsed = updateFieldInput.safeParse(raw);
  if (!parsed.success) return failure(es.sheets.errors.invalid);
  const { worldSlug, fieldId, label, formula, config } = parsed.data;
  const blocked = await blockedWriter(worldSlug);
  if (blocked) return blocked;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("update_sheet_field", {
    p_field_id: fieldId,
    p_label: label,
    ...(formula !== undefined ? { p_formula: formula } : {}),
    ...(config ? { p_config: config as unknown as Json } : {}),
  });
  return error ? sheetFailure(error.code) : { ok: true };
}

const fieldInput = z.object({ worldSlug: worldSlugSchema, fieldId: z.uuid() });

const convertInput = fieldInput.extend({ kind: z.enum(convertibleKinds) });

/** Cambia el tipo de un campo conservando su valor; la base rechaza lo que perdería algo o rompería. */
export async function convertSheetField(raw: z.input<typeof convertInput>): Promise<SheetOutcome> {
  const parsed = convertInput.safeParse(raw);
  if (!parsed.success) return failure(es.sheets.errors.invalid);
  const blocked = await blockedWriter(parsed.data.worldSlug);
  if (blocked) return blocked;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("convert_sheet_field", {
    p_field_id: parsed.data.fieldId,
    p_kind: parsed.data.kind,
  });
  if (!error) return { ok: true };
  if (error.code === "55006") return failure(es.sheets.arrange.inUse);
  if (error.code === "22000") return failure(es.sheets.arrange.lossy);
  return sheetFailure(error.code);
}

/** Quita un campo: lo propio se borra y lo del molde se archiva. */
export async function deleteSheetField(raw: z.input<typeof fieldInput>): Promise<SheetOutcome> {
  const parsed = fieldInput.safeParse(raw);
  if (!parsed.success) return failure(es.sheets.errors.invalid);
  const blocked = await blockedWriter(parsed.data.worldSlug);
  if (blocked) return blocked;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("delete_sheet_field", { p_field_id: parsed.data.fieldId });
  return error ? sheetFailure(error.code) : { ok: true };
}

const modulePublicInput = z.object({
  worldSlug: worldSlugSchema,
  moduleId: z.uuid(),
  isPublic: z.boolean(),
});

/** El GM decide si un módulo lo ven los demás de la partida. */
export async function setSheetModulePublic(
  raw: z.input<typeof modulePublicInput>,
): Promise<SheetOutcome> {
  const parsed = modulePublicInput.safeParse(raw);
  if (!parsed.success) return failure(es.sheets.errors.invalid);
  const blocked = await blockedWriter(parsed.data.worldSlug);
  if (blocked) return blocked;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_sheet_module_public", {
    p_module_id: parsed.data.moduleId,
    p_public: parsed.data.isPublic,
  });
  return error ? sheetFailure(error.code) : { ok: true };
}

const fieldHiddenInput = fieldInput.extend({ isHidden: z.boolean() });

/** El GM oculta un campo al jugador. */
export async function setSheetFieldHidden(
  raw: z.input<typeof fieldHiddenInput>,
): Promise<SheetOutcome> {
  const parsed = fieldHiddenInput.safeParse(raw);
  if (!parsed.success) return failure(es.sheets.errors.invalid);
  const blocked = await blockedWriter(parsed.data.worldSlug);
  if (blocked) return blocked;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_sheet_field_hidden", {
    p_field_id: parsed.data.fieldId,
    p_hidden: parsed.data.isHidden,
  });
  return error ? sheetFailure(error.code) : { ok: true };
}

const createInput = z.object({
  worldSlug: z.string().min(1).max(100),
  participationId: z.uuid(),
  /** "template:<id>" o "copy:<participación>". */
  source: z.string().max(100),
});

/** El GM crea la ficha de partida de un personaje (HIER-05). */
export async function createSheet(raw: z.input<typeof createInput>): Promise<SheetOutcome> {
  const parsed = createInput.safeParse(raw);
  if (!parsed.success) return failure(es.playerSheets.errors.generic);
  const { worldSlug, participationId, source } = parsed.data;
  const world = await getWorldContext(worldSlug);
  if (!world || world.myRole !== "gm") return failure(es.playerSheets.errors.onlyGm);
  const [kind, id] = source.split(":");
  const sourceId = id && z.uuid().safeParse(id).success ? id : null;
  if (!sourceId || (kind !== "template" && kind !== "copy")) {
    return failure(es.playerSheets.errors.generic);
  }

  // Dónde caen en el árbol: la carpeta de fichas al final del árbol (si hay que crearla) y la
  // ficha al final de la carpeta
  const supabase = await createSupabaseServerClient();
  const { data: participation } = await supabase
    .from("participations")
    .select("playthroughs(sheets_folder_id)")
    .eq("id", participationId)
    .maybeSingle();
  const folderId = participation?.playthroughs?.sheets_folder_id ?? null;
  const lastIn = async (parentId: string | null) => {
    let query = supabase
      .from("pages")
      .select("position")
      .eq("world_id", world.id)
      .order("position", { ascending: false })
      .limit(1);
    query = parentId ? query.eq("parent_id", parentId) : query.is("parent_id", null);
    const { data } = await query;
    return generateKeyBetween(data?.[0]?.position ?? null, null);
  };
  const [folderPosition, pagePosition] = await Promise.all([
    lastIn(null),
    folderId ? lastIn(folderId) : Promise.resolve("a0"),
  ]);

  const { error } = await supabase.rpc("create_participation_sheet", {
    p_participation_id: participationId,
    ...(kind === "template" ? { p_template_id: sourceId } : { p_copy_from: sourceId }),
    p_folder_position: folderPosition,
    p_page_position: pagePosition,
  });
  if (error) {
    if (error.message === "sheet_exists") return failure(es.playerSheets.errors.exists);
    return failure(
      error.code === "42501" ? es.playerSheets.errors.onlyGm : es.playerSheets.errors.generic,
    );
  }
  revalidatePath(`/w/${worldSlug}`, "layout");
  return { ok: true };
}

/** Los valores de los bloques de ficha de una página, para ponerlos al día en el editor del GM. */
export async function fetchSheetValues(
  pageId: string,
): Promise<{ id: string; content: Record<string, unknown> }[]> {
  if (!z.uuid().safeParse(pageId).success) return [];
  const blocks = await getPageBlocks(pageId);
  const sheet = new Set(["counter", "progress", "status_list"]);
  const found: { id: string; content: Record<string, unknown> }[] = [];
  const walk = (list: typeof blocks) =>
    list.forEach((block) => {
      if (sheet.has(block.type)) found.push({ id: block.id, content: block.content });
      walk(block.children);
    });
  walk(blocks);
  return found;
}
