import type { EventInitial } from "@/lib/timeline/form";
import type { ScopeFilter } from "@/lib/timeline/partidas";
import type { CampaignScope } from "@/lib/timeline/types";
import type { Quest, QuestState, QuestStatus } from "./types";

// Reglas de misiones que no necesitan base ni React (F11d).

/** Lo que un jugador puede ver: todo salvo lo oculto y lo descartado. */
export function visibleToPlayer(status: QuestStatus): boolean {
  return status !== "hidden" && status !== "discarded";
}

/** Qué pantalla de misiones ve quien mira: el GM sin «ver como» la biblioteca; el jugador, o el GM viendo como uno, el diario. */
export function questsView(
  role: "gm" | "player" | string,
  viewAsActive: boolean,
): "library" | "diary" {
  return role === "gm" && !viewAsActive ? "library" : "diary";
}

/** El estado de una misión en una partida; sin fila está oculta. */
export function statusOf(
  states: QuestState[],
  playthroughId: string,
  questId: string,
): QuestStatus {
  return (
    states.find((one) => one.playthroughId === playthroughId && one.questId === questId)?.status ??
    "hidden"
  );
}

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** El orden de la biblioteca: las posiciones se comparan como texto (así las ordena la base), luego título e id. */
export function byPosition(a: Quest, b: Quest): number {
  return byText(a.position, b.position) || byText(a.title, b.title) || byText(a.id, b.id);
}

/** Las que todavía no se resolvieron en esa partida: ocultas, disponibles o en curso. */
export function pendingQuests(
  quests: Quest[],
  states: QuestState[],
  playthroughId: string,
): Quest[] {
  const open: QuestStatus[] = ["hidden", "available", "active"];
  return quests
    .filter((quest) => open.includes(statusOf(states, playthroughId, quest.id)))
    .sort(byPosition);
}

/** Al pasar a «en curso» o «completada» desde otro estado se propone un evento en la línea de tiempo. */
export function needsEvent(from: QuestStatus, to: QuestStatus): boolean {
  return (to === "active" || to === "completed") && from !== to;
}

export type EventDraft = {
  title: string;
  pageId: string | null;
  playthroughId: string;
  /** El «hoy» de la partida; nulo si no está marcado. */
  startDay: number | null;
};

/** Lo que llena de antemano el formulario de evento de la F11c a partir de una misión. */
export function eventDraftFor(
  quest: Pick<Quest, "title" | "pageId">,
  playthrough: { id: string },
  today: number | null,
): EventDraft {
  return {
    title: quest.title,
    pageId: quest.pageId,
    playthroughId: playthrough.id,
    startDay: today,
  };
}

/** A qué estado va «Lanzar»: de oculta a disponible y de disponible a en curso; el resto no se lanza. */
export function launchTarget(status: QuestStatus): QuestStatus | null {
  if (status === "hidden") return "available";
  if (status === "available") return "active";
  return null;
}

/** El «hoy» de una partida, tal como llega con la línea de tiempo; nulo si no está marcado o no existe. */
export function todayOf(campaigns: CampaignScope[], playthroughId: string): number | null {
  for (const campaign of campaigns) {
    const found = campaign.playthroughs.find((one) => one.id === playthroughId);
    if (found) return found.currentDay;
  }
  return null;
}

/** El evento que la misión ya tiene en esa partida (nulo si no tiene o se borró). */
export function eventOf(
  states: QuestState[],
  playthroughId: string,
  questId: string,
): string | null {
  return (
    states.find((one) => one.playthroughId === playthroughId && one.questId === questId)
      ?.timelineEventId ?? null
  );
}

/** Con lo que arranca el formulario de evento: el borrador, la línea elegida y el título de la página. */
export function eventInitialFor(
  draft: EventDraft,
  options: { timelineId: string; pageTitle: string | null },
): EventInitial {
  return {
    timelineId: options.timelineId,
    // el título de un evento admite 120 letras
    title: draft.title.slice(0, 120),
    pageId: draft.pageId,
    pageTitle: options.pageTitle,
    playthroughId: draft.playthroughId,
    ...(draft.startDay !== null && { startDay: draft.startDay }),
    // el «hoy» es un día, no un año
    precision: "day",
  };
}

/** La partida con la que abre «Eventos predeterminados»: la del filtro de la línea, o la primera que haya. */
export function defaultPlaythrough(campaigns: CampaignScope[], filter: ScopeFilter): string | null {
  if (filter.kind === "playthrough") {
    const wanted = filter.id;
    if (campaigns.some((one) => one.playthroughs.some((play) => play.id === wanted))) return wanted;
  }
  if (filter.kind === "campaign") {
    const first = campaigns.find((one) => one.id === filter.id)?.playthroughs[0];
    if (first) return first.id;
  }
  for (const campaign of campaigns) {
    if (campaign.playthroughs[0]) return campaign.playthroughs[0].id;
  }
  return null;
}

/** Con una propuesta de evento abierta o un cambio en marcha no se acepta otro: se perdería el evento ya guardado. */
export function changeBlocked(state: { proposalOpen: boolean; pending: boolean }): boolean {
  return state.proposalOpen || state.pending;
}
