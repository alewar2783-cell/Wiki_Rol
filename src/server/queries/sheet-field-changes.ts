import "server-only";
import { type FieldChange, fieldChangesSchema } from "@/lib/sheets/field-changes";
import { readOrThrow } from "@/server/read";
import { createSupabaseServerClient } from "@/server/supabase";

/** Los cambios de campos que se pueden deshacer (A6). La base decide cuáles le llegan a cada uno. */
export async function getFieldChanges(sheetId: string): Promise<FieldChange[]> {
  const supabase = await createSupabaseServerClient();
  const data = await readOrThrow(
    supabase.rpc("get_sheet_field_changes", { p_sheet_id: sheetId }),
    "getFieldChanges",
  );
  return fieldChangesSchema.parse(data ?? []);
}
