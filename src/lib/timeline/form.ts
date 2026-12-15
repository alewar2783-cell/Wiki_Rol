import type { Calendar, Precision } from "@/engines/calendar";
import { eventSpan } from "@/engines/timeline";
import { es } from "@/i18n/es";
import type { DateValue } from "@/lib/infobox/schema";
import type { VisibilityValue } from "@/lib/visibility";
import type { EventVisibility, Lane, TimelineEvent } from "./types";

// Lo que el formulario de un evento calcula sin React (F11b).

/** Con lo que arranca el formulario: un evento guardado, o lo que ya se sabe de uno nuevo. */
export type EventInitial = Partial<
  Omit<TimelineEvent, "page"> & {
    timelineId: string;
    pageId: string | null;
    pageTitle: string | null;
  }
>;

export type EventDraft = {
  title: string;
  summary: string;
  /** "" = sin carril. */
  laneId: string;
  start: DateValue;
  end: DateValue;
  /** "" = de ninguna expansión. */
  expansionId: string;
  visibility: VisibilityValue;
};

export type EventValue = {
  title: string;
  summary: string;
  laneId: string | null;
  startDay: number;
  endDay: number | null;
  precision: Precision;
  expansionId: string | null;
  visibility: EventVisibility;
  visibleTo: string[];
};

export function initialFrom(event: TimelineEvent, timelineId: string): EventInitial {
  const { page, ...rest } = event;
  const linked = page && "id" in page ? page : null;
  return { ...rest, timelineId, pageId: linked?.id ?? null, pageTitle: linked?.title ?? null };
}

/** Un evento nuevo nace solo para el GM. */
export function draftFrom(initial: EventInitial, lanes: Pick<Lane, "id">[]): EventDraft {
  const precision = initial.precision ?? "year";
  return {
    title: initial.title ?? "",
    summary: initial.summary ?? "",
    laneId: lanes.some((lane) => lane.id === initial.laneId) ? initial.laneId! : "",
    start: { day: initial.startDay ?? null, precision },
    end: { day: initial.endDay ?? null, precision },
    expansionId: initial.expansionId ?? "",
    visibility: {
      visibility: initial.visibility ?? "gm",
      visibleTo: initial.visibleTo ?? [],
    },
  };
}

/** El evento tiene la precisión del inicio; el fin, escrito con otra, se acomoda a ella. */
function endDay(
  calendar: Pick<Calendar, "epochDay" | "config">,
  end: DateValue,
  precision: Precision,
): number | null {
  // con la misma precisión va tal cual: reacomodarlo cambiaría lo guardado (o lo dejaría antes del inicio)
  if (end.day === null || end.precision === precision) return end.day;
  // el último día de lo que se escribió, y de ahí al comienzo de su año o mes si hace falta
  const { to } = eventSpan(calendar, {
    startDay: end.day,
    endDay: null,
    precision: end.precision,
  });
  if (precision === "day") return to;
  return eventSpan(calendar, { startDay: to, endDay: null, precision }).from;
}

export function eventFromDraft(
  calendar: Pick<Calendar, "epochDay" | "config">,
  draft: EventDraft,
): { ok: true; value: EventValue } | { ok: false; error: string } {
  const errors = es.timeline.errors;
  const title = draft.title.trim();
  if (!title) return { ok: false, error: errors.noTitle };
  const { day, precision } = draft.start;
  if (day === null) return { ok: false, error: errors.noStart };
  const end = endDay(calendar, draft.end, precision);
  if (end !== null && end < day) return { ok: false, error: errors.endBeforeStart };
  return {
    ok: true,
    value: {
      title,
      summary: draft.summary.trim(),
      laneId: draft.laneId || null,
      startDay: day,
      endDay: end,
      precision,
      expansionId: draft.expansionId || null,
      visibility: draft.visibility.visibility,
      visibleTo: draft.visibility.visibleTo,
    },
  };
}

/**
 * El `pageId` que hay que mandar: `picked` es undefined si no se tocó el buscador. Al editar sin tocarlo no se manda
 * nada (el enlace queda como estaba, aunque la página esté en la papelera); un evento nuevo manda el que ya traía.
 */
export function pageToSend(
  initial: Pick<EventInitial, "id" | "pageId">,
  picked: { id: string; title?: string } | null | undefined,
): string | null | undefined {
  if (picked !== undefined) return picked?.id ?? null;
  return initial.id ? undefined : (initial.pageId ?? undefined);
}

/** El aviso al revelar un evento en una línea que no ven todos; null si no hace falta. */
export function lineWarning(
  line: EventVisibility | undefined,
  event: EventVisibility,
): string | null {
  if (event === "gm") return null;
  if (line === "gm") return es.timeline.edit.hiddenLine;
  return line === "custom" ? es.timeline.edit.partialLine : null;
}

/** Tras cambiar «quién lo ve» de varios: un formulario abierto de uno de ellos quedó viejo y se cierra. */
export function formAfterBulk(form: EventInitial | null, changed: string[]): EventInitial | null {
  return form?.id && changed.includes(form.id) ? null : form;
}

/** A qué partida va el evento, según lo que se eligió en «¿De qué partida es?». */
export type PartidaChoice =
  { kind: "common" } | { kind: "one"; id: string } | { kind: "many"; ids: string[] };

/** `one` es un solo evento (sin `playthroughId`: la partida queda como estaba); `many` crea una copia por partida. */
export type PartidaPlan =
  { mode: "one"; playthroughId?: string | null } | { mode: "many"; playthroughIds: string[] };

/**
 * Qué mandar de la partida. `asks`: hay que preguntarla; `choice` es undefined si no se eligió. Un evento nuevo que
 * pregunta no se guarda sin elegir; uno guardado al que no se le tocó la partida no la manda, y si no se pregunta
 * tampoco (el evento nuevo es común, el viejo conserva la suya).
 */
export function partidaPlan(input: {
  asks: boolean;
  editing: boolean;
  choice: PartidaChoice | undefined;
}): { ok: true; plan: PartidaPlan } | { ok: false; error: string } {
  const { asks, editing, choice } = input;
  const text = es.timeline.partida;
  if (!asks || (editing && choice === undefined)) return { ok: true, plan: { mode: "one" } };
  if (choice === undefined) return { ok: false, error: text.choose };
  if (choice.kind === "common") return { ok: true, plan: { mode: "one", playthroughId: null } };
  if (choice.kind === "one") return { ok: true, plan: { mode: "one", playthroughId: choice.id } };
  if (choice.ids.length < 2) return { ok: false, error: text.chooseTwo };
  return { ok: true, plan: { mode: "many", playthroughIds: choice.ids } };
}

/** Lo elegido, sin las partidas que ya no se pueden elegir (cambió la fecha); undefined si ya no vale. */
export function clampChoice(
  choice: PartidaChoice | undefined,
  allowed: string[],
): PartidaChoice | undefined {
  if (!choice || choice.kind === "common") return choice;
  if (choice.kind === "one") return allowed.includes(choice.id) ? choice : undefined;
  // «varias» sigue abierta aunque no quede ninguna marcada
  return { kind: "many", ids: choice.ids.filter((id) => allowed.includes(id)) };
}

/** Tras convertir en historia común: las copias que no se tocaron; null si no queda ninguna. */
export function copiesNotice(others: number): string | null {
  return others > 0 ? es.timeline.partida.copiesLeft(others) : null;
}
