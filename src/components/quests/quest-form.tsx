"use client";

import { useState } from "react";
import { DateInput } from "@/components/calendar/date-input";
import { PageSearch, type PickedPage } from "@/components/maps/page-search";
import type { Calendar } from "@/engines/calendar";
import { es } from "@/i18n/es";
import type { DateValue } from "@/lib/infobox/schema";
import type { Quest, QuestLibrary } from "@/lib/quests/types";
import { saveQuest } from "@/server/actions/quests";
import type { ExpansionOption } from "@/server/queries/expansions";
import { button, field, heading, primary } from "../timeline/styles";
import { QuestLinks } from "./quest-links";
import { useQuestRun } from "./use-quest-run";

const text = es.quests.form;

// Crear o editar una misión. Sin <form>: Enter en un campo no envía nada.
export function QuestForm({
  worldSlug,
  campaignId,
  quest,
  pageTitle,
  library,
  calendar,
  expansions,
  onDone,
}: {
  worldSlug: string;
  campaignId: string;
  /** null: una misión nueva. */
  quest: Quest | null;
  /** El título de la página enlazada, si se pudo leer. */
  pageTitle: string | null;
  library: QuestLibrary;
  /** El calendario predeterminado; sin él no se sugieren fechas. */
  calendar: Calendar | null;
  expansions: ExpansionOption[];
  onDone: () => void;
}) {
  const { run, error, setError, pending } = useQuestRun();
  const [title, setTitle] = useState(quest?.title ?? "");
  const [requirements, setRequirements] = useState(quest?.requirements ?? "");
  const [rewards, setRewards] = useState(quest?.rewards ?? "");
  const [expansionId, setExpansionId] = useState(quest?.expansionId ?? "");
  const [start, setStart] = useState<DateValue>({
    day: quest?.suggestedStartDay ?? null,
    precision: "day",
  });
  const [end, setEnd] = useState<DateValue>({
    day: quest?.suggestedEndDay ?? null,
    precision: "day",
  });
  // undefined: no se tocó el buscador (al editar queda la página que tenía)
  const [picked, setPicked] = useState<PickedPage | null | undefined>(undefined);
  const shownPage = picked === undefined ? pageTitle : (picked?.title ?? null);
  const hasPage = picked === undefined ? Boolean(quest?.pageId) : picked !== null;

  const save = async () => {
    if (!title.trim()) {
      setError(text.noTitle);
      return;
    }
    const saved = await run(() =>
      saveQuest({
        worldSlug,
        id: quest?.id ?? null,
        campaignId,
        title,
        // sin tocar el buscador no se manda nada: el enlace queda como estaba
        ...(picked !== undefined && { pageId: picked?.id ?? null }),
        requirements,
        rewards,
        suggestedStartDay: start.day,
        suggestedEndDay: end.day,
        expansionId: expansionId || null,
      }),
    );
    if (saved) onDone();
  };

  const heading2 = quest ? text.editQuest : text.newQuest;
  return (
    <section
      aria-label={heading2}
      className="border-wiki-border bg-wiki-panel rounded-wiki flex min-w-0 flex-col gap-3 border p-3 text-sm"
    >
      <h2 className="font-bold">{heading2}</h2>

      <label className="flex flex-col gap-1">
        <span className={heading}>{text.title}</span>
        <input
          value={title}
          maxLength={120}
          disabled={pending}
          onChange={(event) => setTitle(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.preventDefault();
          }}
          className={field}
        />
      </label>

      <div className="flex flex-col gap-1">
        <p className={heading}>{text.page}</p>
        <p className="text-xs break-words" aria-live="polite">
          {shownPage !== null ? text.linkedPage(shownPage) : hasPage ? "—" : text.noPage}
        </p>
        <PageSearch worldSlug={worldSlug} onPick={setPicked} disabled={pending} />
        <p className="text-wiki-muted text-xs">{text.pageHint}</p>
        {hasPage && (
          <button
            type="button"
            disabled={pending}
            onClick={() => setPicked(null)}
            className="text-wiki-link self-start text-xs hover:underline disabled:opacity-60"
          >
            {text.clearPage}
          </button>
        )}
      </div>

      <label className="flex flex-col gap-1">
        <span className={heading}>{text.requirements}</span>
        <textarea
          value={requirements}
          maxLength={1000}
          rows={3}
          disabled={pending}
          onChange={(event) => setRequirements(event.target.value)}
          className={field}
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className={heading}>{text.rewards}</span>
        <textarea
          value={rewards}
          maxLength={1000}
          rows={3}
          disabled={pending}
          onChange={(event) => setRewards(event.target.value)}
          className={field}
        />
      </label>

      {calendar ? (
        <div className="flex flex-col gap-1">
          <div className="grid gap-3 pane-sm:grid-cols-2">
            <fieldset className="flex min-w-0 flex-col gap-1">
              <legend className={`${heading} mb-1`}>{text.start}</legend>
              <DateInput calendar={calendar} value={start} onChange={setStart} />
            </fieldset>
            <fieldset className="flex min-w-0 flex-col gap-1">
              <legend className={`${heading} mb-1`}>{text.end}</legend>
              <DateInput calendar={calendar} value={end} onChange={setEnd} />
            </fieldset>
          </div>
          <p className="text-wiki-muted text-xs">{text.windowHint}</p>
        </div>
      ) : (
        <p className="text-wiki-muted text-xs">{text.noCalendar}</p>
      )}

      {expansions.length > 0 && (
        <label className="flex flex-col gap-1">
          <span className={heading}>{text.expansion}</span>
          <select
            value={expansionId}
            disabled={pending}
            onChange={(event) => setExpansionId(event.target.value)}
            className={field}
          >
            <option value="">{text.noExpansion}</option>
            {expansions.map((expansion) => (
              <option key={expansion.id} value={expansion.id}>
                {expansion.icon ? `${expansion.icon} ` : ""}
                {expansion.name}
              </option>
            ))}
          </select>
        </label>
      )}

      {quest ? (
        <QuestLinks
          worldSlug={worldSlug}
          quest={quest}
          quests={library.quests}
          links={library.links}
        />
      ) : (
        <p className="text-wiki-muted text-xs">{es.quests.links.saveFirst}</p>
      )}

      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={pending} onClick={() => void save()} className={primary}>
          {pending ? text.saving : text.save}
        </button>
        <button type="button" disabled={pending} onClick={onDone} className={button}>
          {text.cancel}
        </button>
      </div>
    </section>
  );
}
