"use client";

import { CaretDownIcon } from "@/components/icons/caret-down";
import { CaretUpIcon } from "@/components/icons/caret-up";
import { PencilSimpleIcon } from "@/components/icons/pencil-simple";
import { TrashIcon } from "@/components/icons/trash";
import { useState } from "react";
import { type Calendar, formatDate } from "@/engines/calendar";
import { es } from "@/i18n/es";
import type { QuestLibrary as Library } from "@/lib/quests/types";
import { deleteQuest, moveQuest } from "@/server/actions/quests";
import type { ExpansionOption } from "@/server/queries/expansions";
import { button, primary } from "../timeline/styles";
import { linkText } from "./quest-links";
import { QuestForm } from "./quest-form";
import { useQuestRun } from "./use-quest-run";

const text = es.quests.library;
const icon = `${button} shrink-0 px-2`;

// La biblioteca de misiones de una campaña (GM): lista ordenada, crear, editar, subir, bajar y borrar.
export function QuestLibrary({
  worldSlug,
  campaignId,
  library,
  pageTitles,
  calendar,
  expansions,
}: {
  worldSlug: string;
  campaignId: string;
  library: Library;
  /** Título de la página de cada misión, por id de página. */
  pageTitles: Record<string, string>;
  calendar: Calendar | null;
  expansions: ExpansionOption[];
}) {
  const { run, error, pending } = useQuestRun();
  // "new", el id de la misión que se edita, o null
  const [editing, setEditing] = useState<string | null>(null);
  const titles = new Map(library.quests.map((one) => [one.id, one.title]));
  const done = () => setEditing(null);

  const form = (questId: string | null) => {
    const quest = library.quests.find((one) => one.id === questId) ?? null;
    return (
      <QuestForm
        key={quest?.id ?? "new"}
        worldSlug={worldSlug}
        campaignId={campaignId}
        quest={quest}
        pageTitle={quest?.pageId ? (pageTitles[quest.pageId] ?? null) : null}
        library={library}
        calendar={calendar}
        expansions={expansions}
        onDone={done}
      />
    );
  };

  const remove = async (id: string, title: string) => {
    if (!window.confirm(text.confirmDelete(title))) return;
    await run(() => deleteQuest({ worldSlug, id }));
  };

  const day = (value: number) => (calendar ? formatDate(calendar, value, "day") : String(value));

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {library.quests.length === 0 && editing !== "new" ? (
        <div className="flex flex-col items-start gap-2">
          <p className="text-wiki-muted">{text.empty}</p>
          <button type="button" onClick={() => setEditing("new")} className={primary}>
            {text.createFirst}
          </button>
        </div>
      ) : (
        <>
          <ul className="flex flex-col gap-2">
            {library.quests.map((quest, index) => {
              const links = library.links.filter(
                (link) => link.fromQuestId === quest.id || link.toQuestId === quest.id,
              );
              if (editing === quest.id) return <li key={quest.id}>{form(quest.id)}</li>;
              return (
                <li
                  key={quest.id}
                  className="border-wiki-border rounded-wiki flex min-w-0 flex-col gap-1 border p-2 text-sm"
                >
                  <div className="flex min-w-0 items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-bold break-words">{quest.title}</p>
                      {quest.pageId && pageTitles[quest.pageId] && (
                        <p className="text-wiki-muted text-xs break-words">
                          {text.page(pageTitles[quest.pageId]!)}
                        </p>
                      )}
                      {quest.suggestedStartDay !== null && (
                        <p className="text-wiki-muted text-xs">
                          {text.window(
                            day(quest.suggestedStartDay),
                            quest.suggestedEndDay === null ? null : day(quest.suggestedEndDay),
                          )}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        disabled={pending || index === 0}
                        aria-label={`${text.up}: ${quest.title}`}
                        onClick={() =>
                          void run(() => moveQuest({ worldSlug, id: quest.id, direction: "up" }))
                        }
                        className={icon}
                      >
                        <CaretUpIcon size={14} />
                      </button>
                      <button
                        type="button"
                        disabled={pending || index === library.quests.length - 1}
                        aria-label={`${text.down}: ${quest.title}`}
                        onClick={() =>
                          void run(() => moveQuest({ worldSlug, id: quest.id, direction: "down" }))
                        }
                        className={icon}
                      >
                        <CaretDownIcon size={14} />
                      </button>
                      <button
                        type="button"
                        disabled={pending}
                        aria-label={`${text.edit}: ${quest.title}`}
                        onClick={() => setEditing(quest.id)}
                        className={icon}
                      >
                        <PencilSimpleIcon size={14} />
                      </button>
                      <button
                        type="button"
                        disabled={pending}
                        aria-label={`${text.delete}: ${quest.title}`}
                        onClick={() => void remove(quest.id, quest.title)}
                        className={icon}
                      >
                        <TrashIcon size={14} />
                      </button>
                    </div>
                  </div>
                  {links.length > 0 && (
                    <ul className="text-wiki-muted text-xs">
                      {links.map((link) => (
                        <li key={link.id} className="break-words">
                          {linkText(link, quest.id, titles)}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
          {editing === "new" ? (
            form(null)
          ) : (
            <button
              type="button"
              onClick={() => setEditing("new")}
              className={`${button} self-start`}
            >
              {text.create}
            </button>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}
    </div>
  );
}
