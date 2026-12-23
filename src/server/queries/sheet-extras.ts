import "server-only";
import { gmNotesSchema, type GmNote } from "@/lib/sheets/gm-notes";
import {
  mergeChanges,
  type ResourceChange,
  resourceHistorySchema,
} from "@/lib/sheets/resource-history";
import { todosSchema, type SheetTodo } from "@/lib/sheets/todos";
import { readOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";

// Pendientes, historial de vida y maná y notas secretas del GM (A10). La base decide quién lee qué.

const args = (sheetId: string, asParticipation?: string) => ({
  p_sheet_id: sheetId,
  ...(asParticipation ? { p_as_participation: asParticipation } : {}),
});

/** Los pendientes del personaje; vacío para quien no es su dueño ni el GM. */
export async function getSheetTodos(
  sheetId: string,
  asParticipation?: string,
): Promise<SheetTodo[]> {
  const supabase = await createSupabaseServerClient();
  const data = await readOrThrow(
    supabase.rpc("get_sheet_todos", args(sheetId, asParticipation)),
    "getSheetTodos",
  );
  return todosSchema.catch([]).parse(data ?? []);
}

/** Los últimos cambios de los recursos de la cabecera; vacío para quien no es su dueño ni el GM. */
export async function getResourceHistory(
  sheetId: string,
  asParticipation?: string,
): Promise<ResourceChange[]> {
  const supabase = await createSupabaseServerClient();
  const data = await readOrThrow(
    supabase.rpc("get_sheet_resource_history", args(sheetId, asParticipation)),
    "getResourceHistory",
  );
  return mergeChanges(resourceHistorySchema.catch([]).parse(data ?? []));
}

/** Las notas secretas. Se piden solo para el GM fuera de «Ver como…»: a nadie más le llega ni la sección. */
export async function getSheetGmNotes(sheetId: string): Promise<GmNote[]> {
  const supabase = await createSupabaseServerClient();
  const data = await readOrThrow(
    supabase.rpc("get_sheet_gm_notes", { p_sheet_id: sheetId }),
    "getSheetGmNotes",
  );
  return gmNotesSchema.catch([]).parse(data ?? []);
}
