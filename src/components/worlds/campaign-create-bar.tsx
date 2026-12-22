"use client";

import { useState } from "react";
import { PlusIcon } from "@/components/icons/plus";
import { UserPlusIcon } from "@/components/icons/user-plus";
import { settingsSelect } from "@/components/settings/parts";
import { InlineCreateForm } from "@/components/worlds/inline-create-form";
import { NewCharacterForm } from "@/components/worlds/new-character-form";
import { es } from "@/i18n/es";
import { createCampaign, createPlaythrough } from "@/server/actions/worlds";

type Option = { id: string; label: string };
type Kind = "playthrough" | "campaign" | "character";

/** «Nueva partida», «Nueva campaña» y «Nuevo personaje» al pie de la lista: el formulario aparece al tocar uno. */
export function CampaignCreateBar({
  worldId,
  worldSlug,
  campaigns,
  playthroughs,
  currentCampaignId,
  currentPlaythroughId,
}: {
  worldId: string;
  worldSlug: string;
  campaigns: Option[];
  playthroughs: Option[];
  currentCampaignId: string | null;
  currentPlaythroughId: string | null;
}) {
  // Sin campañas no hay dónde poner una partida: se arranca por la campaña
  const [open, setOpen] = useState<Kind | null>(campaigns.length === 0 ? "campaign" : null);
  const kinds: { kind: Kind; label: string }[] = [
    ...(campaigns.length > 0
      ? [{ kind: "playthrough" as const, label: es.worlds.newPlaythrough }]
      : []),
    { kind: "campaign", label: es.worlds.newCampaign },
    ...(playthroughs.length > 0
      ? [{ kind: "character" as const, label: es.gmCharacters.newCharacter }]
      : []),
  ];
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {kinds.map(({ kind, label }) => (
          <button
            key={kind}
            type="button"
            aria-expanded={open === kind}
            onClick={() => setOpen(open === kind ? null : kind)}
            className="btn btn-sm btn-ghost aria-expanded:text-wiki-text"
          >
            {kind === "character" ? <UserPlusIcon size={14} /> : <PlusIcon size={14} />}
            {label}
          </button>
        ))}
      </div>
      {open === "playthrough" && (
        <InlineCreateForm
          action={createPlaythrough}
          hidden={{ worldId }}
          label={es.worlds.newPlaythrough}
          placeholder={es.worlds.playthroughNamePlaceholder}
        >
          <select
            name="campaignId"
            defaultValue={currentCampaignId ?? campaigns[0]?.id}
            aria-label={es.worlds.inCampaign}
            className={settingsSelect}
          >
            {campaigns.map((one) => (
              <option key={one.id} value={one.id}>
                {one.label}
              </option>
            ))}
          </select>
        </InlineCreateForm>
      )}
      {open === "campaign" && (
        <InlineCreateForm
          action={createCampaign}
          hidden={{ worldId }}
          label={es.worlds.newCampaign}
          placeholder={es.worlds.campaignNamePlaceholder}
        />
      )}
      {open === "character" && (
        <NewCharacterForm
          worldSlug={worldSlug}
          playthroughs={playthroughs}
          currentId={currentPlaythroughId}
        />
      )}
    </div>
  );
}
