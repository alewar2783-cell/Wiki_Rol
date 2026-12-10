import "server-only";
import type { RawChange } from "@/lib/history/summary";
import { calendarFields, getCalendarFinder } from "@/server/queries/calendars";
import { createSupabaseServerClient } from "@/server/supabase";

/** Un punto de guardado de la página, con sus cambios respecto al anterior. */
export type SavePoint = {
  id: string;
  label: string | null;
  kind: "checkpoint" | "restore";
  createdAt: string;
  actor: string | null;
  changes: RawChange[];
};

export type PageHistory = {
  hasUnsaved: boolean;
  points: SavePoint[];
};

/** Historial de una página (AUDIT-04). Solo el GM: el "antes/después" puede tener secretos. */
export async function getPageHistory(pageId: string): Promise<PageHistory> {
  const supabase = await createSupabaseServerClient();
  const [history, unsaved] = await Promise.all([
    supabase.rpc("get_page_history", { p_page_id: pageId }),
    supabase.rpc("page_has_unsaved_changes", { p_page_id: pageId }),
  ]);
  const rows = Array.isArray(history.data) ? (history.data as Record<string, unknown>[]) : [];
  await addCalendars(
    pageId,
    rows.flatMap((row) => (Array.isArray(row.changes) ? (row.changes as RawChange[]) : [])),
  );
  return {
    hasUnsaved: unsaved.data === true,
    points: rows.map((row) => ({
      id: String(row.id),
      label: typeof row.label === "string" ? row.label : null,
      kind: row.kind === "restore" ? "restore" : "checkpoint",
      createdAt: String(row.created_at),
      actor: typeof row.actor === "string" ? row.actor : null,
      changes: Array.isArray(row.changes) ? (row.changes as RawChange[]) : [],
    })),
  };
}

/** A cada cambio de una fecha le pone su calendario, para poder escribirla. */
async function addCalendars(pageId: string, changes: RawChange[]) {
  const dates = changes.flatMap((change) =>
    change.property?.type === "date" ? [change.property] : [],
  );
  if (dates.length === 0) return;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("pages").select("world_id").eq("id", pageId).maybeSingle();
  const find = await getCalendarFinder(data?.world_id ?? null);
  for (const property of dates) {
    const { calendar, calendarError } = calendarFields("date", property.config, find);
    property.calendar = calendarError ? undefined : calendar;
  }
}
