"use client";

import { useState } from "react";
import { es } from "@/i18n/es";
import { pendingQuests, statusOf } from "@/lib/quests/rules";
import { type QuestLibrary, type QuestStatus, questStatuses } from "@/lib/quests/types";
import { setQuestStatus } from "@/server/actions/quests";
import { field, heading } from "../timeline/styles";
import { useQuestRun } from "./use-quest-run";

const text = es.quests.board;

// El tablero de una partida (GM): cada misión con su estado y un selector para cambiarlo.
export function QuestBoard({ worldSlug, library }: { worldSlug: string; library: QuestLibrary }) {
  const { run, error, pending } = useQuestRun();
  const [chosen, setChosen] = useState<string | null>(null);
  // la partida elegida puede haber desaparecido (borrada en otra pestaña): se vuelve a la primera
  const playthrough =
    library.playthroughs.find((one) => one.id === chosen) ?? library.playthroughs[0];
  // la misión que se está cambiando: el error se muestra en su fila
  const [source, setSource] = useState<string | null>(null);

  if (library.playthroughs.length === 0) {
    return <p className="text-wiki-muted">{text.noPlaythroughs}</p>;
  }
  if (library.quests.length === 0) return <p className="text-wiki-muted">{text.noQuests}</p>;
  if (!playthrough) return null;

  const pending_ = pendingQuests(library.quests, library.states, playthrough.id);
  const pendingIds = new Set(pending_.map((one) => one.id));

  const change = (questId: string, status: QuestStatus) => {
    setSource(questId);
    return run(() => setQuestStatus({ worldSlug, playthroughId: playthrough.id, questId, status }));
  };

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <label className="flex flex-col gap-1 sm:max-w-sm">
        <span className={heading}>{text.playthrough}</span>
        <select
          value={playthrough.id}
          onChange={(event) => setChosen(event.target.value)}
          className={field}
        >
          {library.playthroughs.map((one) => (
            <option key={one.id} value={one.id}>
              {one.name}
            </option>
          ))}
        </select>
      </label>
      <p className="text-wiki-muted text-xs" role="status">
        {pending_.length > 0 ? text.pendingCount(pending_.length) : text.allDone}
      </p>
      <ul className="flex flex-col gap-2">
        {library.quests.map((quest) => {
          const status = statusOf(library.states, playthrough.id, quest.id);
          return (
            <li
              key={quest.id}
              className="border-wiki-border rounded-wiki flex min-w-0 flex-col gap-2 border p-2 text-sm sm:flex-row sm:items-center"
            >
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                <span className="font-bold break-words">{quest.title}</span>
                {pendingIds.has(quest.id) && (
                  <span className="bg-wiki-panel border-wiki-border rounded-wiki border px-2 text-xs">
                    {text.pending}
                  </span>
                )}
              </div>
              <select
                value={status}
                disabled={pending}
                aria-label={text.state(quest.title)}
                onChange={(event) => void change(quest.id, event.target.value as QuestStatus)}
                className={`${field} sm:w-44`}
              >
                {questStatuses.map((one) => (
                  <option key={one} value={one}>
                    {es.quests.status[one]}
                  </option>
                ))}
              </select>
              {source === quest.id && error && (
                <p role="alert" className="text-wiki-danger text-xs sm:basis-full">
                  {error}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
