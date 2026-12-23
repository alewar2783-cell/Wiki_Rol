"use client";

import { useRouter } from "@/components/panels/panel-context";
import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import type { WorldMini } from "@/lib/sheets/minis";
import { sheetPath } from "@/lib/sheet-path";
import { takeWorldMini } from "@/server/actions/minis";

const button =
  "border-wiki-border hover:bg-wiki-hover rounded-wiki border px-2 py-0.5 text-sm disabled:opacity-50";

/** «Invocar»: crea una copia del modelo (asignada a `ownerParticipationId` si lo hay) y abre su ficha. */
export function InvokeButton({
  worldSlug,
  playthroughId,
  ownerParticipationId,
  model,
  onError,
}: {
  worldSlug: string;
  playthroughId: string;
  ownerParticipationId: string | null;
  model: Pick<WorldMini, "id" | "name">;
  onError: (message: string | null) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      aria-label={es.minis.catalog.invokeNamed(model.name)}
      className={button}
      onClick={() => {
        onError(null);
        startTransition(async () => {
          const outcome = await takeWorldMini({
            worldSlug,
            playthroughId,
            modelId: model.id,
            ...(ownerParticipationId ? { ownerParticipationId } : {}),
          });
          if (outcome.ok && outcome.id) router.push(sheetPath(worldSlug, outcome.id));
          else if (!outcome.ok) onError(outcome.error);
        });
      }}
    >
      {es.minis.catalog.invoke}
    </button>
  );
}

/** «Invocar del catálogo», dentro de la pestaña Mini-fichas: los modelos que se pueden invocar para este personaje. */
export function InvokeMini({
  worldSlug,
  playthroughId,
  ownerParticipationId,
  models,
}: {
  worldSlug: string;
  playthroughId: string;
  ownerParticipationId: string;
  models: WorldMini[];
}) {
  const [error, setError] = useState<string | null>(null);
  if (models.length === 0) return null;
  return (
    <details className="border-wiki-border rounded-wiki border p-2">
      <summary className="cursor-pointer text-sm font-semibold">
        {es.minis.catalog.invokeFrom}
      </summary>
      <ul className="mt-2 flex flex-col gap-1">
        {models.map((model) => (
          <li key={model.id} className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-semibold">{model.name}</span>
            {model.templateName && (
              <span className="text-wiki-muted text-xs">{model.templateName}</span>
            )}
            <InvokeButton
              worldSlug={worldSlug}
              playthroughId={playthroughId}
              ownerParticipationId={ownerParticipationId}
              model={model}
              onError={setError}
            />
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="text-wiki-danger mt-1 text-sm">
          {error}
        </p>
      )}
    </details>
  );
}
