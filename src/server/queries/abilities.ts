import "server-only";
import type { SheetAbilities } from "@/lib/sheets/abilities";
import { createSupabaseServerClient } from "@/server/supabase";

/** Las habilidades de una ficha, según quién mira. Null si no las puede ver. */
export async function getSheetAbilities(
  sheetId: string,
  asParticipation?: string,
): Promise<SheetAbilities | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("get_sheet_abilities", {
    p_sheet_id: sheetId,
    ...(asParticipation ? { p_as_participation: asParticipation } : {}),
  });
  return (data as unknown as SheetAbilities | null) ?? null;
}
