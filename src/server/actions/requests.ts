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

const mentionInput = z.object({
  worldSlug: z.string().min(1).max(100),
  // "<bloque>:<código>": la firma opaca del "???" (F6.2); el servidor sabe adónde apunta
  ref: z.string().regex(/^[0-9a-f-]{36}:[0-9a-f]{32}$/i),
  message: z.string().trim().min(1).max(1000),
  evidence: z.array(z.uuid()).max(5),
});

/** Pide información sobre un enlace desconocido "???" (F6.5, REQ-01c). */
export async function createKnowledgeRequestFromMention(
  raw: z.input<typeof mentionInput>,
): Promise<RequestOutcome> {
  const parsed = mentionInput.safeParse(raw);
  if (!parsed.success) return failure(es.requests.errors.reason);
  const { worldSlug, ref, message, evidence } = parsed.data;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("create_knowledge_request_from_mention", {
    p_ref: ref,
    p_message: message,
    p_evidence_page_ids: evidence,
  });
  if (error) return failure(requestError(error));
  revalidatePath(`/w/${worldSlug}/solicitudes`);
  return { ok: true };
}

const eventInput = z.object({
  worldSlug: z.string().min(1).max(100),
  eventId: z.uuid(),
  message: z.string().trim().min(1).max(1000),
  evidence: z.array(z.uuid()).max(5),
});

/** Pide información sobre el «???» de un evento de la línea de tiempo (F11b). */
export async function createKnowledgeRequestFromEvent(
  raw: z.input<typeof eventInput>,
): Promise<RequestOutcome> {
  const parsed = eventInput.safeParse(raw);
  if (!parsed.success) return failure(es.requests.errors.reason);
  const { worldSlug, eventId, message, evidence } = parsed.data;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("request_from_event", {
    p_event_id: eventId,
    p_message: message,
    p_evidence_page_ids: evidence,
  });
  if (error) return failure(requestError(error));
  revalidatePath(`/w/${worldSlug}/solicitudes`);
  return { ok: true };
}

const questInput = z.object({
  worldSlug: z.string().min(1).max(100),
  // guid y no uuid: los ids fijos de los datos de ejemplo no cumplen los bits de versión
  playthroughId: z.guid(),
  questId: z.guid(),
  message: z.string().trim().min(1).max(1000),
  evidence: z.array(z.uuid()).max(5),
});

/**
 * Pide información sobre el «???» de una misión del diario (F11d). La base sabe a qué página apunta; una misión oculta,
 * descartada o de otra partida responde igual que una que no existe.
 */
export async function requestFromQuest(raw: z.input<typeof questInput>): Promise<RequestOutcome> {
  const parsed = questInput.safeParse(raw);
  if (!parsed.success) {
    const onMessage = parsed.error.issues.some((issue) => issue.path[0] === "message");
    return failure(onMessage ? es.requests.errors.reason : es.requests.errors.generic);
  }
  const { worldSlug, playthroughId, questId, message, evidence } = parsed.data;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("request_from_quest", {
    p_playthrough_id: playthroughId,
    p_quest_id: questId,
    p_message: message,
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

const resolveInput = z.object({
  worldSlug: z.string().min(1).max(100),
  requestId: z.uuid(),
  approve: z.boolean(),
  gmMessage: z.string().trim().max(1000),
  blockIds: z.array(z.uuid()).max(500),
  propertyIds: z.array(z.uuid()).max(200),
  imageIds: z.array(z.uuid()).max(50),
  audience: z.array(z.uuid()).max(50),
});

/**
 * El GM resuelve una solicitud (F6.4, REQ-02/03): revela lo marcado a quien elija (usando la
 * visibilidad de siempre) o la rechaza. La base añade lo que contiene a lo marcado y deja como
 * estaba lo que no se marcó.
 */
export async function resolveKnowledgeRequest(
  raw: z.input<typeof resolveInput>,
): Promise<RequestOutcome> {
  const parsed = resolveInput.safeParse(raw);
  if (!parsed.success) return failure(es.requests.errors.generic);
  const { worldSlug, requestId, approve, gmMessage, blockIds, propertyIds, imageIds, audience } =
    parsed.data;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("resolve_knowledge_request", {
    p_request_id: requestId,
    p_approve: approve,
    p_gm_message: gmMessage,
    p_block_ids: blockIds,
    p_property_ids: propertyIds,
    p_image_ids: imageIds,
    p_audience: audience,
  });
  if (error) {
    if (error.message === "nothing_chosen") return failure(es.requests.errors.nothingChosen);
    if (error.message === "already_resolved") return failure(es.requests.errors.alreadyResolved);
    if (error.code === "22023") return failure(es.requests.errors.audience);
    return failure(requestError(error));
  }
  revalidatePath(`/w/${worldSlug}`, "layout");
  return { ok: true };
}
