import { filterEvents, type ScopeFilter } from "./partidas";
import {
  type CampaignScope,
  type Lane,
  laneColors,
  type Timeline,
  type TimelineEvent,
} from "./types";

// El menú de líneas y la vista «Todas en paralelo», sin React.

const normal = (name: string) => name.trim().toLocaleLowerCase("es");

/**
 * La base no marca ninguna línea como la del mundo: como con el lienzo del mundo (N-01), vale el nombre. Es «Global»
 * la que se llame así o como el mundo.
 */
export function isGlobalLine(name: string, worldName: string): boolean {
  const own = normal(name);
  return own === "global" || (own !== "" && own === normal(worldName));
}

/** La Global arriba; las demás, en el orden que les dio el GM. */
export function orderTimelines<T extends { name: string }>(lines: T[], worldName: string): T[] {
  return [
    ...lines.filter((line) => isGlobalLine(line.name, worldName)),
    ...lines.filter((line) => !isGlobalLine(line.name, worldName)),
  ];
}

/** Las campañas que trajo cada línea, sin repetir. */
export function mergeCampaigns(lines: Timeline[]): CampaignScope[] {
  const byId = new Map<string, CampaignScope>();
  for (const line of lines) for (const one of line.campaigns) byId.set(one.id, one);
  return [...byId.values()];
}

/**
 * Cada línea elegida pasa a ser un carril, así comparten escala. El color sale del lugar de la línea y no cambia al
 * esconder otras.
 */
export function parallelRows(
  lines: Timeline[],
  hidden: ReadonlySet<string>,
  campaigns: CampaignScope[],
  filter: ScopeFilter,
): { lanes: Lane[]; events: TimelineEvent[] } {
  const lanes: Lane[] = [];
  const events: TimelineEvent[] = [];
  lines.forEach(({ timeline, events: own }, index) => {
    if (hidden.has(timeline.id)) return;
    lanes.push({
      id: timeline.id,
      name: timeline.name,
      color: laneColors[index % laneColors.length]!,
      position: timeline.position,
    });
    for (const event of filterEvents(own, campaigns, filter)) {
      events.push({ ...event, laneId: timeline.id });
    }
  });
  return { lanes, events };
}
