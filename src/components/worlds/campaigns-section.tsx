import Link from "next/link";
import { CrownIcon } from "@/components/icons/crown";
import { UserIcon } from "@/components/icons/user";
import { FilmSlateIcon } from "@/components/icons/film-slate";
import { IdentificationCardIcon } from "@/components/icons/identification-card";
import { ScrollIcon } from "@/components/icons/scroll";
import { SwordIcon } from "@/components/icons/sword";
import { SessionControls } from "@/components/sessions/session-controls";
import { CreateSheetForm } from "@/components/sheet/create-sheet-form";
import { CharacterGmTools } from "@/components/worlds/character-gm-tools";
import { CopyLinkButton } from "@/components/worlds/copy-link-button";
import { InlineCreateForm } from "@/components/worlds/inline-create-form";
import { NewCharacterForm } from "@/components/worlds/new-character-form";
import { es } from "@/i18n/es";
import { sessionName } from "@/lib/dice/log";
import { getPublicEnv } from "@/lib/env";
import { pageHref } from "@/lib/page-path";
import { createInvite, revokeInvite } from "@/server/actions/invites";
import { createCampaign, createPlaythrough } from "@/server/actions/worlds";
import type { GameSession } from "@/server/queries/sessions";
import type { PlaythroughDetail, WorldDetail } from "@/server/queries/worlds";

export function Campaigns({
  world,
  isGm,
  sessions,
  manageSessions,
  sheetTemplates,
}: {
  world: WorldDetail;
  isGm: boolean;
  sessions: Map<string, GameSession[]>;
  /** El GM inicia y termina sesiones y crea fichas (no mientras "Ve como…"). */
  manageSessions: boolean;
  /** Moldes del mundo, para crear fichas (solo el GM). */
  sheetTemplates: { id: string; name: string }[];
}) {
  // Las fichas que se pueden copiar: las de cada personaje en sus otras partidas (HIER-05)
  const sheetsByCharacter = new Map<string, { participationId: string; label: string }[]>();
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
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-display text-[22px] font-bold">{es.worlds.campaignsTitle}</h2>

      {world.campaigns.length === 0 && (
        <p className="border-wiki-border text-wiki-muted rounded-wiki border border-dashed p-6 text-center">
          {isGm ? es.worlds.campaignsEmptyGm : es.worlds.campaignsEmpty}
        </p>
      )}

      <div className="flex flex-col gap-4">
        {world.campaigns.map((campaign) => (
          <article
            key={campaign.id}
            className="border-wiki-border bg-wiki-panel rounded-wiki overflow-hidden border"
          >
            <header className="bg-wiki-header flex items-center justify-between gap-2 px-4 py-2">
              <h3 className="text-wiki-header-fg font-bold">{campaign.name}</h3>
              <span className="text-wiki-muted text-xs">
                {es.worlds.campaignStatus[campaign.status]}
              </span>
            </header>
            <div className="flex flex-col gap-3 p-4">
              {campaign.description && (
                <p className="text-wiki-muted text-sm">{campaign.description}</p>
              )}
              {campaign.playthroughs.length === 0 ? (
                <p className="text-wiki-muted text-sm">{es.worlds.playthroughsEmpty}</p>
              ) : (
                <div className="grid gap-3 pane-md:grid-cols-2">
                  {campaign.playthroughs.map((playthrough) => (
                    <PlaythroughCard
                      key={playthrough.id}
                      worldId={world.id}
                      worldSlug={world.slug}
                      playthrough={playthrough}
                      sessions={sessions.get(playthrough.id) ?? []}
                      manageSessions={manageSessions}
                      sheetTemplates={sheetTemplates}
                      sheetsByCharacter={sheetsByCharacter}
                      isGm={isGm}
                      players={world.members.filter((member) => member.role === "player")}
                    />
                  ))}
                </div>
              )}
              {isGm && (
                <InlineCreateForm
                  action={createPlaythrough}
                  hidden={{ worldId: world.id, campaignId: campaign.id }}
                  label={es.worlds.newPlaythrough}
                  placeholder={es.worlds.playthroughNamePlaceholder}
                />
              )}
            </div>
          </article>
        ))}
      </div>

      {isGm && (
        <InlineCreateForm
          action={createCampaign}
          hidden={{ worldId: world.id }}
          label={es.worlds.newCampaign}
          placeholder={es.worlds.campaignNamePlaceholder}
        />
      )}
    </section>
  );
}

function PlaythroughCard({
  worldId,
  worldSlug,
  playthrough,
  sessions,
  manageSessions,
  sheetTemplates,
  sheetsByCharacter,
  isGm,
  players,
}: {
  worldId: string;
  worldSlug: string;
  playthrough: PlaythroughDetail;
  sessions: GameSession[];
  manageSessions: boolean;
  sheetTemplates: { id: string; name: string }[];
  sheetsByCharacter: Map<string, { participationId: string; label: string }[]>;
  isGm: boolean;
  players: { userId: string; displayName: string }[];
}) {
  return (
    <div className="border-wiki-border bg-wiki-canvas rounded-wiki flex flex-col gap-2 border p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 font-bold">
          <SwordIcon size={14} className="text-wiki-decor" />
          {playthrough.name}
        </span>
        <span className="text-wiki-muted text-xs">
          {es.worlds.playthroughStatus[playthrough.status]}
        </span>
      </div>

      {playthrough.participants.length === 0 ? (
        <p className="text-wiki-muted text-xs">{es.invites.participantsEmpty}</p>
      ) : (
        <ul className="flex flex-col gap-0.5 text-sm">
          {playthrough.participants.map((participant) => (
            <li
              key={participant.participationId}
              className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5"
            >
              <span>
                <UserIcon size={14} className="text-wiki-muted mr-1 inline align-[-2px]" />
                {participant.characterName}
                {participant.playerName && (
                  <span className="text-wiki-muted text-xs">
                    {" "}
                    · {participant.isMine ? es.invites.you : participant.playerName}
                  </span>
                )}
              </span>
              {/* Su ficha de partida (F5.5): el enlace solo sale si quien mira puede verla */}
              {participant.sheetId ? (
                <Link
                  href={`/w/${worldSlug}/fichas/${participant.sheetId}`}
                  className="text-wiki-link flex items-center gap-0.5 text-xs hover:underline"
                >
                  <IdentificationCardIcon size={12} aria-hidden /> {es.playerSheets.sheet}
                </Link>
              ) : (
                manageSessions &&
                !participant.hasSheet && (
                  <CreateSheetForm
                    worldSlug={worldSlug}
                    participationId={participant.participationId}
                    templates={sheetTemplates}
                    copies={(sheetsByCharacter.get(participant.characterId ?? "") ?? []).filter(
                      (copy) => copy.participationId !== participant.participationId,
                    )}
                  />
                )
              )}
              {isGm && (
                <CharacterGmTools
                  worldSlug={worldSlug}
                  participant={participant}
                  players={players}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      {isGm && <NewCharacterForm worldSlug={worldSlug} playthroughId={playthrough.id} />}

      <Sessions
        worldSlug={worldSlug}
        playthroughId={playthrough.id}
        sessions={sessions}
        manage={manageSessions}
      />

      {isGm && <InvitePanel worldId={worldId} playthrough={playthrough} />}
    </div>
  );
}

export const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString("es", { day: "numeric", month: "short", year: "numeric" });

/** Las sesiones de juego de una partida (SES-01, SES-03), la más nueva arriba. */
function Sessions({
  worldSlug,
  playthroughId,
  sessions,
  manage,
}: {
  worldSlug: string;
  playthroughId: string;
  sessions: GameSession[];
  manage: boolean;
}) {
  return (
    <section
      aria-label={es.sessions.title}
      className="border-wiki-border flex flex-col gap-1 border-t pt-2"
    >
      <h4 className="text-wiki-muted text-xs">{es.sessions.title}</h4>
      {sessions.length === 0 ? (
        <p className="text-wiki-muted text-xs">{es.sessions.none}</p>
      ) : (
        <ol className="flex flex-col gap-0.5 text-sm">
          {sessions.map((session) => (
            <li key={session.id} className="flex flex-wrap items-baseline gap-x-2">
              <span className={session.endedAt ? "" : "font-bold"}>{sessionName(session)}</span>
              {session.auto && (
                <span
                  title={es.sessions.autoHint}
                  className="border-wiki-border text-wiki-muted rounded-full border px-1.5 text-[10px]"
                >
                  {es.sessions.auto}
                </span>
              )}
              <span className="text-wiki-muted text-xs">
                {session.endedAt
                  ? es.sessions.dates(shortDate(session.startedAt), shortDate(session.endedAt))
                  : `${shortDate(session.startedAt)} · ${es.sessions.inProgress}`}
              </span>
              {session.summaryPageId && (
                <Link
                  href={pageHref(worldSlug, session.summaryPageId)}
                  className="text-wiki-link flex items-center gap-0.5 text-xs hover:underline"
                >
                  <ScrollIcon size={12} aria-hidden /> {es.sessions.summary}
                </Link>
              )}
              {/* El informe sale de la auditoría: solo el GM (AUDIT-06) */}
              {manage && (
                <Link
                  href={`/w/${worldSlug}/sesiones/${session.id}`}
                  className="text-wiki-link flex items-center gap-0.5 text-xs hover:underline"
                >
                  <FilmSlateIcon size={12} aria-hidden /> {es.sessions.report}
                </Link>
              )}
            </li>
          ))}
        </ol>
      )}
      {manage && (
        <SessionControls
          worldSlug={worldSlug}
          playthroughId={playthroughId}
          active={sessions.some((session) => !session.endedAt)}
        />
      )}
    </section>
  );
}

function InvitePanel({
  worldId,
  playthrough,
}: {
  worldId: string;
  playthrough: PlaythroughDetail;
}) {
  if (!playthrough.invite) {
    return (
      <form action={createInvite}>
        <input type="hidden" name="worldId" value={worldId} />
        <input type="hidden" name="playthroughId" value={playthrough.id} />
        <button type="submit" className="text-wiki-link text-xs underline-offset-4 hover:underline">
          + {es.invites.createLink}
        </button>
      </form>
    );
  }

  const url = `${getPublicEnv().siteUrl}/unirse/${playthrough.invite.code}`;
  return (
    <div className="border-wiki-border flex flex-col gap-1 border-t pt-2">
      <p className="text-wiki-muted text-xs">{es.invites.inviteTitle}</p>
      <code className="bg-wiki-bg rounded-wiki overflow-x-auto px-2 py-1 text-xs">{url}</code>
      <div className="flex items-center gap-2">
        <CopyLinkButton value={url} />
        <form action={revokeInvite}>
          <input type="hidden" name="inviteId" value={playthrough.invite.id} />
          <button
            type="submit"
            className="text-wiki-danger rounded-wiki px-2 py-1 text-xs hover:underline"
          >
            {es.invites.revoke}
          </button>
        </form>
        <span className="text-wiki-muted ml-auto text-xs">
          {es.invites.uses(playthrough.invite.uses)}
        </span>
      </div>
      <p className="text-wiki-muted text-xs">{es.invites.linkHint}</p>
    </div>
  );
}

export function Members({ world }: { world: WorldDetail }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-display text-[22px] font-bold">{es.worlds.membersTitle}</h2>
      <ul className="flex flex-wrap gap-2">
        {world.members.map((member) => (
          <li
            key={member.userId}
            className="border-wiki-border bg-wiki-panel flex items-center gap-2 rounded-full border px-3 py-1 text-sm"
          >
            {member.role === "gm" && <CrownIcon size={12} className="text-wiki-decor" />}
            {member.displayName}
            <span className="text-wiki-muted text-xs">
              {member.role === "gm" ? es.worlds.roleGm : es.worlds.rolePlayer}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
