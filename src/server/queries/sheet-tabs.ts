import "server-only";
import { type CustomTab, pageIdsOf, readCustomTabs } from "@/lib/sheets/custom-tabs";
import { createSupabaseServerClient } from "@/server/supabase";

/**
 * Las pestañas propias de una ficha y las páginas de sus bloques que de verdad son de esa ficha.
 * La base decide quién: a un compañero le llega todo vacío.
 */
export async function getSheetTabs(
  sheetId: string,
): Promise<{ tabs: CustomTab[]; pageIds: string[] }> {
  const supabase = await createSupabaseServerClient();
  const [tabs, pages] = await Promise.all([
    supabase.rpc("get_sheet_tabs", { p_sheet_id: sheetId }),
    supabase.rpc("get_sheet_tab_page_ids", { p_sheet_id: sheetId }),
  ]);
  const list = tabs.error ? [] : readCustomTabs(tabs.data);
  const own = new Set(pages.error ? [] : (pages.data ?? []));
  // El id que está en el bloque lo escribió el jugador: solo vale si es una página viva de esta ficha
  const used = list.flatMap((tab) => pageIdsOf(tab.blocks)).filter((id) => own.has(id));
  return { tabs: list, pageIds: [...new Set(used)] };
}
