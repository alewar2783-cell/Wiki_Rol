import type { CampaignScope, TimelineEvent } from "./types";

// Reglas de partidas que no necesitan base ni React (F11c).

export type PlaythroughChoice = { id: string; name: string; campaignName: string };

/** Las partidas de las campañas que ya empezaron en `day` (el inicio igual al día cuenta). */
export function playthroughChoices(day: number, campaigns: CampaignScope[]): PlaythroughChoice[] {
  return campaigns.flatMap((campaign) =>
    campaign.startDay !== null && campaign.startDay <= day
      ? campaign.playthroughs.map((one) => ({
          id: one.id,
          name: one.name,
          campaignName: campaign.name,
        }))
      : [],
  );
}

/** Hay que preguntar a qué partida va el evento si alguna ya había empezado ese día. */
export function mustChoosePlaythrough(day: number, campaigns: CampaignScope[]): boolean {
  return playthroughChoices(day, campaigns).length > 0;
}

export type ScopeFilter =
  | { kind: "all" }
  | { kind: "common" }
  | { kind: "campaign"; id: string }
  | { kind: "playthrough"; id: string };

/** Lo que se muestra: todo, solo la historia común, o los comunes más los de una campaña o una partida. */
export function filterEvents(
  events: TimelineEvent[],
  campaigns: CampaignScope[],
  filter: ScopeFilter,
): TimelineEvent[] {
  if (filter.kind === "all") return events;
  if (filter.kind === "common") return events.filter((event) => event.playthroughId === null);
  const ids =
    filter.kind === "playthrough"
      ? [filter.id]
      : (campaigns.find((campaign) => campaign.id === filter.id)?.playthroughs.map((one) => one.id) ??
        []);
  return events.filter(
    (event) => event.playthroughId === null || ids.includes(event.playthroughId),
  );
}
