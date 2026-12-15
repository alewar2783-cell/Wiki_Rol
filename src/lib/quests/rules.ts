import type { Quest, QuestState, QuestStatus } from "./types";

// Reglas de misiones que no necesitan base ni React (F11d).

/** Lo que un jugador puede ver: todo salvo lo oculto y lo descartado. */
export function visibleToPlayer(status: QuestStatus): boolean {
  return status !== "hidden" && status !== "discarded";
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
