"use client";

import { useState, useTransition } from "react";
import { settingsSelect } from "@/components/settings/parts";
import { es } from "@/i18n/es";
import { createSheet } from "@/server/actions/sheets";

// El GM crea la ficha de partida de un personaje (HIER-05): desde un molde del mundo o copiando
// la ficha que ese personaje ya tiene en otra partida.

export function CreateSheetForm({
  worldSlug,
  participationId,
  templates,
  copies,
}: {
  worldSlug: string;
  participationId: string;
  templates: { id: string; name: string }[];
  /** Otras partidas del mismo personaje que ya tienen ficha ("Lyra · Solo de Ana"). */
  copies: { participationId: string; label: string }[];
}) {
  const first = templates[0];
  const [source, setSource] = useState(first ? `template:${first.id}` : "");
  const [error, setError] = useState<string | null>(null);
  const [busy, startBusy] = useTransition();
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        startBusy(async () => {
          setError(null);
          const outcome = await createSheet({ worldSlug, participationId, source });
          if (!outcome.ok) setError(outcome.error);
        });
      }}
      className="flex flex-wrap items-center gap-2"
    >
      <select
        aria-label={es.playerSheets.source}
        value={source}
        onChange={(event) => setSource(event.target.value)}
        className={settingsSelect}
      >
        {templates.map((template) => (
          <option key={template.id} value={`template:${template.id}`}>
            {es.playerSheets.template(template.name)}
          </option>
        ))}
        {copies.map((copy) => (
          <option key={copy.participationId} value={`copy:${copy.participationId}`}>
            {es.playerSheets.copy(copy.label)}
          </option>
        ))}
      </select>
      <button
        type="submit"
        disabled={busy || !source}
        title={es.playerSheets.createHint}
        className="btn btn-sm"
      >
        {busy ? es.playerSheets.creating : es.playerSheets.create}
      </button>
      {error && (
        <p role="alert" className="text-wiki-danger w-full text-xs">
          {error}
        </p>
      )}
    </form>
  );
}
