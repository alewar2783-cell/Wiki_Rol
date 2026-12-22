"use client";

import { LightningIcon } from "@/components/icons/lightning";
import { useActionState, useState } from "react";
import { es } from "@/i18n/es";
import { setPageVisibility } from "@/server/actions/pages";
import type { AudienceOption, AudienceOptions, Visibility } from "@/server/queries/pages";
import type { FormState } from "@/server/actions/worlds";

type Props = {
  pageId: string;
  visibility: Visibility;
  visibleTo: string[];
  options: AudienceOptions;
  /** Partida en curso del GM (HIER-09): habilita el atajo "Revelar a la partida en curso". */
  currentPlaythrough: { id: string; name: string } | null;
  /** La ventanita que lo contiene ya pregunta «¿Quién puede ver esta página?». */
  hideTitle?: boolean;
};

const initialState: FormState = { error: null };

// Editor de "¿Quién puede ver esta página?" (PERMISSIONS §3, DESIGN §4). Solo para el GM.
export function VisibilityEditor({
  pageId,
  visibility,
  visibleTo,
  options,
  currentPlaythrough,
  hideTitle = false,
}: Props) {
  const [state, formAction, pending] = useActionState(setPageVisibility, initialState);
  const [mode, setMode] = useState<Visibility>(visibility === "private" ? "gm" : visibility);
  const [saved, setSaved] = useState(false);
  const selected = new Set(visibleTo);

  return (
    <div className="flex flex-col gap-3">
      <form
        action={(formData) => {
          setSaved(false);
          formAction(formData);
          setSaved(true);
        }}
        className="flex flex-col gap-3"
      >
        <input type="hidden" name="pageId" value={pageId} />
        <fieldset className="flex flex-col gap-1 text-sm">
          <legend className={hideTitle ? "sr-only" : "mb-1 font-bold"}>
            {es.pages.visibilityTitle}
          </legend>
          {(
            [
              ["gm", es.pages.visibilityGm],
              ["all", es.pages.visibilityAll],
              ["custom", es.pages.visibilityCustom],
            ] as const
          ).map(([value, label]) => (
            <label key={value} className="flex items-center gap-2">
              <input
                type="radio"
                name="visibility"
                value={value}
                checked={mode === value}
                onChange={() => setMode(value)}
              />
              {label}
            </label>
          ))}
        </fieldset>

        {mode === "custom" && (
          <div className="grid gap-3 pane-sm:grid-cols-2">
            <AudienceGroup
              title={es.pages.audienceCampaigns}
              items={options.campaigns}
              selected={selected}
            />
            <AudienceGroup
              title={es.pages.audiencePlaythroughs}
              items={options.playthroughs}
              selected={selected}
            />
            <AudienceGroup
              title={es.pages.audienceCharacters}
              items={options.characters}
              selected={selected}
            />
            <AudienceGroup
              title={es.pages.audienceParticipations}
              items={options.participations}
              selected={selected}
            />
          </div>
        )}

        {/* Pegado abajo: con «Revelar a…» la lista es larga y «Guardar» quedaba fuera de la vista */}
        <div className="bg-wiki-canvas sticky bottom-0 flex items-center gap-3 py-1.5">
          <button
            type="submit"
            disabled={pending}
            className="bg-wiki-accent text-wiki-bg rounded-wiki px-3 py-1.5 text-sm font-bold disabled:opacity-60"
          >
            {pending ? es.pages.saving : es.pages.save}
          </button>
          <p aria-live="polite" className="text-sm">
            {state.error ? (
              <span className="text-wiki-danger">{state.error}</span>
            ) : (
              saved && !pending && <span className="text-wiki-success">{es.pages.saved}</span>
            )}
          </p>
        </div>
      </form>
      {currentPlaythrough && visibility !== "all" && (
        <RevealToCurrent
          pageId={pageId}
          playthrough={currentPlaythrough}
          current={visibility === "custom" ? visibleTo : []}
          formAction={formAction}
          pending={pending}
        />
      )}
    </div>
  );
}

// Atajo PERM-01b: suma la partida en curso a quien ya puede ver la página.
function RevealToCurrent({
  pageId,
  playthrough,
  current,
  formAction,
  pending,
}: {
  pageId: string;
  playthrough: { id: string; name: string };
  current: string[];
  formAction: (formData: FormData) => void;
  pending: boolean;
}) {
  if (current.includes(playthrough.id)) {
    return (
      <p className="text-wiki-muted text-xs">{es.settings.alreadyRevealed(playthrough.name)}</p>
    );
  }
  return (
    <form action={formAction}>
      <input type="hidden" name="pageId" value={pageId} />
      <input type="hidden" name="visibility" value="custom" />
      {[...current, playthrough.id].map((id) => (
        <input key={id} type="hidden" name="audience" value={id} />
      ))}
      <button
        type="submit"
        disabled={pending}
        className="text-wiki-accent flex items-center gap-1 text-sm font-bold hover:underline disabled:opacity-60"
      >
        <LightningIcon size={14} /> {es.settings.revealToCurrent(playthrough.name)}
      </button>
    </form>
  );
}

function AudienceGroup({
  title,
  items,
  selected,
}: {
  title: string;
  items: AudienceOption[];
  selected: Set<string>;
}) {
  return (
    <fieldset className="border-wiki-border rounded-wiki flex flex-col gap-1 border p-2 text-sm">
      <legend className="text-wiki-muted px-1 text-xs">{title}</legend>
      {items.length === 0 ? (
        <p className="text-wiki-muted text-xs">{es.pages.audienceEmpty}</p>
      ) : (
        items.map((item) => (
          <label key={item.id} className="flex items-center gap-2">
            <input
              type="checkbox"
              name="audience"
              value={item.id}
              defaultChecked={selected.has(item.id)}
            />
            {item.label}
          </label>
        ))
      )}
    </fieldset>
  );
}
