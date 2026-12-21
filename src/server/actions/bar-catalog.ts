"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { es } from "@/i18n/es";
import type { Json } from "@/lib/database.types";
import { cleanBarList, MAX_BAR_LABEL, MAX_BARS } from "@/lib/sheets/bar-catalog";
import { getWorldContext } from "@/server/queries/worlds";
import { createSupabaseServerClient } from "@/server/supabase";

export type BarCatalogOutcome = { ok: true } | { ok: false; error: string };

const input = z.object({
  worldSlug: z.string().min(1).max(100),
  labels: z.array(z.string().trim().min(1).max(MAX_BAR_LABEL)).max(MAX_BARS),
});

/**
 * Guarda la lista de barras del mundo. Solo el GM: la base lo exige (worlds solo lo cambia el GM)
 * y aquí se mira antes para dar un mensaje claro. Las demás claves de los ajustes no se tocan.
 */
export async function setBarCatalog(raw: z.input<typeof input>): Promise<BarCatalogOutcome> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: es.sheets.bars.errors.invalid };
  const world = await getWorldContext(parsed.data.worldSlug);
  if (!world || world.myRole !== "gm") return { ok: false, error: es.sheets.bars.errors.notGm };
  const supabase = await createSupabaseServerClient();
  const { data, error: readError } = await supabase
    .from("worlds")
    .select("settings")
    .eq("id", world.id)
    .maybeSingle();
  if (readError || !data) return { ok: false, error: es.sheets.bars.errors.generic };
  const settings =
    data.settings && typeof data.settings === "object" && !Array.isArray(data.settings)
      ? data.settings
      : {};
  const { error } = await supabase
    .from("worlds")
    .update({
      settings: { ...settings, sheetBars: cleanBarList(parsed.data.labels) } as NonNullable<Json>,
    })
    .eq("id", world.id);
  if (error) return { ok: false, error: es.sheets.bars.errors.generic };
  refresh();
  return { ok: true };
}
