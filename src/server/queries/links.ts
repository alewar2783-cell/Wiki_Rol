import "server-only";
import { createSupabaseServerClient } from "@/server/supabase";

/**
 * Un bloque que menciona a la página, con su texto (las menciones ya leídas como título o ???),
 * o una relación de la Infobox (blockId null; el texto es el nombre de la propiedad).
 */
export type Backlink = { blockId: string | null; snippet: string; knownByActive: boolean };

/** Una página que menciona a esta, con los bloques desde donde lo hace (NAV-03). */
export type BacklinkGroup = {
  pageId: string;
  title: string;
  icon: string | null;
  mentions: Backlink[];
};

/**
 * Las páginas que mencionan a esta (get_page_backlinks): solo aparecen las menciones cuyo
 * bloque puede ver quien pregunta. `viewAs`: "Ver como…" del GM (ROLE-08).
 */
export async function getPageBacklinks(
  pageId: string,
  viewAs?: string | null,
): Promise<BacklinkGroup[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("get_page_backlinks", {
    p_page_id: pageId,
    ...(viewAs ? { p_as_participation: viewAs } : {}),
  });
  const groups = new Map<string, BacklinkGroup>();
  for (const row of data ?? []) {
    let group = groups.get(row.source_page_id);
    if (!group) {
      group = {
        pageId: row.source_page_id,
        title: row.source_title,
        icon: row.source_icon,
        mentions: [],
      };
      groups.set(row.source_page_id, group);
    }
    group.mentions.push({
      blockId: row.block_id,
      snippet: row.snippet,
      knownByActive: row.known_by_active,
    });
  }
  return [...groups.values()];
}
