"use server";

import { es } from "@/i18n/es";
import { parseBlockOps } from "@/lib/blocks/schema";
import type { Json } from "@/lib/database.types";
import { createSupabaseServerClient } from "@/server/supabase";
import type { FormState } from "@/server/actions/worlds";

/**
 * Guarda una tanda de operaciones del editor en UNA transacción (ADR-003).
 * Nunca se reemplaza la página entera: quien no ve un bloque no puede borrarlo sin querer.
 */
export async function applyBlockOps(pageId: string, ops: unknown): Promise<FormState> {
  const parsed = parseBlockOps(ops);
  if (!parsed.ok) return { error: es.blocks.errors.invalid };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("apply_block_ops", {
    p_page_id: pageId,
    // Zod ya validó la forma; para TypeScript, el contenido libre de los bloques es Json
    p_ops: parsed.ops as unknown as Json,
  });
  if (!error) return { error: null };
  switch (error.code) {
    case "42501":
      // DIA-04: un jugador solo menciona páginas que ve (la base dice cuál fue el problema)
      return {
        error: error.message.includes("mencionar")
          ? es.journals.errors.hiddenMention
          : es.worlds.errors.onlyGm,
      };
    case "P0002":
      return { error: es.blocks.errors.notFound };
    case "23514":
      return { error: es.blocks.errors.badMove };
    default:
      return { error: es.worlds.errors.generic };
  }
}
