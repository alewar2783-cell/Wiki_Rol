import { z } from "zod";
import { visibleToPlayer } from "./rules";
import {
  type DiaryLink,
  type DiaryPlaythrough,
  type DiaryQuest,
  type Quest,
  type QuestLink,
  type QuestState,
  questStatuses,
} from "./types";

// Lo que entra desde los formularios y lo que vuelve de la base. Los límites son los mismos que exige la base.

const MAX_DAY = 1_000_000_000_000;

// guid y no uuid: los ids fijos de los datos de ejemplo no cumplen los bits de versión
const id = z.guid();
const day = z.int().min(-MAX_DAY).max(MAX_DAY);
const status = z.enum(questStatuses);
const kind = z.enum(["unlocks", "requires"]);

export const questInputSchema = z
  .object({
    campaignId: id,
    title: z.string().trim().min(1).max(120),
    // sin mandarlo, el enlace queda como estaba (el GM no recibe el de una página en la papelera)
    pageId: id.nullable().optional(),
    requirements: z.string().max(1000),
    rewards: z.string().max(1000),
    suggestedStartDay: day.nullable(),
    suggestedEndDay: day.nullable(),
    expansionId: id.nullable(),
  })
  .refine(
    (quest) =>
      quest.suggestedEndDay === null ||
      (quest.suggestedStartDay !== null && quest.suggestedEndDay >= quest.suggestedStartDay),
    { path: ["suggestedEndDay"] },
  );

const questRow = z
  .object({
    id,
    campaign_id: id,
    title: z.string(),
    page_id: id.nullish(),
    requirements: z.string().nullish(),
    rewards: z.string().nullish(),
    suggested_start_day: day.nullish(),
    suggested_end_day: day.nullish(),
    expansion_id: id.nullish(),
    position: z.string(),
  })
  .transform((row): Quest => ({
    id: row.id,
    campaignId: row.campaign_id,
    title: row.title,
    pageId: row.page_id ?? null,
    requirements: row.requirements ?? "",
    rewards: row.rewards ?? "",
    suggestedStartDay: row.suggested_start_day ?? null,
    suggestedEndDay: row.suggested_end_day ?? null,
    expansionId: row.expansion_id ?? null,
    position: row.position,
  }));

const linkRow = z
  .object({ id, from_quest_id: id, to_quest_id: id, kind })
  .transform((row): QuestLink => ({
    id: row.id,
    fromQuestId: row.from_quest_id,
    toQuestId: row.to_quest_id,
    kind: row.kind,
  }));

const stateRow = z
  .object({ playthrough_id: id, quest_id: id, status, timeline_event_id: id.nullish() })
  .transform((row): QuestState => ({
    playthroughId: row.playthrough_id,
    questId: row.quest_id,
    status: row.status,
    timelineEventId: row.timeline_event_id ?? null,
  }));

// primero la oculta: aunque viniera con id o título, no se conservan
const pageSchema = z.union([
  z.object({ hidden: z.literal(true) }),
  z.object({ id, title: z.string(), icon: z.string().nullable() }),
]);

const linkSchema = z.object({
  kind,
  otherId: id,
  otherTitle: z.string(),
  direction: z.enum(["in", "out"]),
});

const diaryQuest = z.object({
  id,
  title: z.string(),
  status,
  requirements: z
    .string()
    .nullish()
    .transform((value) => value ?? ""),
  rewards: z
    .string()
    .nullish()
    .transform((value) => value ?? ""),
  page: pageSchema.nullish().transform((value) => value ?? null),
  links: z.array(z.unknown()).nullish(),
});

const diaryPlaythrough = z.object({
  playthroughId: id,
  playthroughName: z.string(),
  campaignName: z.string(),
  quests: z.array(z.unknown()).nullish(),
});

function valid<T>(schema: z.ZodType<T>, raw: unknown): T[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((one) => {
    const parsed = schema.safeParse(one);
    return parsed.success ? [parsed.data] : [];
  });
}

/** Las misiones de una campaña (filas de la tabla); lo que no valida se descarta. */
export function parseQuests(raw: unknown): Quest[] {
  return valid<Quest>(questRow as unknown as z.ZodType<Quest>, raw);
}

export function parseQuestLinks(raw: unknown): QuestLink[] {
  return valid<QuestLink>(linkRow as unknown as z.ZodType<QuestLink>, raw);
}

export function parseQuestStates(raw: unknown): QuestState[] {
  return valid<QuestState>(stateRow as unknown as z.ZodType<QuestState>, raw);
}

/**
 * Lo que devuelve get_quest_diary. Lo que no valida se descarta; aunque llegara una misión oculta o descartada, no se
 * conserva, y una partida que se queda sin misiones tampoco.
 */
export function parseDiary(raw: unknown): DiaryPlaythrough[] {
  return valid(diaryPlaythrough, raw).flatMap((one) => {
    const quests = valid(diaryQuest, one.quests)
      .filter((quest) => visibleToPlayer(quest.status))
      .map((quest): DiaryQuest => ({
        id: quest.id,
        title: quest.title,
        status: quest.status,
        requirements: quest.requirements,
        rewards: quest.rewards,
        page: quest.page,
        links: valid<DiaryLink>(linkSchema, quest.links),
      }));
    return quests.length
      ? [
          {
            playthroughId: one.playthroughId,
            playthroughName: one.playthroughName,
            campaignName: one.campaignName,
            quests,
          },
        ]
      : [];
  });
}
