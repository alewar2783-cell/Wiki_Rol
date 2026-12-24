"use client";

import { FlagIcon } from "@/components/icons/flag";
import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import { holdPageCode } from "@/components/pages/canonical-page-path";
import type { AudienceOption } from "@/lib/visibility";
import { setPageScope } from "@/server/actions/pages";

// Herramientas del GM: el ámbito de una página (HIER-10). Común a todo el mundo, lore de una
// campaña (común a sus partidas) o de una partida.
export function ScopeSelect({
  pageId,
  value,
  campaigns,
  playthroughs,
}: {
  pageId: string;
  /** "world", "campaign:<id>" o "playthrough:<id>". */
  value: string;
  campaigns: AudienceOption[];
  playthroughs: AudienceOption[];
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="flex items-center gap-1 font-bold">
        <FlagIcon size={12} /> {es.scope.label}
      </span>
      <select
        defaultValue={value}
        disabled={pending}
        onChange={(event) => {
          const scope = event.target.value;
          holdPageCode(pageId);
          startTransition(async () => setError((await setPageScope(pageId, scope)).error));
        }}
        className="border-wiki-border bg-wiki-bg rounded-wiki self-start border px-2 py-1"
      >
        <option value="world">{es.scope.world}</option>
        <optgroup label={es.scope.campaignsGroup}>
          {campaigns.map((campaign) => (
            <option key={campaign.id} value={`campaign:${campaign.id}`}>
              {es.scope.campaign(campaign.label)}
            </option>
          ))}
        </optgroup>
        <optgroup label={es.scope.playthroughsGroup}>
          {playthroughs.map((playthrough) => (
            <option key={playthrough.id} value={`playthrough:${playthrough.id}`}>
              {es.scope.playthrough(playthrough.label)}
            </option>
          ))}
        </optgroup>
      </select>
      <span className="text-wiki-muted text-xs">{es.scope.hint}</span>
      {error && <span className="text-wiki-danger text-xs">{error}</span>}
    </label>
  );
}
