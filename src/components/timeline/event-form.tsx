"use client";

import { useState } from "react";
import { DateInput } from "@/components/calendar/date-input";
import { PageSearch, type PickedPage } from "@/components/maps/page-search";
import { VisibilityPicker } from "@/components/visibility/visibility-picker";
import type { Calendar } from "@/engines/calendar";
import { es } from "@/i18n/es";
import {
  draftFrom,
  type EventDraft,
  eventFromDraft,
  type EventInitial,
  clampChoice,
  lineWarning,
  pageToSend,
  type PartidaChoice,
  partidaPlan,
} from "@/lib/timeline/form";
import {
  mustChoosePlaythrough,
  type PlaythroughChoice,
  playthroughChoices,
} from "@/lib/timeline/partidas";
import type { CampaignScope, Lane, TimelineInfo } from "@/lib/timeline/types";
import type { AudienceGroups } from "@/lib/visibility";
import { writeProposed } from "@/lib/quests/proposal";
import { deleteEvent, saveEvent, saveEventInPlaythroughs } from "@/server/actions/timelines";
import type { ExpansionOption } from "@/server/queries/expansions";
import { button, danger, field, heading, primary } from "./styles";
import { useTimelineRun } from "./use-timeline-run";

const text = es.timeline.edit;

/** Lo que cambia el formulario cuando el evento se propone desde una misión (F11d). */
export type EventProposal = {
  title: string;
  playthroughName: string;
  saveLabel: string;
  updateLabel: string;
  skipLabel: string;
  /** Cambia el estado de la misión con este evento; devuelve el error, o null si salió bien. */
  after: (eventId: string) => Promise<string | null>;
  /** Cambia el estado sin evento nuevo (o con el que ya se guardó); devuelve el error, o null. */
  skip: (eventId: string | null) => Promise<string | null>;
};

// Crear o editar un evento. No depende de la pantalla de la línea: recibe las líneas que se pueden elegir con sus
// calendarios y carriles. Sin <form>: Enter en un campo no envía nada.
export function EventForm({
  worldSlug,
  timelines,
  calendars,
  lanes,
  groups,
  expansions,
  initial,
  campaigns,
  proposal,
  onDone,
}: {
  worldSlug: string;
  /** Las líneas donde puede ir; un evento guardado no cambia de línea. */
  timelines: TimelineInfo[];
  calendars: Calendar[];
  /** Los carriles de cada línea, por id de línea. */
  lanes: Record<string, Lane[]>;
  groups: AudienceGroups;
  expansions: ExpansionOption[];
  initial: EventInitial;
  /** Con su inicio y sus partidas: de ahí sale si hay que preguntar a qué partida va el evento. */
  campaigns: CampaignScope[];
  /** Un evento propuesto desde una misión (F11d): la partida es la de la misión y el estado se cambia al guardar. */
  proposal?: EventProposal | undefined;
  onDone: () => void;
}) {
  const [timelineId, setTimelineId] = useState(initial.timelineId ?? timelines[0]?.id ?? "");
  const timeline = timelines.find((one) => one.id === timelineId) ?? timelines[0];
  const own = lanes[timeline?.id ?? ""] ?? [];
  const calendar = calendars.find((one) => one.id === timeline?.calendarId);
  const [draft, setDraft] = useState(() => draftFrom(initial, own));
  // undefined: no se tocó el buscador
  const [picked, setPicked] = useState<PickedPage | null | undefined>(undefined);
  // undefined: todavía no se eligió (o, al editar, no se tocó: la partida queda como estaba)
  const [partidaPicked, setPickedPartida] = useState<PartidaChoice | undefined>(
    initial.id === undefined && initial.playthroughId
      ? { kind: "one", id: initial.playthroughId }
      : undefined,
  );
  const { run, error, setError, pending } = useTimelineRun();
  // el evento ya creado por este formulario: si lo que sigue falla, reintentar lo actualiza en vez de duplicarlo
  const [savedId, setSavedId] = useState<string | null>(null);

  if (!timeline || !calendar) return null;
  const edit = (change: Partial<EventDraft>) => setDraft((now) => ({ ...now, ...change }));
  const editing = initial.id !== undefined;
  const pageTitle = picked === undefined ? (initial.pageTitle ?? null) : (picked?.title ?? null);

  const day = draft.start.day;
  // un evento propuesto ya sabe de qué partida es: no se pregunta
  const asks = !proposal && day !== null && mustChoosePlaythrough(day, campaigns);
  const options = asks ? partidaOptions(day, campaigns, initial) : [];
  const choice = clampChoice(
    partidaPicked,
    options.map((one) => one.id),
  );
  const planned: ReturnType<typeof partidaPlan> = proposal
    ? {
        ok: true,
        plan: {
          mode: "one",
          // uno nuevo va a la partida de la misión; uno guardado conserva la suya
          ...(!editing && initial.playthroughId ? { playthroughId: initial.playthroughId } : {}),
        },
      }
    : partidaPlan({ asks, editing, choice });

  const save = async () => {
    if (!planned.ok) {
      setError(planned.error);
      return;
    }
    const { plan } = planned;
    const result = eventFromDraft(calendar, {
      ...draft,
      // al cambiar de línea, el carril elegido ya no existe
      laneId: own.some((lane) => lane.id === draft.laneId) ? draft.laneId : "",
    });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const pageId = pageToSend(initial, picked);
    const page = pageId !== undefined && { pageId };
    const write = () =>
      plan.mode === "many"
        ? saveEventInPlaythroughs({
            worldSlug,
            timelineId: timeline.id,
            ...result.value,
            ...page,
            playthroughIds: plan.playthroughIds,
          })
        : saveEvent({
            worldSlug,
            id: initial.id ?? savedId,
            timelineId: timeline.id,
            ...result.value,
            ...page,
            ...(plan.playthroughId !== undefined && { playthroughId: plan.playthroughId }),
          });
    const saved = await run(() =>
      proposal
        ? writeProposed({
            write,
            knownId: initial.id ?? savedId,
            remember: setSavedId,
            after: proposal.after,
          })
        : write(),
    );
    if (saved) onDone();
  };

  const remove = async () => {
    const id = initial.id;
    if (!id || !window.confirm(text.confirmDeleteEvent(initial.title ?? draft.title))) return;
    if (await run(() => deleteEvent({ worldSlug, id }))) onDone();
  };

  const title = proposal?.title ?? (editing ? text.editEvent : text.newEvent);
  const saveLabel = proposal && (editing || savedId) ? proposal.updateLabel : proposal?.saveLabel;
  const warning = lineWarning(timeline.visibility, draft.visibility.visibility);
  return (
    <section
      aria-label={title}
      className="border-wiki-border bg-wiki-panel rounded-wiki flex min-w-0 flex-col gap-3 border p-3 text-sm"
    >
      <h2 className="font-bold">{title}</h2>

      {!editing && timelines.length > 1 && (
        <label className="flex flex-col gap-1">
          <span className={heading}>{text.timeline}</span>
          <select
            value={timeline.id}
            disabled={pending}
            onChange={(event) => setTimelineId(event.target.value)}
            className={field}
          >
            {timelines.map((one) => (
              <option key={one.id} value={one.id}>
                {one.name}
              </option>
            ))}
          </select>
        </label>
      )}

      <label className="flex flex-col gap-1">
        <span className={heading}>{text.eventTitle}</span>
        <input
          value={draft.title}
          maxLength={120}
          disabled={pending}
          onChange={(event) => edit({ title: event.target.value })}
          className={field}
        />
      </label>

      <div className="grid gap-3 pane-sm:grid-cols-2">
        {(["start", "end"] as const).map((key) => (
          <fieldset key={key} className="flex min-w-0 flex-col gap-1">
            <legend className={`${heading} mb-1`}>{text[key]}</legend>
            <DateInput
              calendar={calendar}
              value={draft[key]}
              onChange={(value) => edit({ [key]: value })}
            />
          </fieldset>
        ))}
      </div>

      {own.length > 0 && (
        <label className="flex flex-col gap-1">
          <span className={heading}>{text.lane}</span>
          <select
            value={draft.laneId}
            disabled={pending}
            onChange={(event) => edit({ laneId: event.target.value })}
            className={field}
          >
            <option value="">{text.noLane}</option>
            {own.map((lane) => (
              <option key={lane.id} value={lane.id}>
                {lane.name}
              </option>
            ))}
          </select>
        </label>
      )}

      <label className="flex flex-col gap-1">
        <span className={heading}>{text.summary}</span>
        <textarea
          value={draft.summary}
          maxLength={500}
          rows={3}
          disabled={pending}
          onChange={(event) => edit({ summary: event.target.value })}
          className={field}
        />
      </label>

      <div className="flex flex-col gap-1">
        <p className={heading}>{text.page}</p>
        <p className="text-xs break-words" aria-live="polite">
          {pageTitle === null ? text.noPage : text.linkedPage(pageTitle)}
        </p>
        <PageSearch worldSlug={worldSlug} onPick={setPicked} disabled={pending} />
        {pageTitle !== null && (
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

      {expansions.length > 0 && (
        <label className="flex flex-col gap-1">
          <span className={heading}>{text.expansion}</span>
          <select
            value={draft.expansionId}
            disabled={pending}
            onChange={(event) => edit({ expansionId: event.target.value })}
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

      {proposal && (
        <p className="text-wiki-muted text-xs break-words">
          {es.quests.proposal.inPlaythrough(proposal.playthroughName)}
        </p>
      )}

      {asks && (
        <PartidaField
          options={options}
          editing={editing}
          // al editar sin tocar, lo que ya tenía el evento
          value={
            choice ??
            (editing && partidaPicked === undefined
              ? initial.playthroughId
                ? { kind: "one", id: initial.playthroughId }
                : { kind: "common" }
              : undefined)
          }
          disabled={pending}
          onChange={setPickedPartida}
          missing={planned.ok ? null : planned.error}
        />
      )}

      <VisibilityPicker
        value={draft.visibility}
        groups={groups}
        inheritLabel={text.inheritEvent}
        onChange={(visibility) => edit({ visibility })}
      />
      {warning && (
        <p role="status" className="text-wiki-danger text-xs">
          {warning}
        </p>
      )}

      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={pending || !planned.ok}
          onClick={() => void save()}
          className={primary}
        >
          {pending ? text.saving : (saveLabel ?? text.save)}
        </button>
        {proposal && (
          <button
            type="button"
            disabled={pending}
            onClick={async () => {
              const done = await run(async () => {
                const failed = await proposal.skip(initial.id ?? savedId);
                return failed ? { ok: false as const, error: failed } : { ok: true as const };
              });
              if (done) onDone();
            }}
            className={button}
          >
            {proposal.skipLabel}
          </button>
        )}
        <button type="button" disabled={pending} onClick={onDone} className={button}>
          {text.cancel}
        </button>
        {editing && !proposal && (
          <button
            type="button"
            disabled={pending}
            onClick={() => void remove()}
            className={`${danger} ml-auto`}
          >
            {text.deleteEvent}
          </button>
        )}
      </div>
    </section>
  );
}

/**
 * Las partidas que se pueden elegir para un evento de ese día: las de las campañas ya empezadas, y la que el evento
 * ya tiene aunque su fecha ya no caiga ahí.
 */
function partidaOptions(
  day: number,
  campaigns: CampaignScope[],
  initial: EventInitial,
): PlaythroughChoice[] {
  const options = playthroughChoices(day, campaigns);
  const own = initial.id !== undefined ? initial.playthroughId : null;
  if (!own || options.some((one) => one.id === own)) return options;
  const campaign = campaigns.find((one) => one.playthroughs.some((play) => play.id === own));
  return [
    ...options,
    { id: own, name: initial.playthroughName ?? "", campaignName: campaign?.name ?? "" },
  ];
}

const radioRow = "flex min-h-8 items-center gap-2 py-1";

// «¿De qué partida es?»: historia común, una partida (agrupadas por campaña) o, en un evento nuevo, varias.
function PartidaField({
  options,
  editing,
  value,
  disabled,
  missing,
  onChange,
}: {
  options: PlaythroughChoice[];
  editing: boolean;
  value: PartidaChoice | undefined;
  disabled: boolean;
  /** Por qué todavía no se puede guardar; null si ya se puede. */
  missing: string | null;
  onChange: (choice: PartidaChoice) => void;
}) {
  const text = es.timeline.partida;
  const groups = [...new Set(options.map((one) => one.campaignName))];
  const many = value?.kind === "many";
  const ids = value?.kind === "many" ? value.ids : [];
  return (
    <fieldset className="flex min-w-0 flex-col" disabled={disabled}>
      <legend className={`${heading} mb-1`}>{text.question}</legend>
      <label className={radioRow}>
        <input
          type="radio"
          name="partida"
          checked={value?.kind === "common"}
          onChange={() => onChange({ kind: "common" })}
        />
        <span>{text.common}</span>
      </label>
      {groups.map((campaign) => (
        <div key={campaign} role="group" aria-label={campaign} className="flex flex-col">
          <p className="text-wiki-muted mt-1 truncate text-xs">{campaign}</p>
          {options
            .filter((one) => one.campaignName === campaign)
            .map((one) => (
              <label key={one.id} className={`${radioRow} pl-3`}>
                <input
                  type="radio"
                  name="partida"
                  checked={value?.kind === "one" && value.id === one.id}
                  onChange={() => onChange({ kind: "one", id: one.id })}
                />
                <span className="min-w-0 break-words">{one.name}</span>
              </label>
            ))}
        </div>
      ))}
      {!editing && options.length > 1 && (
        <>
          <label className={`${radioRow} mt-1`}>
            <input
              type="radio"
              name="partida"
              checked={many}
              onChange={() => onChange({ kind: "many", ids: [] })}
            />
            <span>{text.many}</span>
          </label>
          {many && (
            <div className="flex flex-col pl-3">
              <p className="text-wiki-muted text-xs">{text.manyHint}</p>
              {options.map((one) => (
                <label key={one.id} className={radioRow}>
                  <input
                    type="checkbox"
                    checked={ids.includes(one.id)}
                    onChange={(event) =>
                      onChange({
                        kind: "many",
                        ids: event.target.checked
                          ? [...ids, one.id]
                          : ids.filter((id) => id !== one.id),
                      })
                    }
                  />
                  <span className="min-w-0 break-words">
                    {one.name} <span className="text-wiki-muted text-xs">({one.campaignName})</span>
                  </span>
                </label>
              ))}
            </div>
          )}
        </>
      )}
      {missing && (
        <p role="status" className="text-wiki-danger mt-1 text-xs">
          {missing}
        </p>
      )}
    </fieldset>
  );
}
