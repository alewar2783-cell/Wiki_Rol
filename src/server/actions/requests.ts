"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { es } from "@/i18n/es";
import { createSupabaseServerClient } from "@/server/supabase";

// Solicitudes de conocimiento (F6.3, REQ-01). La base comprueba todo: que la página y la parte
// se ven, que las pruebas son entradas de tu diario y el máximo de 5 pendientes (K-03).

export type RequestOutcome = { ok: true } | { ok: false; error: string };

const failure = (error: string): RequestOutcome => ({ ok: false, error });

function requestError(error: { code?: string; message?: string }): string {
  switch (error.code) {
    case "P0001":
      if (error.message === "too_many") return es.requests.errors.tooMany;
      if (error.message === "duplicate") return es.requests.errors.duplicate;
      if (error.message === "no_active") return es.requests.errors.noActive;
      return es.requests.errors.generic;
    case "22023":
      return error.message?.includes("pruebas")
        ? es.requests.errors.evidence
        : es.requests.errors.reason;
    case "P0002":
      return es.requests.errors.notFound;
    case "42501":
      return es.requests.errors.onlyPlayers;
    default:
      return es.requests.errors.generic;
  }
}

const createInput = z.object({
  worldSlug: z.string().min(1).max(100),
  pageId: z.uuid(),
  message: z.string().trim().min(1).max(1000),
  sourceBlockId: z.uuid().nullable(),
  evidence: z.array(z.uuid()).max(5),
});

/** Pide información sobre una página o una parte de ella. */
export async function createKnowledgeRequest(
  raw: z.input<typeof createInput>,
): Promise<RequestOutcome> {
  const parsed = createInput.safeParse(raw);
  if (!parsed.success) return failure(es.requests.errors.reason);
  const { worldSlug, pageId, message, sourceBlockId, evidence } = parsed.data;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("create_knowledge_request", {
    p_page_id: pageId,
    p_message: message,
    ...(sourceBlockId ? { p_source_block_id: sourceBlockId } : {}),
    p_evidence_page_ids: evidence,
  });
  if (error) return failure(requestError(error));
  revalidatePath(`/w/${worldSlug}/solicitudes`);
  return { ok: true };
}

const withdrawInput = z.object({ worldSlug: z.string().min(1).max(100), requestId: z.uuid() });

/** Retira una solicitud pendiente. */
export async function withdrawKnowledgeRequest(
  raw: z.input<typeof withdrawInput>,
): Promise<RequestOutcome> {
  const parsed = withdrawInput.safeParse(raw);
  if (!parsed.success) return failure(es.requests.errors.generic);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("withdraw_knowledge_request", {
    p_request_id: parsed.data.requestId,
  });
  if (error) return failure(requestError(error));
  revalidatePath(`/w/${parsed.data.worldSlug}/solicitudes`);
  return { ok: true };
}
