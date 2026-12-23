"use client";

import { useState, useTransition } from "react";
import { settingsSelect } from "@/components/settings/parts";
import { es } from "@/i18n/es";
import { setSummaryTemplate } from "@/server/actions/sessions";

// Con qué plantilla nace el resumen de las sesiones de una partida. Se guarda al elegir.
export function SummaryTemplateSelect({
  worldSlug,
  playthrough,
  value,
  templates,
}: {
  worldSlug: string;
  playthrough: { id: string; name: string };
  value: string | null;
  templates: { id: string; name: string }[];
}) {
  const [chosen, setChosen] = useState(value ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <span className="flex max-w-full flex-col items-end gap-1">
      <select
        value={chosen}
        disabled={pending}
        aria-label={es.sessions.summaryTemplateIn(playthrough.name)}
        onChange={(event) => {
          const next = event.target.value;
          const before = chosen;
          setChosen(next);
          startTransition(async () => {
            const result = await setSummaryTemplate({
              worldSlug,
              playthroughId: playthrough.id,
              templateId: next || null,
            });
            setError(result.ok ? null : result.error);
            // Si no se guardó, vuelve a mostrar lo que vale de verdad
            if (!result.ok) setChosen(before);
          });
        }}
        className={`${settingsSelect} w-[13rem] max-w-full`}
      >
        <option value="">{es.sessions.summaryTemplateNone}</option>
        {templates.map((template) => (
          <option key={template.id} value={template.id}>
            {template.name}
          </option>
        ))}
      </select>
      {error && (
        <span role="alert" className="text-wiki-danger text-xs">
          {error}
        </span>
      )}
    </span>
  );
}
