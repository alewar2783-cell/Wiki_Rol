"use client";

import { CalendarPlusIcon } from "@/components/icons/calendar-plus";
import Link from "next/link";
import { useState } from "react";
import { es } from "@/i18n/es";
import { type EventEditor, loadEventEditor } from "@/server/actions/timelines";
import { EventForm } from "./event-form";
import { button } from "./styles";

const text = es.timeline.fromPage;

type State =
  | { status: "closed" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; data: EventEditor };

type Props = { worldSlug: string; pageId: string; pageTitle: string };

// «Agregar a la línea de tiempo» desde una página (solo el GM). Lo que el formulario necesita se pide recién al
// tocar el botón, así ver la página no cuesta nada más.
export function AddToTimeline(props: Props) {
  const [state, setState] = useState<State>({ status: "closed" });

  const open = async () => {
    setState({ status: "loading" });
    try {
      const result = await loadEventEditor(props.worldSlug);
      setState(
        result.ok
          ? { status: "ready", data: result.data }
          : { status: "error", message: result.error },
      );
    } catch {
      setState({ status: "error", message: es.timeline.screen.loadError });
    }
  };

  return (
    <AddToTimelineView
      {...props}
      state={state}
      onOpen={() => void open()}
      onClose={() => setState({ status: "closed" })}
    />
  );
}

// La parte visual, sin estado propio, así se prueba con `renderToStaticMarkup`.
export function AddToTimelineView({
  worldSlug,
  pageId,
  pageTitle,
  state,
  onOpen,
  onClose,
}: Props & { state: State; onOpen: () => void; onClose: () => void }) {
  if (state.status !== "ready") {
    const loading = state.status === "loading";
    return (
      <div className="flex flex-col items-start gap-1">
        <button
          type="button"
          disabled={loading}
          onClick={onOpen}
          className={`${button} flex items-center gap-2`}
        >
          <CalendarPlusIcon size={14} aria-hidden />
          {loading ? es.panel.loading : text.add}
        </button>
        {state.status === "error" && (
          <p role="alert" className="text-wiki-danger text-xs">
            {state.message}
          </p>
        )}
      </div>
    );
  }

  const { data } = state;
  if (data.timelines.length === 0) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <p className="text-wiki-muted">{es.timeline.screen.noTimelines}</p>
        <Link
          href={`/w/${worldSlug}/linea`}
          onClick={onClose}
          className="text-wiki-link hover:underline"
        >
          {text.goCreate}
        </Link>
        <button type="button" onClick={onClose} className={button}>
          {es.timeline.screen.close}
        </button>
      </div>
    );
  }

  // sin su calendario no se puede escribir una fecha: esa línea no se ofrece
  const usable = data.timelines.filter((timeline) =>
    data.calendars.some((calendar) => calendar.id === timeline.calendarId),
  );
  if (usable.length === 0) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <p role="alert" className="text-wiki-danger">
          {es.timeline.screen.loadError}
        </p>
        <button type="button" onClick={onClose} className={button}>
          {es.timeline.screen.close}
        </button>
      </div>
    );
  }

  return (
    <EventForm
      worldSlug={worldSlug}
      {...data}
      timelines={usable}
      campaigns={data.campaigns}
      // el título de un evento admite 120 letras
      initial={{ title: pageTitle.slice(0, 120), pageId, pageTitle }}
      onDone={onClose}
    />
  );
}
