"use client";

import { useState } from "react";
import { es } from "@/i18n/es";
import { pendingQuests, statusOf } from "@/lib/quests/rules";
import { type Quest, type QuestLibrary, type QuestStatus, questStatuses } from "@/lib/quests/types";
import { button, field, heading } from "../timeline/styles";
import { PredefinedBoardSection } from "./predefined-events";
import { ProposalSlot, useStatusChange } from "./status-with-event";

const text = es.quests.board;

// El tablero de una partida (GM): cada misión con su estado y un selector para cambiarlo.
export function QuestBoard({
  worldSlug,
  library,
  pageTitles = {},
}: {
  worldSlug: string;
  library: QuestLibrary;
  pageTitles?: Record<string, string>;
}) {
  const [chosen, setChosen] = useState<string | null>(null);
  // la partida elegida puede haber desaparecido (borrada en otra pestaña): se vuelve a la primera
  const playthrough =
    library.playthroughs.find((one) => one.id === chosen) ?? library.playthroughs[0];
  const [predefined, setPredefined] = useState(false);
  // al pasar a «en curso» o «completada» se propone un evento; lo demás cambia directo
  const change = useStatusChange({
    worldSlug,
    playthroughId: playthrough?.id ?? "",
    states: library.states,
  });
  const { error, pending, source } = change;

  if (library.playthroughs.length === 0) {
    return <p className="text-wiki-muted">{text.noPlaythroughs}</p>;
  }
  if (library.quests.length === 0) return <p className="text-wiki-muted">{text.noQuests}</p>;
  if (!playthrough) return null;

  const pending_ = pendingQuests(library.quests, library.states, playthrough.id);
  const pendingIds = new Set(pending_.map((one) => one.id));

  const hasEvent = (quest: Quest) =>
    library.states.some(
      (one) =>
        one.playthroughId === playthrough.id && one.questId === quest.id && one.timelineEventId,
    );

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <label className="flex flex-col gap-1 pane-sm:max-w-sm">
        <span className={heading}>{text.playthrough}</span>
        <select
          value={playthrough.id}
          onChange={(event) => {
            // lo que se estaba proponiendo era de la otra partida
            change.close();
            setChosen(event.target.value);
          }}
          className={field}
        >
          {library.playthroughs.map((one) => (
            <option key={one.id} value={one.id}>
              {one.name}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-wiki-muted text-xs" role="status">
          {pending_.length > 0 ? text.pendingCount(pending_.length) : text.allDone}
        </p>
        <button
          type="button"
          aria-expanded={predefined}
          onClick={() => setPredefined(!predefined)}
          className={button}
        >
          {es.quests.predefined.button}
        </button>
      </div>
      {predefined && (
        <PredefinedBoardSection
          quests={library.quests}
          states={library.states}
          playthroughId={playthrough.id}
          change={change}
          onClose={() => setPredefined(false)}
        />
      )}
      <ProposalSlot
        worldSlug={worldSlug}
        change={change}
        states={library.states}
        playthrough={playthrough}
        pageTitles={pageTitles}
      />
      <ul className="flex flex-col gap-2">
        {library.quests.map((quest) => {
          const status = statusOf(library.states, playthrough.id, quest.id);
          return (
            <li
              key={quest.id}
              className="border-wiki-border rounded-wiki flex min-w-0 flex-col gap-2 border p-2 text-sm pane-sm:flex-row pane-sm:items-center"
            >
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                <span className="font-bold break-words">{quest.title}</span>
                {hasEvent(quest) && (
                  <span className="bg-wiki-panel border-wiki-border rounded-wiki border px-2 text-xs">
                    {text.hasEvent}
                  </span>
                )}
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
                onChange={(event) => void change.request(quest, event.target.value as QuestStatus)}
                className={`${field} pane-sm:w-44`}
              >
                {questStatuses.map((one) => (
                  <option key={one} value={one}>
                    {es.quests.status[one]}
                  </option>
                ))}
              </select>
              {source === quest.id && error && (
                <p role="alert" className="text-wiki-danger text-xs pane-sm:basis-full">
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
