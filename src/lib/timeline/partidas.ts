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

/**
 * Las partidas a las que se puede copiar un evento: todas menos la suya y las que ya tienen una copia suya.
 * `events` son todos los de la línea, sin filtrar.
 */
export function copyTargets(
  campaigns: CampaignScope[],
  event: Pick<TimelineEvent, "id" | "playthroughId" | "copyGroup">,
  events: Pick<TimelineEvent, "playthroughId" | "copyGroup">[],
): PlaythroughChoice[] {
  const taken = new Set<string>();
  if (event.playthroughId) taken.add(event.playthroughId);
  if (event.copyGroup) {
    for (const other of events) {
      if (other.copyGroup === event.copyGroup && other.playthroughId)
        taken.add(other.playthroughId);
    }
  }
  return campaigns.flatMap((campaign) =>
    campaign.playthroughs
      .filter((one) => !taken.has(one.id))
      .map((one) => ({ id: one.id, name: one.name, campaignName: campaign.name })),
  );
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
      : (campaigns
          .find((campaign) => campaign.id === filter.id)
          ?.playthroughs.map((one) => one.id) ?? []);
  return events.filter(
    (event) => event.playthroughId === null || ids.includes(event.playthroughId),
  );
}

/** Una marca sobre el eje: el inicio de una campaña o el «hoy» de una partida. */
export type ScopeMark = {
  key: string;
  kind: "start" | "today";
  day: number;
  /** El nombre de la campaña o de la partida. */
  name: string;
};

const filterIsCampaign = (filter: ScopeFilter, campaign: CampaignScope) =>
  filter.kind === "campaign" && filter.id === campaign.id;

/**
 * Las marcas que se dibujan. Sin filtro, todas las que llegaron; con «Historia común», ninguna; con una campaña, su
 * inicio y el «hoy» de sus partidas; con una partida, su «hoy» y el inicio de su campaña.
 */
export function scopeMarks(campaigns: CampaignScope[], filter: ScopeFilter): ScopeMark[] {
  if (filter.kind === "common") return [];
  const marks: ScopeMark[] = [];
  for (const campaign of campaigns) {
    const shown = campaign.playthroughs.filter(
      (one) =>
        filter.kind === "all" ||
        (filter.kind === "campaign" && filter.id === campaign.id) ||
        (filter.kind === "playthrough" && filter.id === one.id),
    );
    const showStart =
      filter.kind === "all" || shown.length > 0 || filterIsCampaign(filter, campaign);
    if (showStart && campaign.startDay !== null) {
      marks.push({
        key: `start:${campaign.id}`,
        kind: "start",
        day: campaign.startDay,
        name: campaign.name,
      });
    }
    for (const one of shown) {
      if (one.currentDay === null) continue;
      marks.push({ key: `today:${one.id}`, kind: "today", day: one.currentDay, name: one.name });
    }
  }
  return marks;
}
