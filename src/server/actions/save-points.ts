"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { es } from "@/i18n/es";
import { createSupabaseServerClient } from "@/server/supabase";
import type { FormState } from "@/server/actions/worlds";

const labelSchema = z.string().trim().max(100);

/**
 * Botón "Guardar" / Ctrl+S (ED-13b): crea un punto de guardado de la página. Los autoguardados
 * desde el punto anterior pasan a ser de este y se compactan por fila (AUDIT-08).
 */
export async function createSavePoint(pageId: string, label: string): Promise<FormState> {
  const parsed = labelSchema.safeParse(label);
  if (!parsed.success) return { error: es.savePoints.failed };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("create_save_point", {
    p_page_id: pageId,
    p_label: parsed.data,
  });
  if (error)
    return { error: error.code === "42501" ? es.worlds.errors.onlyGm : es.savePoints.failed };
  refresh();
  return { error: null };
}

/** Volver la página a un punto de guardado (ROLL-01, solo el GM). */
export async function restoreSavePoint(formData: FormData): Promise<void> {
  const batchId = formData.get("batchId");
  if (typeof batchId !== "string") return;
  const supabase = await createSupabaseServerClient();
  await supabase.rpc("restore_save_point", { p_batch_id: batchId });
  refresh();
}
