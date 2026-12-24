import "server-only";
import { type SheetDefinition, sheetDefinitionSchema } from "@/lib/sheets/definition";
import { fieldDisplay, sheetVariables, type SheetView } from "@/lib/sheets/variables";
import { readOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";

/** Un molde de ficha. Solo los ve el GM: para los demás la lista llega vacía. */
export type SheetTemplateOption = { id: string; name: string };

/** Los moldes del mundo, con el predeterminado primero. */
export async function getSheetTemplateOptions(worldId: string): Promise<SheetTemplateOption[]> {
  const supabase = await createSupabaseServerClient();
  const [{ data: templates }, { data: world }] = await Promise.all([
    supabase
      .from("sheet_templates")
      .select("id, name")
      .eq("world_id", worldId)
      .eq("kind", "character")
      .order("name"),
    supabase.from("worlds").select("default_sheet_template_id").eq("id", worldId).maybeSingle(),
  ]);
  const list = templates ?? [];
  const isDefault = (id: string) => id === world?.default_sheet_template_id;
  return [...list.filter((t) => isDefault(t.id)), ...list.filter((t) => !isDefault(t.id))];
}

/** Un molde completo, para el editor (solo el GM). */
export type SheetTemplate = {
  id: string;
  name: string;
  preset: string | null;
  /** De personaje o de mini-ficha. */
  kind: "character" | "mini";
  version: number;
  isDefault: boolean;
  definition: SheetDefinition;
};

export async function getSheetTemplates(worldId: string): Promise<SheetTemplate[]> {
  const supabase = await createSupabaseServerClient();
  const [{ data: templates }, { data: world }] = await Promise.all([
    supabase
      .from("sheet_templates")
      .select("id, name, preset, kind, version, definition")
      .eq("world_id", worldId)
      .order("name"),
    supabase.from("worlds").select("default_sheet_template_id").eq("id", worldId).maybeSingle(),
  ]);
  return (templates ?? []).map((template) => ({
    id: template.id,
    name: template.name,
    preset: template.preset,
    kind: template.kind === "mini" ? "mini" : "character",
    version: template.version,
    isDefault: template.id === world?.default_sheet_template_id,
    definition: sheetDefinitionSchema.parse(template.definition),
  }));
}

/** Una ficha de la lista del mundo (solo el GM ve todas). */
export type WorldSheetItem = {
  sheetId: string;
  templateId: string | null;
  characterName: string;
  playthroughId: string;
  playthroughName: string;
  /** Su molde cambió después de la última vez que se le aplicó. */
  outdated: boolean;
};

export async function getWorldSheetList(worldId: string): Promise<WorldSheetItem[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("character_sheets")
    .select(
      `id, template_id, applied_version,
       sheet_templates ( version ),
       participations!character_sheets_participation_id_world_id_fkey ( playthrough_id, playthroughs ( name ), characters ( name ) )`,
    )
    .eq("world_id", worldId)
    .eq("kind", "character");
  return (data ?? [])
    .map((row) => ({
      sheetId: row.id,
      templateId: row.template_id,
      characterName: row.participations?.characters?.name ?? "—",
      playthroughId: row.participations?.playthrough_id ?? "",
      playthroughName: row.participations?.playthroughs?.name ?? "—",
      outdated: (row.sheet_templates?.version ?? 0) > row.applied_version,
    }))
    .sort(
      (a, b) =>
        a.playthroughName.localeCompare(b.playthroughName) ||
        a.characterName.localeCompare(b.characterName),
    );
}

/** Cuántas mini-fichas en uso y modelos del catálogo salieron de cada plantilla (solo el GM los ve todos). */
export async function getMiniTemplateUse(worldId: string): Promise<Record<string, number>> {
  const supabase = await createSupabaseServerClient();
  const rows = await readOrThrow(
    supabase
      .from("character_sheets")
      .select("template_id")
      .eq("world_id", worldId)
      .neq("kind", "character")
      .is("dismissed_at", null)
      .not("template_id", "is", null),
    "getMiniTemplateUse",
  );
  const use: Record<string, number> = {};
  for (const { template_id: id } of rows ?? []) if (id) use[id] = (use[id] ?? 0) + 1;
  return use;
}

export type WorldSheets = {
  playthroughId: string;
  playthroughName: string;
  rows: {
    sheetId: string;
    characterName: string;
    playerName: string | null;
    level: string | null;
    resources: { label: string; current: string; max: string }[];
    outdated: boolean;
  }[];
};

/** La tabla de fichas del GM, por partida, con el nivel y los recursos ya calculados. */
export async function getWorldSheets(worldId: string): Promise<WorldSheets[]> {
  const list = await getWorldSheetList(worldId);
  const sheets = await Promise.all(list.map((item) => getSheet(item.sheetId)));
  const byPlaythrough = new Map<string, WorldSheets>();
  list.forEach((item, index) => {
    const sheet = sheets[index];
    if (!sheet) return;
    const variables = sheetVariables(sheet.fields, []);
    const shown = (field: (typeof sheet.fields)[number]) => {
      const display = fieldDisplay(field, variables);
      return display.kind === "value" ? display.text : null;
    };
    const hud = new Set(sheet.modules.filter((m) => m.group === "hud").map((m) => m.id));
    const level = sheet.fields.find((field) => field.key === "nivel");
    const group = byPlaythrough.get(item.playthroughId) ?? {
      playthroughId: item.playthroughId,
      playthroughName: item.playthroughName,
      rows: [],
    };
    group.rows.push({
      sheetId: item.sheetId,
      characterName: item.characterName,
      playerName: sheet.character.playerName,
      level: (level && shown(level)) ?? null,
      resources: sheet.fields
        .filter((field) => field.kind === "resource" && hud.has(field.moduleId))
        .map((field) => {
          const [current = "—", max = "—"] = (shown(field) ?? "").split("/");
          return { label: field.label, current, max };
        }),
      outdated: item.outdated,
    });
    byPlaythrough.set(item.playthroughId, group);
  });
  return [...byPlaythrough.values()];
}

/** Una ficha, con lo que quien mira puede ver (null si no puede ver nada). */
export async function getSheet(
  sheetId: string,
  asParticipation?: string,
): Promise<SheetView | null> {
  const supabase = await createSupabaseServerClient();
  const data = await readOrThrow(
    supabase.rpc("get_sheet", {
      p_sheet_id: sheetId,
      ...(asParticipation ? { p_as_participation: asParticipation } : {}),
    }),
    "getSheet",
  );
  return (data as SheetView | null) ?? null;
}

/** El nombre de la partida de una ficha; nulo si quien mira no la ve (lo decide la base). */
export async function getPlaythroughName(playthroughId: string | null): Promise<string | null> {
  if (!playthroughId) return null;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("playthroughs")
    .select("name")
    .eq("id", playthroughId)
    .maybeSingle();
  return data?.name ?? null;
}

/** Las variables que usan fórmulas visibles pero quien mira no puede ver (🔒). */
export async function getSheetLockedVariables(
  sheetId: string,
  asParticipation?: string,
): Promise<string[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("get_sheet_locked_variables", {
    p_sheet_id: sheetId,
    ...(asParticipation ? { p_as_participation: asParticipation } : {}),
  });
  return data ?? [];
}

/** De estas páginas, cuáles son la de una ficha: la página → su ficha. Solo las que quien mira puede ver. */
export async function getSheetIdsOfPages(pageIds: string[]): Promise<Map<string, string>> {
  if (pageIds.length === 0) return new Map();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("character_sheets")
    .select("id, page_id")
    .in("page_id", pageIds);
  return new Map((data ?? []).flatMap((row) => (row.page_id ? [[row.page_id, row.id]] : [])));
}

/** La ficha cuya página de notas es esta, si quien mira puede verla. */
export async function getSheetIdOfPage(pageId: string): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("character_sheets")
    .select("id")
    .eq("page_id", pageId)
    .maybeSingle();
  return data?.id ?? null;
}
