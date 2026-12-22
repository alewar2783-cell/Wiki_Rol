"use client";

import { useState } from "react";
import { DateInput } from "@/components/calendar/date-input";
import type { Calendar } from "@/engines/calendar";
import { es } from "@/i18n/es";
import type { DateValue } from "@/lib/infobox/schema";
import type { ScopeFilter } from "@/lib/timeline/partidas";
import type { CampaignScope } from "@/lib/timeline/types";
import {
  setCampaignStart,
  setPlaythroughToday,
  type TimelineOutcome,
} from "@/server/actions/timelines";
import { button, field, primary } from "./styles";
import { useTimelineRun } from "./use-timeline-run";

const text = es.timeline.scope;

const encode = (filter: ScopeFilter) =>
  filter.kind === "campaign"
    ? `c:${filter.id}`
    : filter.kind === "playthrough"
      ? `p:${filter.id}`
      : filter.kind;
const decode = (value: string): ScopeFilter =>
  value.startsWith("c:")
    ? { kind: "campaign", id: value.slice(2) }
    : value.startsWith("p:")
      ? { kind: "playthrough", id: value.slice(2) }
      : value === "common"
        ? { kind: "common" }
        : { kind: "all" };

/** Un filtro que apunta a algo que ya no existe se lee como «Todo». */
export function validFilter(filter: ScopeFilter, campaigns: CampaignScope[]): ScopeFilter {
  if (filter.kind === "campaign") {
    return campaigns.some((one) => one.id === filter.id) ? filter : { kind: "all" };
  }
  if (filter.kind === "playthrough") {
    return campaigns.some((one) => one.playthroughs.some((play) => play.id === filter.id))
      ? filter
      : { kind: "all" };
  }
  return filter;
}

type Choice = { id: string; label: string; day: number | null };

// Elegir una campaña (o una partida) y su fecha; guardar o quitar la marca.
function MarkEditor({
  calendar,
  title,
  label,
  choices,
  save,
  onDone,
}: {
  calendar: Calendar;
  title: string;
  label: string;
  choices: Choice[];
  save: (id: string, day: number | null) => Promise<TimelineOutcome>;
  onDone: () => void;
}) {
  const { run, error, pending } = useTimelineRun();
  const [chosen, setChosen] = useState(choices[0]!.id);
  const current = choices.find((one) => one.id === chosen) ?? choices[0]!;
  // null: se sigue con la fecha guardada de la elegida
  const [edited, setEdited] = useState<{ id: string; value: DateValue } | null>(null);
  const value: DateValue =
    edited?.id === current.id ? edited.value : { day: current.day, precision: "day" };

  const apply = async (day: number | null) => {
    const saved = await run(() => save(current.id, day));
    if (saved) onDone();
  };

  return (
    <div className="flex max-w-full flex-col gap-2 p-3 text-sm">
      <h2 className="font-bold">{title}</h2>
      <label className="flex min-w-0 flex-col gap-1">
        {label}
        <select
          value={current.id}
          onChange={(event) => setChosen(event.target.value)}
          className={field}
        >
          {choices.map((one) => (
            <option key={one.id} value={one.id}>
              {one.label}
            </option>
          ))}
        </select>
      </label>
      <div className="flex min-w-0 flex-col gap-1">
        <span>{text.date}</span>
        <DateInput
          calendar={calendar}
          value={value}
          onChange={(next) => setEdited({ id: current.id, value: next })}
        />
      </div>
      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={pending || value.day === null}
          onClick={() => void apply(value.day)}
          className={primary}
        >
          {pending ? text.saving : text.save}
        </button>
        {current.day !== null && (
          <button
            type="button"
            disabled={pending}
            onClick={() => void apply(null)}
            className={button}
          >
            {text.remove}
          </button>
        )}
        <button type="button" disabled={pending} onClick={onDone} className={button}>
          {text.cancel}
        </button>
      </div>
    </div>
  );
}

const playthroughsOf = (campaigns: CampaignScope[]) =>
  campaigns.flatMap((campaign) =>
    campaign.playthroughs.map((one) => ({ ...one, campaign: campaign.name })),
  );

/** Qué marcas se pueden poner: el inicio de una campaña y el «hoy» de una partida. */
export const canMark = (campaigns: CampaignScope[]) => ({
  start: campaigns.length > 0,
  today: campaigns.some((one) => one.playthroughs.length > 0),
});

/** El filtro por campaña o partida. Solo del GM (y no cuando «ve como» otro): decide quien lo usa. */
export function ScopeFilterSelect({
  campaigns,
  filter,
  onFilter,
}: {
  campaigns: CampaignScope[];
  filter: ScopeFilter;
  onFilter: (filter: ScopeFilter) => void;
}) {
  if (campaigns.length === 0) return null;
  return (
    <label className="flex max-w-full min-w-0 items-center gap-2 text-sm">
      {text.filter}
      <select
        value={encode(filter)}
        onChange={(event) => onFilter(decode(event.target.value))}
        className={`${field} min-h-11 flex-1 md:min-h-8`}
      >
        <option value="all">{text.all}</option>
        <option value="common">{text.common}</option>
        {campaigns.map((campaign) => (
          <option key={campaign.id} value={`c:${campaign.id}`}>
            {text.campaign(campaign.name)}
          </option>
        ))}
        {playthroughsOf(campaigns).map((one) => (
          <option key={one.id} value={`p:${one.id}`}>
            {text.playthrough(one.name, one.campaign)}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Marcar el inicio de una campaña o mover el «hoy» de una partida. */
export function MarkPanel({
  kind,
  worldSlug,
  calendar,
  campaigns,
  onDone,
}: {
  kind: "start" | "today";
  worldSlug: string;
  calendar: Calendar;
  campaigns: CampaignScope[];
  onDone: () => void;
}) {
  if (!canMark(campaigns)[kind]) return null;
  return (
    <section aria-label={kind === "start" ? text.markStart : text.moveToday}>
      {kind === "start" ? (
        <MarkEditor
          key="start"
          calendar={calendar}
          title={text.markStart}
          label={text.pickCampaign}
          choices={campaigns.map((one) => ({ id: one.id, label: one.name, day: one.startDay }))}
          save={(campaignId, day) => setCampaignStart({ worldSlug, campaignId, day })}
          onDone={onDone}
        />
      ) : (
        <MarkEditor
          key="today"
          calendar={calendar}
          title={text.moveToday}
          label={text.pickPlaythrough}
          choices={playthroughsOf(campaigns).map((one) => ({
            id: one.id,
            label: `${one.name} (${one.campaign})`,
            day: one.currentDay,
          }))}
          save={(playthroughId, day) => setPlaythroughToday({ worldSlug, playthroughId, day })}
          onDone={onDone}
        />
      )}
    </section>
  );
}
