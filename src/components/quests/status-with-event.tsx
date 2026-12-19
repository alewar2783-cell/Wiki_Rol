"use client";

import { useRouter } from "@/components/panels/panel-context";
import { useEffect, useState } from "react";
import { es } from "@/i18n/es";
import {
  changeBlocked,
  eventDraftFor,
  eventInitialFor,
  needsEvent,
  statusOf,
  todayOf,
} from "@/lib/quests/rules";
import type { Quest, QuestState, QuestStatus } from "@/lib/quests/types";
import {
  loadQuestEventEditor,
  type QuestEventContext,
  setQuestStatus,
} from "@/server/actions/quests";
import { EventForm } from "../timeline/event-form";
import { button, primary } from "../timeline/styles";
import { useQuestRun } from "./use-quest-run";

const text = es.quests.proposal;

type QuestRef = Pick<Quest, "id" | "title" | "pageId">;
type PlaythroughRef = { id: string; name: string };

export type ProposalLoad =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; data: QuestEventContext };

type ViewProps = {
  worldSlug: string;
  quest: QuestRef;
  pageTitle: string | null;
  playthrough: PlaythroughRef;
  to: QuestStatus;
  state: ProposalLoad;
  /** Si hay una línea abierta, el evento va ahí; si no, a la primera. */
  preferTimelineId?: string | undefined;
  /** Cambia el estado (con el evento, si se manda); devuelve el error, o null si salió bien. */
  setStatus: (eventId: string | null) => Promise<string | null>;
  onChangeWithout: () => void;
  changing: boolean;
  changeError: string | null;
  onDone: () => void;
};

// La parte visual, sin estado propio, así se prueba con `renderToStaticMarkup`.
export function StatusWithEventView({
  worldSlug,
  quest,
  pageTitle,
  playthrough,
  to,
  state,
  preferTimelineId,
  setStatus,
  onChangeWithout,
  changing,
  changeError,
  onDone,
}: ViewProps) {
  if (state.status === "loading") {
    return (
      <p className="text-wiki-muted text-sm" role="status">
        {text.loading}
      </p>
    );
  }

  const withoutEvent = (message: string, alert: boolean) => (
    <div className="border-wiki-border bg-wiki-panel rounded-wiki flex min-w-0 flex-col gap-2 border p-3 text-sm">
      <p role={alert ? "alert" : "status"} className={alert ? "text-wiki-danger" : undefined}>
        {message}
      </p>
      {changeError && (
        <p role="alert" className="text-wiki-danger text-xs">
          {changeError}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={changing} onClick={onChangeWithout} className={primary}>
          {text.changeWithout}
        </button>
        <button type="button" disabled={changing} onClick={onDone} className={button}>
          {text.cancel}
        </button>
      </div>
    </div>
  );
  if (state.status === "error") return withoutEvent(text.loadError, true);

  const { editor, existing } = state.data;
  // sin su calendario no se puede escribir una fecha: esa línea no se ofrece
  const usable = editor.timelines.filter((timeline) =>
    editor.calendars.some((calendar) => calendar.id === timeline.calendarId),
  );
  // un evento que ya existe se actualiza en su línea; si esa línea ya no sirve, se propone uno nuevo
  const current =
    existing && usable.some((one) => one.id === existing.timelineId) ? existing : null;
  const timelines = current ? usable.filter((one) => one.id === current.timelineId) : usable;
  const first = timelines.find((one) => one.id === preferTimelineId) ?? timelines[0];
  if (!first) return withoutEvent(text.noTimeline, false);

  const initial =
    current ??
    eventInitialFor(eventDraftFor(quest, playthrough, todayOf(editor.campaigns, playthrough.id)), {
      timelineId: first.id,
      pageTitle,
    });
  return (
    <EventForm
      worldSlug={worldSlug}
      timelines={timelines}
      calendars={editor.calendars}
      lanes={editor.lanes}
      groups={editor.groups}
      expansions={editor.expansions}
      initial={initial}
      campaigns={editor.campaigns}
      proposal={{
        title: text.title(quest.title, es.quests.status[to]),
        playthroughName: playthrough.name,
        saveLabel: text.save,
        updateLabel: text.update,
        skipLabel: text.skip,
        // el evento ya está guardado: si el estado falla, se explica y se puede reintentar sin duplicar
        after: async (eventId) => ((await setStatus(eventId)) === null ? null : text.statusFailed),
        skip: setStatus,
      }}
      onDone={onDone}
    />
  );
}

type Props = {
  worldSlug: string;
  quest: QuestRef;
  pageTitle: string | null;
  playthrough: PlaythroughRef;
  to: QuestStatus;
  /** El evento que la misión ya tiene en esta partida, si tiene. */
  existingEventId: string | null;
  preferTimelineId?: string | undefined;
  onDone: () => void;
};

/**
 * Al pasar una misión a «en curso» o «completada»: trae lo que el formulario necesita y lo muestra ya lleno. Guardar
 * crea (o actualiza) el evento y cambia el estado; «Saltear» cambia solo el estado.
 */
export function StatusWithEvent({ existingEventId, ...props }: Props) {
  const router = useRouter();
  const { worldSlug, quest, playthrough, to, onDone } = props;
  const [state, setState] = useState<ProposalLoad>({ status: "loading" });
  // el evento de cuando se abrió: al guardar llegan datos nuevos y el formulario no tiene que cambiar de rumbo
  const [wantedEvent] = useState(existingEventId);
  const [changing, setChanging] = useState(false);
  const [changeError, setChangeError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    loadQuestEventEditor({ worldSlug, eventId: wantedEvent })
      .then((result) => {
        if (!alive) return;
        setState(
          result.ok
            ? { status: "ready", data: result.data }
            : { status: "error", message: result.error },
        );
      })
      .catch(() => {
        if (alive) setState({ status: "error", message: text.loadError });
      });
    return () => {
      alive = false;
    };
  }, [worldSlug, wantedEvent]);

  const setStatus = async (eventId: string | null) => {
    try {
      const result = await setQuestStatus({
        worldSlug,
        playthroughId: playthrough.id,
        questId: quest.id,
        status: to,
        eventId,
      });
      return result.ok ? null : result.error;
    } catch {
      return es.quests.errors.generic;
    }
  };

  const changeWithout = async () => {
    setChanging(true);
    setChangeError(null);
    const failed = await setStatus(null);
    setChanging(false);
    router.refresh();
    if (failed) setChangeError(failed);
    else onDone();
  };

  return (
    <StatusWithEventView
      {...props}
      state={state}
      setStatus={setStatus}
      onChangeWithout={() => void changeWithout()}
      changing={changing}
      changeError={changeError}
    />
  );
}

/**
 * Cambiar el estado de misiones de una partida: si pide evento se abre la propuesta; si no, se cambia directo.
 * `onChanged` avisa cuando algo pudo haber cambiado (para quien lee los datos por su cuenta).
 */
export function useStatusChange({
  worldSlug,
  playthroughId,
  states,
  onChanged,
}: {
  worldSlug: string;
  playthroughId: string;
  states: QuestState[];
  onChanged?: () => void;
}) {
  const { run, error, pending } = useQuestRun();
  const [proposal, setProposal] = useState<{ quest: Quest; to: QuestStatus } | null>(null);
  // la misión que se está cambiando: el error se muestra en su fila
  const [source, setSource] = useState<string | null>(null);

  const blocked = changeBlocked({ proposalOpen: proposal !== null, pending });
  const request = async (quest: Quest, to: QuestStatus) => {
    // otra propuesta reemplazaría a la abierta y se perdería el evento que ya guardó
    if (blocked) return;
    setSource(quest.id);
    if (needsEvent(statusOf(states, playthroughId, quest.id), to)) {
      setProposal({ quest, to });
      return;
    }
    await run(() => setQuestStatus({ worldSlug, playthroughId, questId: quest.id, status: to }));
    onChanged?.();
  };
  const close = () => {
    setProposal(null);
    // el error de una partida no debe quedar en la fila de otra
    setSource(null);
    onChanged?.();
  };
  return { request, proposal, close, error, pending: blocked, source };
}

/** Donde se abre la propuesta de evento cuando `useStatusChange` pide una. */
export function ProposalSlot({
  worldSlug,
  change,
  states,
  playthrough,
  pageTitles,
  preferTimelineId,
}: {
  worldSlug: string;
  change: ReturnType<typeof useStatusChange>;
  states: QuestState[];
  playthrough: PlaythroughRef;
  pageTitles: Record<string, string>;
  preferTimelineId?: string | undefined;
}) {
  const open = change.proposal;
  if (!open) return null;
  return (
    <StatusWithEvent
      // otra misión u otro estado empieza de cero
      key={`${open.quest.id}:${open.to}`}
      worldSlug={worldSlug}
      quest={open.quest}
      pageTitle={open.quest.pageId ? (pageTitles[open.quest.pageId] ?? null) : null}
      playthrough={playthrough}
      to={open.to}
      existingEventId={
        states.find((one) => one.playthroughId === playthrough.id && one.questId === open.quest.id)
          ?.timelineEventId ?? null
      }
      preferTimelineId={preferTimelineId}
      onDone={change.close}
    />
  );
}
