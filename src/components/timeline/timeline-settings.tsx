"use client";

import { CaretDownIcon } from "@/components/icons/caret-down";
import { CaretUpIcon } from "@/components/icons/caret-up";
import { TrashIcon } from "@/components/icons/trash";
import { useRouter } from "@/components/panels/panel-context";
import { type KeyboardEvent, type ReactNode, useState } from "react";
import { VisibilityPicker } from "@/components/visibility/visibility-picker";
import type { Calendar } from "@/engines/calendar";
import { es } from "@/i18n/es";
import { type Lane, type LaneColor, laneColors, type TimelineInfo } from "@/lib/timeline/types";
import type { AudienceGroups, VisibilityValue } from "@/lib/visibility";
import {
  deleteLane,
  deleteTimeline,
  moveLane,
  moveTimeline,
  saveLane,
  saveTimeline,
} from "@/server/actions/timelines";
import { button, danger, field, heading, primary } from "./styles";
import { useTimelineRun } from "./use-timeline-run";

const text = es.timeline.edit;
const icon = `${button} shrink-0 px-2`;
const blurOnEnter = (event: KeyboardEvent<HTMLInputElement>) => {
  if (event.key === "Enter") event.currentTarget.blur();
};

type Run = ReturnType<typeof useTimelineRun>["run"];
type Block = "line" | "lanes" | "new";

// Líneas y carriles (GM): crear, renombrar, ordenar y borrar. Con `current` null solo se puede crear una línea.
export function TimelineSettings({
  worldSlug,
  timelines,
  calendars,
  groups,
  current,
}: {
  worldSlug: string;
  timelines: TimelineInfo[];
  calendars: Calendar[];
  groups: AudienceGroups;
  current: { timeline: TimelineInfo; lanes: Lane[] } | null;
}) {
  const router = useRouter();
  const { run, error, pending } = useTimelineRun();
  // el error se muestra en el bloque que lo causó
  const [source, setSource] = useState<Block>("line");
  const runIn =
    (block: Block): Run =>
    (action) => {
      setSource(block);
      return run(action);
    };
  const errorIn = (block: Block) =>
    source === block && error ? (
      <p role="alert" className="text-wiki-danger text-xs">
        {error}
      </p>
    ) : null;

  return (
    <section
      aria-label={text.settings}
      className="border-wiki-border bg-wiki-panel rounded-wiki flex min-w-0 flex-col gap-4 border p-3 text-sm"
    >
      {current && (
        <>
          <LineFields
            key={current.timeline.id}
            worldSlug={worldSlug}
            timelines={timelines}
            calendars={calendars}
            groups={groups}
            timeline={current.timeline}
            run={runIn("line")}
            pending={pending}
            error={errorIn("line")}
            onDeleted={() => router.replace(`/w/${worldSlug}/linea`)}
          />
          <Lanes
            worldSlug={worldSlug}
            timelineId={current.timeline.id}
            lanes={current.lanes}
            run={runIn("lanes")}
            pending={pending}
            error={errorIn("lanes")}
          />
        </>
      )}
      <NewTimeline
        worldSlug={worldSlug}
        calendars={calendars}
        run={runIn("new")}
        pending={pending}
        error={errorIn("new")}
        onCreated={(id) => router.push(`/w/${worldSlug}/linea?linea=${id}`)}
      />
    </section>
  );
}

function CalendarSelect({
  calendars,
  value,
  disabled,
  onChange,
}: {
  calendars: Calendar[];
  value: string;
  disabled: boolean;
  onChange: (id: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className={heading}>{text.calendar}</span>
      <select
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className={field}
      >
        {calendars.map((one) => (
          <option key={one.id} value={one.id}>
            {one.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function LineFields({
  worldSlug,
  timelines,
  calendars,
  groups,
  timeline,
  run,
  pending,
  error,
  onDeleted,
}: {
  worldSlug: string;
  timelines: TimelineInfo[];
  calendars: Calendar[];
  groups: AudienceGroups;
  timeline: TimelineInfo;
  run: Run;
  pending: boolean;
  error: ReactNode;
  onDeleted: () => void;
}) {
  const [name, setName] = useState(timeline.name);
  const [description, setDescription] = useState(timeline.description);
  const [calendarId, setCalendarId] = useState(timeline.calendarId);
  const [visibility, setVisibility] = useState<VisibilityValue>({
    visibility: timeline.visibility ?? "all",
    visibleTo: timeline.visibleTo ?? [],
  });
  const at = timelines.findIndex((one) => one.id === timeline.id);

  const save = () =>
    run(() =>
      saveTimeline({ worldSlug, id: timeline.id, calendarId, name, description, ...visibility }),
    );
  const move = (direction: "up" | "down") =>
    run(() => moveTimeline({ worldSlug, id: timeline.id, direction }));
  const remove = async () => {
    if (!window.confirm(text.confirmDeleteTimeline(timeline.name))) return;
    if (await run(() => deleteTimeline({ worldSlug, id: timeline.id }))) onDeleted();
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold">{text.thisTimeline}</h2>
        <div className="flex gap-1">
          <button
            type="button"
            aria-label={text.moveTimelineUp}
            title={text.moveTimelineUp}
            disabled={pending || at <= 0}
            onClick={() => void move("up")}
            className={icon}
          >
            <CaretUpIcon size={14} aria-hidden />
          </button>
          <button
            type="button"
            aria-label={text.moveTimelineDown}
            title={text.moveTimelineDown}
            disabled={pending || at < 0 || at >= timelines.length - 1}
            onClick={() => void move("down")}
            className={icon}
          >
            <CaretDownIcon size={14} aria-hidden />
          </button>
        </div>
      </div>
      <label className="flex flex-col gap-1">
        <span className={heading}>{text.name}</span>
        <input
          value={name}
          maxLength={80}
          disabled={pending}
          onChange={(event) => setName(event.target.value)}
          className={field}
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className={heading}>{text.description}</span>
        <textarea
          value={description}
          maxLength={500}
          rows={2}
          disabled={pending}
          onChange={(event) => setDescription(event.target.value)}
          className={field}
        />
      </label>
      <CalendarSelect
        calendars={calendars}
        value={calendarId}
        disabled={pending}
        onChange={setCalendarId}
      />
      <VisibilityPicker
        value={visibility}
        groups={groups}
        inheritLabel={text.inheritTimeline}
        onChange={setVisibility}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          disabled={pending || !name.trim()}
          onClick={() => void save()}
          className={primary}
        >
          {text.saveTimeline}
        </button>
        <button type="button" disabled={pending} onClick={() => void remove()} className={danger}>
          {text.deleteTimeline}
        </button>
      </div>
      {error}
    </div>
  );
}

function ColorSelect({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: LaneColor;
  disabled: boolean;
  onChange: (color: LaneColor) => void;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value as LaneColor)}
      className={field}
    >
      {laneColors.map((color) => (
        <option key={color} value={color}>
          {text.colorNames[color]}
        </option>
      ))}
    </select>
  );
}

function Lanes({
  worldSlug,
  timelineId,
  lanes,
  run,
  pending,
  error,
}: {
  worldSlug: string;
  timelineId: string;
  lanes: Lane[];
  run: Run;
  pending: boolean;
  error: ReactNode;
}) {
  const [name, setName] = useState("");
  const [color, setColor] = useState<LaneColor>("plata");

  const update = (lane: Lane, change: Partial<Lane>) =>
    run(() =>
      saveLane({
        worldSlug,
        id: lane.id,
        timelineId,
        name: change.name ?? lane.name,
        color: change.color ?? lane.color,
      }),
    );
  const move = (id: string, direction: "up" | "down") =>
    run(() => moveLane({ worldSlug, id, direction }));
  const add = async () => {
    const saved = await run(() => saveLane({ worldSlug, id: null, timelineId, name, color }));
    if (saved) setName("");
  };

  return (
    <div className="border-wiki-border flex flex-col gap-2 border-t pt-3">
      <h2 className="font-bold">{text.lanes}</h2>
      {lanes.length === 0 && <p className="text-wiki-muted">{text.noLanes}</p>}
      <ul className="flex flex-col gap-2">
        {lanes.map((lane, index) => (
          <li key={lane.id} className="flex flex-wrap items-center gap-1">
            <input
              key={lane.name}
              defaultValue={lane.name}
              maxLength={60}
              disabled={pending}
              aria-label={text.laneName(lane.name)}
              onBlur={(event) => {
                const next = event.target.value.trim();
                if (!next) event.target.value = lane.name;
                else if (next !== lane.name) void update(lane, { name: next });
              }}
              onKeyDown={blurOnEnter}
              className={`${field} w-full flex-1 pane-sm:w-auto`}
            />
            <ColorSelect
              key={lane.color}
              label={text.laneColor(lane.name)}
              value={lane.color}
              disabled={pending}
              onChange={(next) => void update(lane, { color: next })}
            />
            <button
              type="button"
              aria-label={text.moveLaneUp(lane.name)}
              title={text.moveLaneUp(lane.name)}
              disabled={pending || index === 0}
              onClick={() => void move(lane.id, "up")}
              className={icon}
            >
              <CaretUpIcon size={14} aria-hidden />
            </button>
            <button
              type="button"
              aria-label={text.moveLaneDown(lane.name)}
              title={text.moveLaneDown(lane.name)}
              disabled={pending || index === lanes.length - 1}
              onClick={() => void move(lane.id, "down")}
              className={icon}
            >
              <CaretDownIcon size={14} aria-hidden />
            </button>
            <button
              type="button"
              aria-label={text.deleteLane(lane.name)}
              title={text.deleteLane(lane.name)}
              disabled={pending}
              onClick={() => {
                if (!window.confirm(text.confirmDeleteLane(lane.name))) return;
                void run(() => deleteLane({ worldSlug, id: lane.id }));
              }}
              className={`${danger} shrink-0 px-2`}
            >
              <TrashIcon size={14} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-1">
        <input
          value={name}
          maxLength={60}
          disabled={pending}
          aria-label={text.newLane}
          placeholder={text.newLane}
          onChange={(event) => setName(event.target.value)}
          className={`${field} w-full flex-1 pane-sm:w-auto`}
        />
        <ColorSelect
          label={text.laneColor(text.newLane)}
          value={color}
          disabled={pending}
          onChange={setColor}
        />
        <button
          type="button"
          disabled={pending || !name.trim()}
          onClick={() => void add()}
          className={button}
        >
          {text.addLane}
        </button>
      </div>
      {error}
    </div>
  );
}

function NewTimeline({
  worldSlug,
  calendars,
  run,
  pending,
  error,
  onCreated,
}: {
  worldSlug: string;
  calendars: Calendar[];
  run: Run;
  pending: boolean;
  error: ReactNode;
  onCreated: (id: string) => void;
}) {
  const [name, setName] = useState("");
  const [chosen, setCalendarId] = useState("");
  // el predeterminado viene primero
  const calendarId = calendars.some((one) => one.id === chosen) ? chosen : (calendars[0]?.id ?? "");

  const create = async () => {
    const saved = await run(() =>
      saveTimeline({
        worldSlug,
        id: null,
        calendarId,
        name,
        description: "",
        visibility: "all",
        visibleTo: [],
      }),
    );
    if (!saved?.id) return;
    setName("");
    onCreated(saved.id);
  };

  return (
    <div className="border-wiki-border flex flex-col gap-2 not-first:border-t not-first:pt-3">
      <h2 className="font-bold">{text.newTimeline}</h2>
      <label className="flex flex-col gap-1">
        <span className={heading}>{text.name}</span>
        <input
          value={name}
          maxLength={80}
          disabled={pending}
          onChange={(event) => setName(event.target.value)}
          className={field}
        />
      </label>
      <CalendarSelect
        calendars={calendars}
        value={calendarId}
        disabled={pending}
        onChange={setCalendarId}
      />
      <button
        type="button"
        disabled={pending || !name.trim() || !calendarId}
        onClick={() => void create()}
        className={`${button} self-start`}
      >
        {text.createTimeline}
      </button>
      {error}
    </div>
  );
}
