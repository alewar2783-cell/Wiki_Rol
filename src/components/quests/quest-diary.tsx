import Link from "next/link";
import { es } from "@/i18n/es";
import { pageHref } from "@/lib/page-path";
import type { DiaryLink, DiaryPlaythrough, DiaryQuest } from "@/lib/quests/types";
import { heading } from "../timeline/styles";
import { RequestFromQuest } from "./request-from-quest";

const text = es.quests.diary;

/** Cómo se lee un enlace desde la misión que se está mirando (solo llegan los de misiones reveladas). */
function linkText(link: DiaryLink): string {
  const links = es.quests.links;
  if (link.direction === "out")
    return link.kind === "requires"
      ? links.requires(link.otherTitle)
      : links.unlocks(link.otherTitle);
  return link.kind === "requires"
    ? links.requiredBy(link.otherTitle)
    : links.unlockedBy(link.otherTitle);
}

// Aunque la base ya filtra, el diario nunca dibuja una misión oculta o descartada.
const shown = (quest: DiaryQuest) => quest.status !== "hidden" && quest.status !== "discarded";

function QuestCard({
  worldSlug,
  playthroughId,
  quest,
  journalEntries,
}: {
  worldSlug: string;
  playthroughId: string;
  quest: DiaryQuest;
  /** Con personaje elegido; sin él (o el GM mirando) no se puede pedir. */
  journalEntries: { id: string; title: string }[] | undefined;
}) {
  const { page } = quest;
  return (
    <li className="border-wiki-border bg-wiki-panel rounded-wiki flex min-w-0 flex-col gap-2 border p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="min-w-0 font-bold break-words">{quest.title}</h3>
        <span className="border-wiki-border rounded-wiki border px-2 py-0.5 text-xs">
          {es.quests.status[quest.status]}
        </span>
      </div>
      {quest.requirements && (
        <p className="text-sm break-words whitespace-pre-wrap">
          <span className={heading}>{text.requirements}</span>
          <br />
          {quest.requirements}
        </p>
      )}
      {quest.rewards && (
        <p className="text-sm break-words whitespace-pre-wrap">
          <span className={heading}>{text.rewards}</span>
          <br />
          {quest.rewards}
        </p>
      )}
      {page &&
        ("id" in page ? (
          <p className="text-sm break-words">
            <span className={heading}>{text.page}</span>
            <br />
            <Link
              href={pageHref(worldSlug, page.id, page.title)}
              className="text-wiki-link hover:underline"
            >
              {page.title}
            </Link>
          </p>
        ) : (
          <div className="flex flex-col gap-2 text-sm">
            <p>
              <span className={heading}>{text.page}</span>
              <br />
              <span className="text-wiki-muted">{text.hiddenPage}</span>
            </p>
            {journalEntries && (
              <RequestFromQuest
                worldSlug={worldSlug}
                playthroughId={playthroughId}
                quest={{ id: quest.id, title: quest.title }}
                journalEntries={journalEntries}
              />
            )}
          </div>
        ))}
      {quest.links.length > 0 && (
        <ul className="text-wiki-muted flex flex-col gap-0.5 text-sm">
          {quest.links.map((link) => (
            <li key={`${link.kind}:${link.direction}:${link.otherId}`} className="break-words">
              {linkText(link)}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/**
 * El diario de misiones de un jugador (o del jugador al que «ve como» el GM): las misiones reveladas de cada una de
 * sus partidas. Solo dibuja lo que devolvió `get_quest_diary`.
 */
export function QuestDiary({
  worldSlug,
  playthroughs,
  journalEntries,
  activePlaythroughId,
}: {
  worldSlug: string;
  playthroughs: DiaryPlaythrough[];
  journalEntries?: { id: string; title: string }[] | undefined;
  /** La partida del personaje activo: sus pruebas solo valen en las misiones de esa partida. */
  activePlaythroughId?: string | null;
}) {
  const groups = playthroughs
    .map((group) => ({ ...group, quests: group.quests.filter(shown) }))
    .filter((group) => group.quests.length > 0);
  if (groups.length === 0) return <p className="text-wiki-muted">{text.empty}</p>;
  return (
    <div className="flex min-w-0 flex-col gap-6">
      {groups.map((group) => (
        <section key={group.playthroughId} className="flex min-w-0 flex-col gap-3">
          <h2 className="text-lg font-bold break-words">
            {text.playthrough(group.playthroughName, group.campaignName)}
          </h2>
          <ul className="flex flex-col gap-3">
            {group.quests.map((quest) => (
              <QuestCard
                key={quest.id}
                worldSlug={worldSlug}
                playthroughId={group.playthroughId}
                quest={quest}
                // la base rechaza pruebas de otro personaje: en otra partida no se ofrecen
                journalEntries={
                  group.playthroughId === activePlaythroughId
                    ? journalEntries
                    : journalEntries && []
                }
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
