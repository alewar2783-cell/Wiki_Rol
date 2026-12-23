"use server";

import { z } from "zod";
import { es } from "@/i18n/es";
import { type CustomTab, customTabsSchema } from "@/lib/sheets/custom-tabs";
import type { Json } from "@/lib/database.types";
import { type Arrangement, readArrangement } from "@/lib/sheets/arrangement";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

// Los recordatorios de la ficha: personales, los ven solo el dueño y el GM. La base decide quién;
// a un compañero le devuelve una lista vacía y no puede escribir.

export type RemindersOutcome = { ok: true; reminders: string[] } | { ok: false; error: string };

const input = z.object({ worldSlug: z.string().min(1).max(100), sheetId: z.uuid() });
const listSchema = z.array(z.string().trim().min(1).max(200)).max(30);

const fail = () => ({ ok: false as const, error: es.sheets.reminders.failed });

export async function loadReminders(raw: z.input<typeof input>): Promise<RemindersOutcome> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return fail();
  const world = await getWorldContext(parsed.data.worldSlug);
  if (!world) return fail();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_sheet_reminders", {
    p_sheet_id: parsed.data.sheetId,
  });
  const list = listSchema.safeParse(data);
  if (error || !list.success) return fail();
  return { ok: true, reminders: list.data };
}

export async function saveReminders(
  raw: z.input<typeof input> & { reminders: string[] },
): Promise<RemindersOutcome> {
  const parsed = input.extend({ reminders: listSchema }).safeParse(raw);
  if (!parsed.success) return fail();
  const world = await getWorldContext(parsed.data.worldSlug);
  if (!world || (await getViewAs(world))) return fail();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_sheet_reminders", {
    p_sheet_id: parsed.data.sheetId,
    p_reminders: parsed.data.reminders,
  });
  if (error) return fail();
  return { ok: true, reminders: parsed.data.reminders };
}

// Las pestañas propias (bloques que arma el jugador). Mismo permiso: dueño y GM.

export type TabsOutcome = { ok: true; tabs: CustomTab[] } | { ok: false; error: string };

export async function saveCustomTabs(
  raw: z.input<typeof input> & { tabs: unknown },
): Promise<TabsOutcome> {
  const parsed = input.extend({ tabs: customTabsSchema }).safeParse(raw);
  if (!parsed.success) return fail();
  const world = await getWorldContext(parsed.data.worldSlug);
  if (!world || (await getViewAs(world))) return fail();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_sheet_tabs", {
    p_sheet_id: parsed.data.sheetId,
    p_tabs: parsed.data.tabs,
  });
  if (error) return fail();
  return { ok: true, tabs: parsed.data.tabs };
}

// Las páginas del bloque «Página»

export type TabPageOutcome = { ok: true; pageId: string } | { ok: false; error: string };

const pageFail = () => ({ ok: false as const, error: es.sheets.customTabs.failed });

/** El cliente de quien puede cambiar la ficha; nulo en «Ver como…». */
async function writer(worldSlug: string) {
  const world = await getWorldContext(worldSlug);
  if (!world || (await getViewAs(world))) return null;
  return createSupabaseServerClient();
}

export async function createTabPage(
  raw: z.input<typeof input> & { title: string },
): Promise<TabPageOutcome> {
  const parsed = input.extend({ title: z.string().max(200) }).safeParse(raw);
  if (!parsed.success) return pageFail();
  const supabase = await writer(parsed.data.worldSlug);
  if (!supabase) return pageFail();
  const { data, error } = await supabase.rpc("create_sheet_tab_page", {
    p_sheet_id: parsed.data.sheetId,
    p_title: parsed.data.title,
  });
  if (error || !data) return pageFail();
  return { ok: true, pageId: data };
}

const pagesInput = z.object({
  worldSlug: z.string().min(1).max(100),
  pageIds: z.array(z.uuid()).min(1).max(30),
});

/** Si alguna de estas páginas tiene algo escrito: antes de quitarlas se pregunta. */
export async function tabPagesHaveContent(raw: z.input<typeof pagesInput>): Promise<boolean> {
  const parsed = pagesInput.safeParse(raw);
  if (!parsed.success) return false;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("blocks")
    .select("type, content")
    .in("page_id", parsed.data.pageIds)
    .is("deleted_at", null);
  // Si no se pudo mirar, mejor preguntar
  if (error) return true;
  return data.some((block) => block.type !== "paragraph" || hasText(block.content));
}

/** Un párrafo vacío no tiene ningún texto ni mención adentro. */
function hasText(content: unknown): boolean {
  return /"(text|id|label)":"[^"]/.test(JSON.stringify(content ?? {}));
}

export async function trashTabPages(raw: z.input<typeof pagesInput>): Promise<boolean> {
  const parsed = pagesInput.safeParse(raw);
  if (!parsed.success) return false;
  const supabase = await writer(parsed.data.worldSlug);
  if (!supabase) return false;
  const done = await Promise.all(
    parsed.data.pageIds.map((pageId) =>
      supabase.rpc("trash_sheet_tab_page", { p_page_id: pageId }),
    ),
  );
  return done.every((one) => !one.error);
}

// El acomodo de la ficha (vistas, orden y lo que se oculta de la vista). Mismo permiso: dueño y GM.

export type ArrangementOutcome =
  { ok: true; arrangement: Arrangement } | { ok: false; error: string };

export async function loadArrangement(raw: z.input<typeof input>): Promise<ArrangementOutcome> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return fail();
  const world = await getWorldContext(parsed.data.worldSlug);
  if (!world) return fail();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_sheet_layout", {
    p_sheet_id: parsed.data.sheetId,
  });
  if (error) return fail();
  return { ok: true, arrangement: readArrangement(data) };
}

export async function saveArrangement(
  raw: z.input<typeof input> & { arrangement: unknown },
): Promise<ArrangementOutcome> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return fail();
  const arrangement = readArrangement(raw.arrangement);
  const world = await getWorldContext(parsed.data.worldSlug);
  if (!world || (await getViewAs(world))) return fail();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_sheet_layout", {
    p_sheet_id: parsed.data.sheetId,
    p_layout: arrangement as unknown as Json,
  });
  if (error) return fail();
  return { ok: true, arrangement };
}
