"use client";

import { useState } from "react";
import { es } from "@/i18n/es";
import { copiesNotice } from "@/lib/timeline/form";
import { copyTargets, type PlaythroughChoice } from "@/lib/timeline/partidas";
import type { CampaignScope, TimelineEvent } from "@/lib/timeline/types";
import { copyEvent, makeEventCommon } from "@/server/actions/timelines";
import { button, heading, primary } from "./styles";
import { useTimelineRun } from "./use-timeline-run";

const text = es.timeline.partida;

// Lo que el GM hace desde el detalle de un evento con las partidas: copiarlo a otras o, si es de una partida,
// pasarlo a la historia común (solo ese evento; las otras copias no se tocan).
export function PartidaActions({
  worldSlug,
  event,
  campaigns,
  events,
}: {
  worldSlug: string;
  event: TimelineEvent;
  campaigns: CampaignScope[];
  /** Todos los eventos de la línea, sin filtrar. */
  events: TimelineEvent[];
}) {
  const { run, error, pending } = useTimelineRun();
  const [open, setOpen] = useState(false);
  const [ids, setIds] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const targets = copyTargets(campaigns, event, events);

  const copy = async () => {
    const done = await run(() => copyEvent({ worldSlug, id: event.id, playthroughIds: ids }));
    if (!done) return;
    setNotice(text.copied(ids.length));
    setOpen(false);
    setIds([]);
  };

  const makeCommon = async () => {
    if (!window.confirm(text.confirmCommon(event.title, event.playthroughName ?? ""))) return;
    const done = await run(() => makeEventCommon({ worldSlug, id: event.id }));
    if (done) setNotice([text.nowCommon, copiesNotice(done.others)].filter(Boolean).join(" "));
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {targets.length > 0 && (
          <button
            type="button"
            aria-expanded={open}
            disabled={pending}
            onClick={() => setOpen(!open)}
            className={button}
          >
            {text.copy}
          </button>
        )}
        {event.playthroughId !== null && (
          <button
            type="button"
            disabled={pending}
            onClick={() => void makeCommon()}
            className={button}
          >
            {text.makeCommon}
          </button>
        )}
      </div>
      {open && (
        <CopyPicker
          targets={targets}
          ids={ids}
          pending={pending}
          onChange={setIds}
          onCopy={() => void copy()}
          onCancel={() => setOpen(false)}
        />
      )}
      {notice && (
        <p role="status" className="text-xs">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}
    </div>
  );
}

// Las partidas a las que copiar, agrupadas por campaña, con casillas.
export function CopyPicker({
  targets,
  ids,
  pending,
  onChange,
  onCopy,
  onCancel,
}: {
  targets: PlaythroughChoice[];
  ids: string[];
  pending: boolean;
  onChange: (ids: string[]) => void;
  onCopy: () => void;
  onCancel: () => void;
}) {
  const groups = [...new Set(targets.map((one) => one.campaignName))];
  return (
    <fieldset className="flex min-w-0 flex-col" disabled={pending}>
      <legend className={`${heading} mb-1`}>{text.copyTo}</legend>
      {groups.map((campaign) => (
        <div key={campaign} role="group" aria-label={campaign} className="flex flex-col">
          <p className="text-wiki-muted truncate text-xs">{campaign}</p>
          {targets
            .filter((one) => one.campaignName === campaign)
            .map((one) => (
              <label key={one.id} className="flex min-h-8 items-center gap-2 py-1 pl-3 text-sm">
                <input
                  type="checkbox"
                  checked={ids.includes(one.id)}
                  onChange={(event) =>
                    onChange(
                      event.target.checked ? [...ids, one.id] : ids.filter((id) => id !== one.id),
                    )
                  }
                />
                <span className="min-w-0 break-words">{one.name}</span>
              </label>
            ))}
        </div>
      ))}
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={pending || ids.length === 0}
          onClick={onCopy}
          className={primary}
        >
          {pending ? text.copying : text.copyDo}
        </button>
        <button type="button" disabled={pending} onClick={onCancel} className={button}>
          {es.timeline.edit.cancel}
        </button>
      </div>
    </fieldset>
  );
}
