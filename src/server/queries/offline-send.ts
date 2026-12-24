import "server-only";
import { offlineText } from "@/i18n/offline";
import type { Json } from "@/lib/database.types";
import type { Modifier } from "@/lib/dice/roll-input";
import { docOf } from "@/lib/blocks/plain-text";
import { docOfText, isPlainDoc, journalLines, withText } from "@/lib/offline/journal-text";
import { createSupabaseServerClient } from "@/server/supabase";

// Guardar en el diario lo que se escribió sin conexión (T6b). Quién puede, dónde va y qué pasa si en la web cambió lo decide
// la base (receive_journal_send), en una sola transacción; acá solo se convierte el texto en bloques.

export type JournalSend = {
  id: string;
  participation: string;
  at: string;
  stamp: string;
  title: string;
  chapter: string | null;
  block: { id: string; seen: string } | null;
  text: string;
};

/** Lo que nunca va a poder guardarse: sin acceso, sin diario o un dato que la base no acepta. */
const REFUSED = /^(42501|P0001|22|23)/;

/** Un párrafo cambiado, con la negrita y los enlaces que ya tenía. Si no se puede leer, la base igual decide qué hacer. */
async function changedBlock(id: string, text: string) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("blocks").select("type, content").eq("id", id).maybeSingle();
  const before = docOf((data?.content ?? {}) as Record<string, unknown>);
  return [
    {
      type: "paragraph",
      rich: data && isPlainDoc(before) ? withText(before, text) : docOfText(text),
    },
  ];
}

/** Devuelve si quedó guardado. Lanza si no se pudo averiguar. */
export async function receiveJournalSend(send: JournalSend): Promise<boolean> {
  const blocks = send.block
    ? await changedBlock(send.block.id, send.text)
    : journalLines(send.text).map(({ type, text }) => ({ type, rich: docOfText(text) }));
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("receive_journal_send", {
    p_id: send.id,
    p_participation_id: send.participation,
    p_written_at: send.at,
    p_title: send.title,
    p_mark: offlineText.writtenOffline(send.stamp),
    p_blocks: blocks as unknown as Json,
    ...(send.chapter ? { p_page_id: send.chapter } : {}),
    ...(send.block ? { p_block_id: send.block.id, p_seen: send.block.seen } : {}),
  });
  if (!error) return true;
  if (REFUSED.test(error.code)) return false;
  throw new Error("offline.enviar", { cause: error });
}

export type ChangeResult = { id: string; result: "applied" | "changed" | "confirm" | "failed" };

/**
 * Aplica los cambios de una ficha hechos sin conexión (T6c), en orden y en una sola transacción: la base usa las mismas funciones
 * que la web. Si ya no tiene acceso a la ficha, ninguno se pudo aplicar. Lanza si no se pudo averiguar.
 */
export async function receiveSheetChanges(
  sheet: string,
  changes: { id: string }[],
): Promise<ChangeResult[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("receive_sheet_sends", {
    p_sheet_id: sheet,
    p_changes: changes as unknown as Json,
  });
  if (!error) return data as unknown as ChangeResult[];
  if (REFUSED.test(error.code)) return changes.map(({ id }) => ({ id, result: "failed" }));
  throw new Error("offline.cambios", { cause: error });
}

/** Guarda una tirada hecha sin conexión (T6d). Devuelve si está en el registro. Lanza si no se pudo averiguar. */
export async function receiveOfflineRoll(roll: {
  id: string;
  participation: string;
  at: string;
  label: string;
  formula: string;
  expression: string;
  modifiers: Modifier[];
  dice: number[][];
  visibility: "all" | "private";
}): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("receive_offline_roll", {
    p_id: roll.id,
    p_participation_id: roll.participation,
    p_rolled_at: roll.at,
    p_expression: roll.expression,
    p_dice: roll.dice,
    p_original_formula: roll.formula,
    p_source_label: roll.label,
    p_modifiers: roll.modifiers as unknown as Json,
    p_visibility: roll.visibility,
  });
  if (!error) return true;
  if (REFUSED.test(error.code)) return false;
  throw new Error("offline.tiradas", { cause: error });
}
