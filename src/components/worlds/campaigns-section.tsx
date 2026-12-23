import Link from "next/link";
import { FileTextIcon } from "@/components/icons/file-text";
import { FilmSlateIcon } from "@/components/icons/film-slate";
import { FlagIcon } from "@/components/icons/flag";
import { ScrollIcon } from "@/components/icons/scroll";
import { SwordIcon } from "@/components/icons/sword";
import { SessionControls } from "@/components/sessions/session-controls";
import { SummaryTemplateSelect } from "@/components/sessions/summary-template-select";
import { OpenRow } from "@/components/settings/fold";
import { InviteRow } from "@/components/settings/invite-row";
import {
  Chip,
  Initial,
  linedList,
  Row,
  settingsRow,
  SubSection,
} from "@/components/settings/parts";
import { StatusSelect } from "@/components/settings/status-select";
import { TrashByName } from "@/components/settings/trash-by-name";
import { CreateSheetForm } from "@/components/sheet/create-sheet-form";
import { CampaignCreateBar } from "@/components/worlds/campaign-create-bar";
import { CharacterGmTools } from "@/components/worlds/character-gm-tools";
import { QuickSession } from "@/components/worlds/quick-session";
import { es } from "@/i18n/es";
import { sessionName } from "@/lib/dice/log";
import { pageHref } from "@/lib/page-path";
import { sheetPath } from "@/lib/sheet-path";
import { setCampaignStatus, setPlaythroughStatus } from "@/server/actions/settings";
import { trashCampaign, trashPlaythrough } from "@/server/actions/trash";
import type { GameSession } from "@/server/queries/sessions";
import type { Participant, PlaythroughDetail, WorldDetail } from "@/server/queries/worlds";

// Campañas y partidas en Ajustes (solo el GM, mockup v3). Cada partida se lee de un vistazo: nombre, estado, quiénes la
// juegan y lo próximo que se hace (iniciar o terminar su sesión). Lo demás se abre tocándola.

type SheetCopy = { participationId: string; label: string };

const campaignOptions = (["planned", "active", "finished"] as const).map((value) => ({
  value,
  label: es.worlds.campaignStatus[value],
}));
const playthroughOptions = (["active", "paused", "finished"] as const).map((value) => ({
  value,
  label: es.worlds.playthroughStatus[value],
}));
const SHOWN_SESSIONS = 3;

export function Campaigns({
  world,
  sessions,
  sheetTemplates,
  sessionTemplates,
  summaryTemplates,
  currentPlaythroughId,
}: {
  world: WorldDetail;
  sessions: Map<string, GameSession[]>;
  /** Plantillas de ficha del mundo, para crear fichas. */
  sheetTemplates: { id: string; name: string }[];
  /** Plantillas de página de tipo «Sesión». */
  sessionTemplates: { id: string; name: string }[];
  /** La plantilla del resumen de cada partida que tiene una. */
  summaryTemplates: Map<string, string>;
  /** La partida en curso del GM. */
  currentPlaythroughId: string | null;
}) {
  // Las fichas que se pueden copiar: las de cada personaje en sus otras partidas (HIER-05)
  const sheetsByCharacter = new Map<string, SheetCopy[]>();
  for (const campaign of world.campaigns) {
    for (const playthrough of campaign.playthroughs) {
      for (const participant of playthrough.participants) {
        if (!participant.characterId || !participant.hasSheet) continue;
        const list = sheetsByCharacter.get(participant.characterId) ?? [];
        list.push({
          participationId: participant.participationId,
          label: `${participant.characterName} · ${playthrough.name}`,
        });
        sheetsByCharacter.set(participant.characterId, list);
      }
    }
  }
  const players = world.members.filter((member) => member.role === "player");

  return (
    <>
      {world.campaigns.length === 0 && (
        <p className="text-wiki-muted text-sm">{es.worlds.campaignsEmptyGm}</p>
      )}
      {world.campaigns.map((campaign) => (
        <article
          key={campaign.id}
          aria-label={campaign.name}
          className="border-wiki-glass-line rounded-wiki-panel shrink-0 overflow-hidden border"
        >
          <header className="border-wiki-line flex min-h-11 flex-wrap items-center gap-2 border-b px-3 py-1.5">
            <FlagIcon size={17} className="text-wiki-muted shrink-0" />
            <h4 className="min-w-0 text-[14px] max-md:flex-1 max-md:basis-[35%] font-bold break-words">
              {campaign.name}
            </h4>
            <StatusSelect
              action={setCampaignStatus}
              id={campaign.id}
              value={campaign.status}
              options={campaignOptions}
              label={`${campaign.name}: estado`}
            />
            <TrashByName
              id={campaign.id}
              name={campaign.name}
              warning={es.trash.campaignWarning}
              action={trashCampaign}
            />
          </header>
          <div className="flex flex-col gap-2 p-2">
            {campaign.description && (
              <p className="text-wiki-muted px-1 text-[12.5px]">{campaign.description}</p>
            )}
            {campaign.playthroughs.length === 0 && (
              <p className="text-wiki-muted px-1 text-[12.5px]">{es.worlds.playthroughsEmpty}</p>
            )}
            {campaign.playthroughs.map((playthrough) => (
              <PlaythroughCard
                key={playthrough.id}
                worldId={world.id}
                worldSlug={world.slug}
                playthrough={playthrough}
                sessions={sessions.get(playthrough.id) ?? []}
                current={playthrough.id === currentPlaythroughId}
                sheetTemplates={sheetTemplates}
                sessionTemplates={sessionTemplates}
                summaryTemplateId={summaryTemplates.get(playthrough.id) ?? null}
                sheetsByCharacter={sheetsByCharacter}
                players={players}
              />
            ))}
          </div>
        </article>
      ))}
      <CampaignCreateBar
        worldId={world.id}
        worldSlug={world.slug}
        campaigns={world.campaigns.map(({ id, name }) => ({ id, label: name }))}
        playthroughs={world.campaigns.flatMap((campaign) =>
          campaign.playthroughs.map(({ id, name }) => ({
            id,
            label: `${name} (${campaign.name})`,
          })),
        )}
        currentCampaignId={
          world.campaigns.find((campaign) =>
            campaign.playthroughs.some((one) => one.id === currentPlaythroughId),
          )?.id ?? null
        }
        currentPlaythroughId={currentPlaythroughId}
      />
    </>
  );
}

const withPlayer = (participant: Participant) =>
  `${participant.characterName} (${participant.playerName ?? es.gmCharacters.noPlayer})`;

function PlaythroughCard({
  worldId,
  worldSlug,
  playthrough,
  sessions,
  current,
  sheetTemplates,
  sessionTemplates,
  summaryTemplateId,
  sheetsByCharacter,
  players,
}: {
  worldId: string;
  worldSlug: string;
  playthrough: PlaythroughDetail;
  sessions: GameSession[];
  current: boolean;
  sheetTemplates: { id: string; name: string }[];
  sessionTemplates: { id: string; name: string }[];
  summaryTemplateId: string | null;
  sheetsByCharacter: Map<string, SheetCopy[]>;
  players: { userId: string; displayName: string }[];
}) {
  const { participants } = playthrough;
  const last = sessions[0];
  const active = sessions.some((session) => !session.endedAt);
  const finished = playthrough.status === "finished";

  return (
    <OpenRow
      className={`${settingsRow} px-3 py-2`}
      head={
        <>
          <SwordIcon size={17} className="text-wiki-muted shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <b className="text-[14px] font-bold break-words">{playthrough.name}</b>
              {current && <Chip tone="gm">{es.worlds.inUse}</Chip>}
            </span>
            <span className="text-wiki-muted block text-[12.5px]">
              {[
                es.worlds.playthroughStatus[playthrough.status],
                es.worlds.participants(participants.length),
                es.worlds.sessionCount(sessions.length),
              ].join(" · ")}
            </span>
          </span>
        </>
      }
      actions={
        <>
          {last && (
            <Link
              href={`/w/${worldSlug}/sesiones/${last.id}`}
              title={sessionName(last)}
              className="btn btn-sm max-md:min-h-11"
            >
              <FileTextIcon size={14} />
              {sessionName({ number: last.number, title: null })}
            </Link>
          )}
          {(active || !finished) && (
            <QuickSession
              worldSlug={worldSlug}
              playthroughId={playthrough.id}
              name={playthrough.name}
              active={active}
            />
          )}
        </>
      }
      below={
        participants.length > 0 && (
          <p className="border-wiki-line text-wiki-muted mt-1 mb-1 ml-[7px] border-l-2 pl-3.5 text-[12.5px]">
            {participants.map(withPlayer).join(" · ")}
          </p>
        )
      }
    >
      <SubSection title={es.settings.charactersSection}>
        {participants.length === 0 ? (
          <p className="text-wiki-muted text-[12.5px]">{es.invites.participantsEmpty}</p>
        ) : (
          <ul className={linedList}>
            {participants.map((participant) => (
              <li key={participant.participationId} className="py-1">
                <CharacterRow
                  worldSlug={worldSlug}
                  participant={participant}
                  players={players}
                  sheetTemplates={sheetTemplates}
                  copies={(sheetsByCharacter.get(participant.characterId ?? "") ?? []).filter(
                    (copy) => copy.participationId !== participant.participationId,
                  )}
                />
              </li>
            ))}
          </ul>
        )}
      </SubSection>
      <Sessions
        worldSlug={worldSlug}
        playthroughId={playthrough.id}
        sessions={sessions}
        canStart={!active && !finished}
      />
      <SubSection title={es.worlds.settingsOf}>
        <InviteRow worldId={worldId} playthrough={playthrough} title={es.invites.inviteTitle} />
        <Row
          icon={ScrollIcon}
          title={es.sessions.summaryTemplate}
          hint={es.sessions.summaryTemplateHint}
        >
          <SummaryTemplateSelect
            worldSlug={worldSlug}
            playthrough={{ id: playthrough.id, name: playthrough.name }}
            value={summaryTemplateId}
            templates={sessionTemplates}
          />
        </Row>
        <Row icon={FlagIcon} title={es.worlds.statusTitle} hint={es.settings.statusHint}>
          <StatusSelect
            action={setPlaythroughStatus}
            id={playthrough.id}
            value={playthrough.status}
            options={playthroughOptions}
            label={`${playthrough.name}: estado`}
          />
          <TrashByName
            id={playthrough.id}
            name={playthrough.name}
            warning={es.trash.playthroughWarning}
            action={trashPlaythrough}
          />
        </Row>
      </SubSection>
    </OpenRow>
  );
}

/** Un personaje de la partida: su ficha a mano; el jugador, la invitación y crear la ficha se abren al tocarlo. */
function CharacterRow({
  worldSlug,
  participant,
  players,
  sheetTemplates,
  copies,
}: {
  worldSlug: string;
  participant: Participant;
  players: { userId: string; displayName: string }[];
  sheetTemplates: { id: string; name: string }[];
  copies: SheetCopy[];
}) {
  const noSheet = !participant.sheetId && !participant.hasSheet;
  return (
    <OpenRow
      head={
        <>
          <Initial name={participant.characterName} />
          <span className="min-w-0 flex-1">
            <b className="block text-[14px] font-semibold break-words">
              {participant.characterName}
            </b>
            <span className="text-wiki-muted block text-[12.5px]">
              {[
                participant.playerName ?? es.gmCharacters.noPlayer,
                noSheet ? es.worlds.noSheet : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </span>
        </>
      }
      actions={
        // El enlace solo sale si quien mira puede ver la ficha (F5.5)
        participant.sheetId && (
          <Link
            href={sheetPath(worldSlug, participant.sheetId)}
            className="btn btn-sm max-md:min-h-11"
          >
            {es.playerSheets.sheet}
          </Link>
        )
      }
    >
      <div className="flex flex-col gap-3 pb-1 md:pl-10">
        {noSheet && (
          <CreateSheetForm
            worldSlug={worldSlug}
            participationId={participant.participationId}
            templates={sheetTemplates}
            copies={copies}
          />
        )}
        <CharacterGmTools worldSlug={worldSlug} participant={participant} players={players} />
      </div>
    </OpenRow>
  );
}

const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString("es", { day: "numeric", month: "short", year: "numeric" });

/** Las sesiones de una partida (SES-01, SES-03), la más nueva arriba: las últimas a la vista y el resto al pedirlo. */
function Sessions({
  worldSlug,
  playthroughId,
  sessions,
  canStart,
}: {
  worldSlug: string;
  playthroughId: string;
  sessions: GameSession[];
  canStart: boolean;
}) {
  const row = (session: GameSession) => (
    <li key={session.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 px-1.5 py-1.5">
      <span className="min-w-[min(12rem,100%)] flex-1">
        <span className="flex flex-wrap items-center gap-x-2 text-[14px] font-semibold">
          {sessionName(session)}
          {session.auto && (
            <span title={es.sessions.autoHint}>
              <Chip>{es.sessions.auto}</Chip>
            </span>
          )}
        </span>
        <span className="text-wiki-muted block text-[12.5px]">
          {session.endedAt
            ? es.sessions.dates(shortDate(session.startedAt), shortDate(session.endedAt))
            : `${shortDate(session.startedAt)} · ${es.sessions.inProgress}`}
        </span>
      </span>
      <span className="ml-auto flex items-center gap-1">
        {session.summaryPageId && (
          <Link
            href={pageHref(worldSlug, session.summaryPageId)}
            className="btn btn-sm btn-quiet max-md:min-h-11"
          >
            <ScrollIcon size={14} aria-hidden /> {es.sessions.summary}
          </Link>
        )}
        {/* El informe sale de la auditoría: solo el GM (AUDIT-06) */}
        <Link
          href={`/w/${worldSlug}/sesiones/${session.id}`}
          className="btn btn-sm btn-quiet max-md:min-h-11"
        >
          <FilmSlateIcon size={14} aria-hidden /> {es.sessions.report}
        </Link>
      </span>
    </li>
  );
  const older = sessions.slice(SHOWN_SESSIONS);
  return (
    <SubSection title={es.sessions.title}>
      {sessions.length === 0 ? (
        <p className="text-wiki-muted text-[12.5px]">{es.sessions.none}</p>
      ) : (
        <ol className={linedList}>{sessions.slice(0, SHOWN_SESSIONS).map(row)}</ol>
      )}
      {older.length > 0 && (
        <details>
          <summary className="text-wiki-link min-h-7 cursor-pointer text-[12.5px] font-semibold max-md:min-h-11">
            {es.sessions.older(older.length)}
          </summary>
          <ol className={linedList}>{older.map(row)}</ol>
        </details>
      )}
      {canStart && (
        <SessionControls worldSlug={worldSlug} playthroughId={playthroughId} active={false} />
      )}
    </SubSection>
  );
}
