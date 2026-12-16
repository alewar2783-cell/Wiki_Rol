import "server-only";
import { es } from "@/i18n/es";
import type { PropertyType } from "@/lib/infobox/schema";
import { valueText as formatValue } from "@/lib/infobox/values";
import { calendarFields, getCalendarFinder } from "@/server/queries/calendars";
import { createSupabaseServerClient } from "@/server/supabase";

// Solicitudes de conocimiento (F6.3). La base devuelve solo las mías y, de cada una, lo que
// hoy puedo ver: el título de la página o nada (la pantalla pone "???"), nunca texto oculto.

export type RequestStatus = "pending" | "approved" | "partially_approved" | "rejected";

export type MyRequest = {
  id: string;
  status: RequestStatus;
  message: string;
  gmMessage: string | null;
  createdAt: string;
  resolvedAt: string | null;
  participationLabel: string;
  /** null: hoy no ves esa página (se muestra "???"). */
  page: { id: string; title: string } | null;
  sourceSnippet: string | null;
  /** Título del evento de la línea de tiempo desde donde se pidió, si hoy lo ves. */
  sourceEvent: string | null;
  /** Título de la misión del diario desde donde se pidió, si hoy la ves. */
  sourceQuest: string | null;
  evidence: { id: string; title: string }[];
};

export const MAX_PENDING_REQUESTS = 5; // K-03 (la base usa el mismo número)

export async function getMyRequests(worldId: string): Promise<MyRequest[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("my_knowledge_requests", { p_world_id: worldId });
  return (data ?? []).map((row) => ({
    id: row.id,
    status: row.status,
    message: row.message,
    gmMessage: row.gm_message,
    createdAt: row.created_at,
    resolvedAt: row.resolved_at,
    participationLabel: row.participation_label,
    page: row.page_id && row.page_title ? { id: row.page_id, title: row.page_title } : null,
    sourceSnippet: row.source_snippet,
    sourceEvent: row.source_event,
    sourceQuest: row.source_quest,
    evidence: Array.isArray(row.evidence) ? (row.evidence as { id: string; title: string }[]) : [],
  }));
}

// ── Bandeja del GM (F6.4) ───────────────────────────────────────────────

export type GmRequest = {
  id: string;
  status: RequestStatus;
  message: string;
  gmMessage: string | null;
  createdAt: string;
  resolvedAt: string | null;
  participationLabel: string;
  playerName: string | null;
  page: { id: string; title: string };
  /** Título del evento de la línea de tiempo desde donde se pidió. */
  sourceEvent: string | null;
  /** Título de la misión del diario desde donde se pidió. */
  sourceQuest: string | null;
};

/** Todas las solicitudes del mundo (la base solo se las da al GM). Pendientes primero. */
export async function getGmRequests(worldId: string): Promise<GmRequest[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("gm_knowledge_requests", { p_world_id: worldId });
  return (data ?? []).map((row) => ({
    id: row.id,
    status: row.status,
    message: row.message,
    gmMessage: row.gm_message,
    createdAt: row.created_at,
    resolvedAt: row.resolved_at,
    participationLabel: row.participation_label,
    playerName: row.player_name,
    page: { id: row.page_id, title: row.page_title },
    sourceEvent: row.source_event,
    sourceQuest: row.source_quest,
  }));
}

export type ReviewBlock = {
  id: string;
  parentId: string | null;
  type: string;
  depth: number;
  text: string;
  known: boolean;
};

export type RequestReview = {
  request: {
    id: string;
    status: RequestStatus;
    message: string;
    gmMessage: string | null;
    createdAt: string;
    resolvedAt: string | null;
    participationId: string;
    participationLabel: string;
    playerName: string | null;
    sourceBlockId: string | null;
    targetBlockId: string | null;
    evidence: { id: string; title: string }[];
  };
  page: { id: string; title: string; known: boolean; deleted: boolean };
  playthrough: { id: string; name: string };
  participations: { id: string; label: string }[];
  blocks: ReviewBlock[];
  properties: {
    id: string;
    label: string;
    value: string | null;
    known: boolean;
    revealable: boolean;
  }[];
  images: { id: string; label: string; known: boolean }[];
};

const valueText = (value: unknown): string | null => {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  for (const key of ["text", "number", "option_id", "checked"]) {
    if (record[key] !== undefined && record[key] !== null) return String(record[key]);
  }
  return null;
};

/**
 * El texto de las fechas de la revisión, por id de propiedad. La función de la base no manda el
 * tipo ni la configuración, así que se leen aparte (solo si algún valor parece una fecha).
 */
async function dateTexts(properties: RawReview["properties"]) {
  const texts = new Map<string, string | null>();
  const ids = properties.flatMap((property) =>
    property.value && typeof property.value === "object" && "day" in property.value
      ? [property.id]
      : [],
  );
  if (ids.length === 0) return texts;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("property_definitions")
    .select("id, world_id, type, config")
    .in("id", ids);
  if (error) {
    console.error("property_definitions", error.code, error.message);
    for (const property of properties.filter((one) => ids.includes(one.id))) {
      const { day } = property.value as { day: unknown };
      texts.set(property.id, typeof day === "number" ? es.calendar.date.unavailable : null);
    }
    return texts;
  }
  const find = await getCalendarFinder(data?.[0]?.world_id ?? null);
  for (const row of data ?? []) {
    const value = properties.find((property) => property.id === row.id)?.value;
    const { calendar, calendarError } = calendarFields(row.type, row.config, find);
    texts.set(
      row.id,
      formatValue(
        row.type as PropertyType,
        [],
        value as Record<string, unknown>,
        undefined,
        calendarError ? undefined : calendar,
      ),
    );
  }
  return texts;
}

/**
 * De dónde salió la solicitud (REQ-08), solo para el GM: el evento de la línea de tiempo (F11b) o el
 * bloque, con su página real; puede estar en otra página que la pedida: el "???" estaba en otro
 * sitio (F6.5).
 */
export async function getRequestSource(
  requestId: string,
): Promise<
  | { eventTitle: string }
  | { questTitle: string }
  | { pageId: string; pageTitle: string; text: string }
  | null
> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.rpc("knowledge_request_source", { p_request_id: requestId });
  if (!data || typeof data !== "object") return null;
  const row = data as {
    event_title?: string;
    quest_title?: string;
    page_id: string;
    page_title: string;
    text: string | null;
  };
  if (row.event_title) return { eventTitle: row.event_title };
  if (row.quest_title) return { questTitle: row.quest_title };
  return { pageId: row.page_id, pageTitle: row.page_title, text: row.text ?? "" };
}

/** Lo que devuelve knowledge_request_review (columnas en snake_case). */
type RawReview = {
  request: {
    id: string;
    status: RequestStatus;
    message: string;
    gm_message: string | null;
    created_at: string;
    resolved_at: string | null;
    participation_id: string;
    participation_label: string;
    player_name: string | null;
    source_block_id: string | null;
    target_block_id: string | null;
    evidence: { id: string; title: string }[] | null;
  };
  page: RequestReview["page"];
  playthrough: RequestReview["playthrough"];
  participations: RequestReview["participations"] | null;
  blocks: {
    id: string;
    parent_id: string | null;
    type: string;
    depth: number;
    text: string | null;
    known: boolean;
  }[];
  properties: {
    id: string;
    label: string;
    value: unknown;
    known: boolean;
    revealable: boolean;
  }[];
  images: RequestReview["images"] | null;
};

/** Una solicitud con la página entera, marcando lo que ese personaje aún no ve (REQ-02). */
export async function getRequestReview(requestId: string): Promise<RequestReview | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("knowledge_request_review", {
    p_request_id: requestId,
  });
  if (error || !data || typeof data !== "object") return null;
  const raw = data as unknown as RawReview;
  const { request } = raw;
  const dates = await dateTexts(raw.properties ?? []);
  return {
    request: {
      id: request.id,
      status: request.status,
      message: request.message,
      gmMessage: request.gm_message,
      createdAt: request.created_at,
      resolvedAt: request.resolved_at,
      participationId: request.participation_id,
      participationLabel: request.participation_label,
      playerName: request.player_name,
      sourceBlockId: request.source_block_id,
      targetBlockId: request.target_block_id,
      evidence: request.evidence ?? [],
    },
    page: raw.page,
    playthrough: raw.playthrough,
    participations: raw.participations ?? [],
    blocks: (raw.blocks ?? []).map((block) => ({
      id: block.id,
      parentId: block.parent_id,
      type: block.type,
      depth: block.depth,
      text: block.text ?? "",
      known: block.known,
    })),
    properties: (raw.properties ?? []).map((property) => ({
      id: property.id,
      label: property.label,
      value: dates.has(property.id) ? dates.get(property.id)! : valueText(property.value),
      known: property.known,
      revealable: property.revealable,
    })),
    images: raw.images ?? [],
  };
}
