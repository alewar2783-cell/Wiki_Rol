"use client";

import { useEffect, useState } from "react";
import { es } from "@/i18n/es";
import { defaultPlaythrough, launchTarget, pendingQuests, statusOf } from "@/lib/quests/rules";
import type { Quest, QuestLibrary, QuestState, QuestStatus } from "@/lib/quests/types";
import type { ScopeFilter } from "@/lib/timeline/partidas";
import type { CampaignScope } from "@/lib/timeline/types";
import { loadQuestLibrary } from "@/server/actions/quests";
import { button, field, heading } from "../timeline/styles";
import { ProposalSlot, useStatusChange } from "./status-with-event";

const text = es.quests.predefined;

// La lista de «Eventos predeterminados»: las misiones que todavía no se resolvieron en una partida, cada una con
// «Lanzar». Sin estado propio, así se prueba con `renderToStaticMarkup`.
export function PredefinedListView({
  quests,
  states,
  playthroughId,
  busy,
  error,
  errorQuestId,
  onLaunch,
}: {
  quests: Quest[];
  states: QuestState[];
  playthroughId: string;
  busy: boolean;
  error?: string | null;
  /** La misión cuyo cambio falló: el error se muestra en su fila. */
  errorQuestId?: string | null;
  onLaunch: (quest: Quest, to: QuestStatus) => void;
}) {
  if (quests.length === 0) return <p className="text-wiki-muted text-sm">{text.noQuests}</p>;
  const pending = pendingQuests(quests, states, playthroughId);
  if (pending.length === 0) return <p className="text-wiki-muted text-sm">{text.none}</p>;
  return (
    <ul className="flex flex-col gap-2">
      {pending.map((quest) => {
        const status = statusOf(states, playthroughId, quest.id);
        const target = launchTarget(status);
        return (
          <li
            key={quest.id}
            className="border-wiki-border rounded-wiki flex min-w-0 flex-wrap items-center gap-2 border p-2 text-sm"
          >
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="font-bold break-words">{quest.title}</span>
              <span className="text-wiki-muted text-xs">
                {target ? text.willBe(es.quests.status[target]) : text.alreadyActive}
              </span>
            </div>
            {target && (
              <button
                type="button"
                disabled={busy}
                aria-label={text.launchQuest(quest.title)}
                onClick={() => onLaunch(quest, target)}
                className={button}
              >
                {text.launch}
              </button>
            )}
            {error && errorQuestId === quest.id && (
              <p role="alert" className="text-wiki-danger basis-full text-xs">
                {error}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** En el tablero de una partida: la lista; la propuesta de evento la abre el tablero, igual que con el selector. */
export function PredefinedBoardSection({
  quests,
  states,
  playthroughId,
  change,
  onClose,
}: {
  quests: Quest[];
  states: QuestState[];
  playthroughId: string;
  change: ReturnType<typeof useStatusChange>;
  onClose: () => void;
}) {
  return (
    <section
      aria-label={text.title}
      className="border-wiki-border bg-wiki-panel rounded-wiki flex min-w-0 flex-col gap-2 border p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold">{text.title}</h2>
        <button type="button" onClick={onClose} className={button}>
          {text.close}
        </button>
      </div>
      <p className="text-wiki-muted text-xs">{text.hint}</p>
      <PredefinedListView
        quests={quests}
        states={states}
        playthroughId={playthroughId}
        busy={change.pending}
        error={change.error}
        errorQuestId={change.source}
        onLaunch={(quest, to) => void change.request(quest, to)}
      />
    </section>
  );
}

export type PanelLoad =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; library: QuestLibrary; pageTitles: Record<string, string> };

// El panel de la línea de tiempo: elige la partida y muestra lo que sigue (la lista, ya armada por quien lo usa).
export function PredefinedPanelView({
  campaigns,
  playthroughId,
  onPlaythrough,
  load,
  list,
  onClose,
}: {
  campaigns: CampaignScope[];
  playthroughId: string | null;
  onPlaythrough: (id: string) => void;
  load: PanelLoad;
  list: React.ReactNode;
  onClose: () => void;
}) {
  const withPlaythroughs = campaigns.filter((one) => one.playthroughs.length > 0);
  return (
    <section
      aria-label={text.title}
      className="border-wiki-border bg-wiki-panel rounded-wiki flex min-w-0 flex-col gap-3 border p-3 text-sm"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold">{text.title}</h2>
        <button type="button" onClick={onClose} className={button}>
          {text.close}
        </button>
      </div>
      <p className="text-wiki-muted text-xs">{text.hint}</p>
      {playthroughId === null ? (
        <p className="text-wiki-muted">{text.noPlaythroughs}</p>
      ) : (
        <>
          <label className="flex flex-col gap-1 pane-sm:max-w-sm">
            <span className={heading}>{text.playthrough}</span>
            <select
              value={playthroughId}
              onChange={(event) => onPlaythrough(event.target.value)}
              className={field}
            >
              {withPlaythroughs.map((campaign) => (
                <optgroup key={campaign.id} label={campaign.name}>
                  {campaign.playthroughs.map((one) => (
                    <option key={one.id} value={one.id}>
                      {one.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          {load.status === "loading" && (
            <p className="text-wiki-muted" role="status">
              {text.loading}
            </p>
          )}
          {load.status === "error" && (
            <p role="alert" className="text-wiki-danger">
              {load.message}
            </p>
          )}
          {load.status === "ready" && list}
        </>
      )}
    </section>
  );
}

/**
 * «Eventos predeterminados» en la línea de tiempo (solo el GM). Abre con la partida del filtro de la pantalla; la
 * biblioteca de su campaña se pide al abrir y se vuelve a pedir cuando algo cambió.
 */
export function PredefinedEvents({
  worldSlug,
  campaigns,
  filter,
  preferTimelineId,
  onClose,
}: {
  worldSlug: string;
  campaigns: CampaignScope[];
  filter: ScopeFilter;
  preferTimelineId: string;
  onClose: () => void;
}) {
  const [chosen, setChosen] = useState(() => defaultPlaythrough(campaigns, filter));
  // la partida elegida puede haber desaparecido (borrada en otra pestaña)
  const playthroughId =
    campaigns.some((one) => one.playthroughs.some((play) => play.id === chosen)) && chosen
      ? chosen
      : defaultPlaythrough(campaigns, { kind: "all" });
  const campaign = campaigns.find((one) =>
    one.playthroughs.some((play) => play.id === playthroughId),
  );
  const playthrough = campaign?.playthroughs.find((one) => one.id === playthroughId);
  const campaignId = campaign?.id;

  const [load, setLoad] = useState<PanelLoad>({ status: "loading" });
  const [reload, setReload] = useState(0);
  // al cambiar de campaña se vuelve a empezar; al recargar por un cambio, se sigue mostrando lo anterior
  const [shownFor, setShownFor] = useState(campaignId);
  if (shownFor !== campaignId) {
    setShownFor(campaignId);
    setLoad({ status: "loading" });
  }

  useEffect(() => {
    if (!campaignId) return;
    let alive = true;
    loadQuestLibrary({ worldSlug, campaignId })
      .then((result) => {
        if (!alive) return;
        setLoad(
          result.ok
            ? { status: "ready", ...result.data }
            : { status: "error", message: result.error },
        );
      })
      .catch(() => {
        if (alive) setLoad({ status: "error", message: text.loadError });
      });
    return () => {
      alive = false;
    };
  }, [worldSlug, campaignId, reload]);

  const states = load.status === "ready" ? load.library.states : [];
  const change = useStatusChange({
    worldSlug,
    playthroughId: playthroughId ?? "",
    states,
    onChanged: () => setReload((n) => n + 1),
  });

  return (
    <PredefinedPanelView
      campaigns={campaigns}
      playthroughId={playthroughId}
      onPlaythrough={setChosen}
      load={load}
      onClose={onClose}
      list={
        load.status === "ready" && playthrough && playthroughId ? (
          <>
            <ProposalSlot
              worldSlug={worldSlug}
              change={change}
              states={load.library.states}
              playthrough={playthrough}
              pageTitles={load.pageTitles}
              preferTimelineId={preferTimelineId}
            />
            <PredefinedListView
              quests={load.library.quests}
              states={load.library.states}
              playthroughId={playthroughId}
              busy={change.pending}
              error={change.error}
              errorQuestId={change.source}
              onLaunch={(quest, to) => void change.request(quest, to)}
            />
          </>
        ) : null
      }
    />
  );
}
