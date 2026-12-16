// Misiones (F11d): lo que devuelven las lecturas del GM (tablas) y get_quest_diary (jugadores).

export const questStatuses = [
  "hidden",
  "available",
  "active",
  "completed",
  "failed",
  "discarded",
] as const;
export type QuestStatus = (typeof questStatuses)[number];

export type QuestLinkKind = "unlocks" | "requires";

export type Quest = {
  id: string;
  campaignId: string;
  title: string;
  pageId: string | null;
  requirements: string;
  rewards: string;
  suggestedStartDay: number | null;
  suggestedEndDay: number | null;
  expansionId: string | null;
  position: string;
};

export type QuestLink = { id: string; fromQuestId: string; toQuestId: string; kind: QuestLinkKind };

/** El estado de una misión en una partida; sin fila, la misión está oculta. */
export type QuestState = {
  playthroughId: string;
  questId: string;
  status: QuestStatus;
  timelineEventId: string | null;
};

/** Lo que el jugador sabe de la página de una misión: `{hidden: true}` si no la ve (sin id ni título). */
export type DiaryPage = { id: string; title: string; icon: string | null } | { hidden: true };

export type DiaryLink = {
  kind: QuestLinkKind;
  otherId: string;
  otherTitle: string;
  direction: "in" | "out";
};

export type DiaryQuest = {
  id: string;
  title: string;
  status: QuestStatus;
  requirements: string;
  rewards: string;
  page: DiaryPage | null;
  links: DiaryLink[];
};

export type DiaryPlaythrough = {
  playthroughId: string;
  playthroughName: string;
  campaignName: string;
  quests: DiaryQuest[];
};

export type QuestLibrary = {
  quests: Quest[];
  links: QuestLink[];
  states: QuestState[];
  playthroughs: { id: string; name: string }[];
};
