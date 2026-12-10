import type { Precision } from "@/engines/calendar";

// Lo que devuelven list_timelines y get_timeline (F11b). `visibility`, `visibleTo` y `expansionId` solo llegan al GM.

export const laneColors = ["plata", "rojo", "azul", "verde", "violeta", "dorado"] as const;
export type LaneColor = (typeof laneColors)[number];

export type EventVisibility = "gm" | "all" | "custom";

export type TimelineInfo = {
  id: string;
  name: string;
  description: string;
  calendarId: string;
  position: string;
  visibility?: EventVisibility;
  visibleTo?: string[];
};

export type Lane = { id: string; name: string; color: LaneColor; position: string };

export type TimelineEvent = {
  id: string;
  laneId: string | null;
  title: string;
  summary: string;
  startDay: number;
  endDay: number | null;
  precision: Precision;
  /** `{hidden: true}`: hay una página pero quien mira no la ve. */
  page: { id: string; title: string; icon: string | null } | { hidden: true } | null;
  visibility?: EventVisibility;
  visibleTo?: string[];
  expansionId?: string | null;
};

export type Timeline = { timeline: TimelineInfo; lanes: Lane[]; events: TimelineEvent[] };
