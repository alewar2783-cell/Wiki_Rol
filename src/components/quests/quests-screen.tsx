"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Calendar } from "@/engines/calendar";
import { es } from "@/i18n/es";
import type { QuestLibrary as Library } from "@/lib/quests/types";
import type { ExpansionOption } from "@/server/queries/expansions";
import { field, heading } from "../timeline/styles";
import { QuestBoard } from "./quest-board";
import { QuestLibrary } from "./quest-library";

const text = es.quests.screen;

/** Lo que ve un jugador (o el GM «viendo como»): sin controles; su diario llega en otra entrega. */
export function QuestsPlayerNotice() {
  return <p className="text-wiki-muted">{text.playerSoon}</p>;
}

type View = "library" | "board";

// La pantalla del GM: selector de campaña y, debajo, la biblioteca o el tablero.
export function QuestsScreen({
  worldSlug,
  campaigns,
  campaignId,
  library,
  pageTitles,
  calendar,
  expansions,
}: {
  worldSlug: string;
  campaigns: { id: string; name: string }[];
  campaignId: string | null;
  library: Library | null;
  pageTitles: Record<string, string>;
  calendar: Calendar | null;
  expansions: ExpansionOption[];
}) {
  const router = useRouter();
  const [view, setView] = useState<View>("library");

  if (campaigns.length === 0) return <p className="text-wiki-muted">{text.noCampaigns}</p>;

  const tab = (value: View, label: string) => (
    <button
      type="button"
      aria-pressed={view === value}
      onClick={() => setView(value)}
      className={`rounded-wiki border px-3 py-1 text-sm ${
        view === value
          ? "bg-wiki-accent text-wiki-bg border-wiki-accent"
          : "border-wiki-border hover:bg-wiki-hover"
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <label className="flex flex-col gap-1 sm:max-w-sm">
        <span className={heading}>{text.campaign}</span>
        <select
          value={campaignId ?? ""}
          onChange={(event) =>
            router.push(`/w/${worldSlug}/misiones?campana=${event.target.value}`)
          }
          className={field}
        >
          {campaigns.map((one) => (
            <option key={one.id} value={one.id}>
              {one.name}
            </option>
          ))}
        </select>
      </label>

      {library && campaignId ? (
        <>
          <div role="group" aria-label={text.tabs} className="flex flex-wrap gap-2">
            {tab("library", text.library)}
            {tab("board", text.board)}
          </div>
          {view === "library" ? (
            <QuestLibrary
              // al cambiar de campaña se empieza de cero (formulario abierto, errores)
              key={campaignId}
              worldSlug={worldSlug}
              campaignId={campaignId}
              library={library}
              pageTitles={pageTitles}
              calendar={calendar}
              expansions={expansions}
            />
          ) : (
            <QuestBoard key={campaignId} worldSlug={worldSlug} library={library} />
          )}
        </>
      ) : (
        <p role="alert" className="text-wiki-danger text-sm">
          {text.loadError}
        </p>
      )}
    </div>
  );
}
