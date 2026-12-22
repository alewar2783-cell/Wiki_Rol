"use client";

import { useState, useTransition } from "react";
import { PlayIcon } from "@/components/icons/play";
import { StopFillIcon } from "@/components/icons/stop-fill";
import { es } from "@/i18n/es";
import { endSession, startSession } from "@/server/actions/sessions";

const t = es.sessions;

/** Lo próximo que se hace con una partida: iniciar su sesión, o terminar la que está en curso. */
export function QuickSession({
  worldSlug,
  playthroughId,
  name,
  active,
}: {
  worldSlug: string;
  playthroughId: string;
  /** La partida, para nombrar el botón. */
  name: string;
  active: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, startBusy] = useTransition();
  const run = active ? endSession : startSession;
  return (
    <>
      <button
        type="button"
        disabled={busy}
        aria-label={active ? t.endIn(name) : t.startIn(name)}
        onClick={() =>
          startBusy(async () => {
            const outcome = await run({ worldSlug, playthroughId, title: undefined });
            setError(outcome.ok ? null : outcome.error);
          })
        }
        className="btn btn-sm"
      >
        {active ? <StopFillIcon size={12} /> : <PlayIcon size={13} />}
        {active ? (busy ? t.ending : t.endShort) : busy ? t.starting : t.startShort}
      </button>
      {error && (
        <span role="alert" className="text-wiki-danger basis-full text-xs">
          {error}
        </span>
      )}
    </>
  );
}
