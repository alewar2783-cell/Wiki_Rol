import { UserIcon } from "@/components/icons/user";
import { CrownIcon } from "@/components/icons/crown";
import { FilmSlateIcon } from "@/components/icons/film-slate";
import { IdentificationCardIcon } from "@/components/icons/identification-card";
import { ScrollIcon } from "@/components/icons/scroll";
import { SwordIcon } from "@/components/icons/sword";
import { UsersThreeIcon } from "@/components/icons/users-three";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { NewPageButton, Recents } from "@/components/panels/home-parts";
import { SessionControls } from "@/components/sessions/session-controls";
import { CreateSheetForm } from "@/components/sheet/create-sheet-form";
import { CharacterGmTools } from "@/components/worlds/character-gm-tools";
import { CopyLinkButton } from "@/components/worlds/copy-link-button";
import { InlineCreateForm } from "@/components/worlds/inline-create-form";
import { NewCharacterForm } from "@/components/worlds/new-character-form";
import { es } from "@/i18n/es";
import { sessionName } from "@/lib/dice/log";
import { getPublicEnv } from "@/lib/env";
import { createInvite, revokeInvite } from "@/server/actions/invites";
import { createCampaign, createPlaythrough } from "@/server/actions/worlds";
import { BoardScreen } from "@/components/boards/board-screen";
import { viewToSurface } from "@/lib/boards/surface";
import { getBoard, listBoards } from "@/server/queries/boards";
import { getGraph } from "@/server/queries/graph";
import { getWorldTree, type TreeNode } from "@/server/queries/pages";
import { filterGraphByScope } from "@/lib/graph/scope";
import { playthroughInScope } from "@/lib/scope/playthrough-scope";
import { getPageScopes, getPlaythroughScope, scopeTree } from "@/server/queries/playthrough-scope";
import { type GameSession, listWorldSessions } from "@/server/queries/sessions";
import { getSheetTemplateOptions } from "@/server/queries/sheets";
import { getTemplates } from "@/server/queries/templates";
import { getViewAs } from "@/server/queries/view-as";
import {
  getWorldBySlug,
  getWorldContext,
  type PlaythroughDetail,
  type WorldDetail,
} from "@/server/queries/worlds";
import { parseGraphParams } from "@/lib/graph/params";
import { pageHref } from "@/lib/page-path";

export const metadata: Metadata = { title: es.app.name };

// El inicio de un mundo: de qué tamaño es, en qué sesión están, lo último que abrió cada uno y, al lado, las campañas con sus
// partidas y los miembros (el marco lo pone layout.tsx).
// El slug de la dirección es dato de la petición: todo va dentro de Suspense (ADR-012).
export default function WorldPage(props: PageProps<"/w/[worldSlug]">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted p-8">{es.panel.loading}</p>}>
      <WorldContent params={props.params} />
    </Suspense>
  );
}

async function WorldContent({ params }: { params: Promise<{ worldSlug: string }> }) {
  const { worldSlug } = await params;
  const world = await getWorldBySlug(worldSlug);
  // No existe o no eres miembro: misma respuesta (PERMISSIONS F-20)
  if (!world) notFound();

  const isGm = world.myRole === "gm";
  // "Ver como…" (ROLE-08): los números y los enlaces también son los de ese personaje
  const context = await getWorldContext(worldSlug);
  const viewAs = context ? await getViewAs(context) : null;
  const scope = context ? await getPlaythroughScope(context, viewAs) : null;
  const [fullTree, templates, sheetTemplates, allSessions, fullGraph] = await Promise.all([
    getWorldTree(world.id, viewAs?.id),
    isGm && !viewAs ? getTemplates(world.id) : Promise.resolve([]),
    isGm && !viewAs ? getSheetTemplateOptions(world.id) : Promise.resolve([]),
    listWorldSessions(world.id),
    getGraph(world.id, parseGraphParams({}), viewAs?.id),
  ]);
  const tree = await scopeTree(world.id, fullTree, scope);
  // En "Ver como…", los enlaces a resúmenes y fichas solo salen si ese personaje puede verlos
  const seen = viewAs ? treeIds(tree) : null;
  const sessions = seen ? hideUnseenSummaries(allSessions, seen) : allSessions;
  const seenWorld = seen ? hideUnseenSheets(world, seen) : world;
  // Filtro de vista por partida: las campañas siguen (para crear partidas), pero solo con la partida elegida
  const shownWorld = scope
    ? {
        ...seenWorld,
        campaigns: seenWorld.campaigns.map((campaign) => ({
          ...campaign,
          playthroughs: campaign.playthroughs.filter((one) => playthroughInScope(scope, one.id)),
        })),
      }
    : seenWorld;
  const graph =
    fullGraph && scope
      ? filterGraphByScope(fullGraph, scope, await getPageScopes(world.id))
      : fullGraph;

  const current = isGm
    ? context?.currentPlaythrough?.id
    : context?.myParticipations.find((one) => one.id === context.activeParticipationId)
        ?.playthroughId;
  const currentSessions = (current && sessions.get(current)) || [];
  const where = world.campaigns
    .flatMap((campaign) => campaign.playthroughs.map((one) => ({ campaign, one })))
    .find(({ one }) => one.id === current);
  const pageCount = treeIds(tree).size;
  const stats = [
    { value: pageCount, label: es.panels.stats.cards(pageCount) },
    ...(graph
      ? [{ value: graph.edges.length, label: es.panels.stats.links(graph.edges.length) }]
      : []),
    { value: currentSessions.length, label: es.panels.stats.sessions(currentSessions.length) },
  ];
  const session = currentSessions[0];

  return (
    <div className="pane-lg:grid-cols-[minmax(17rem,22rem)_minmax(0,1fr)] mx-auto grid max-w-6xl gap-x-10 gap-y-8">
      <div className="flex min-w-0 flex-col gap-6">
        <header className="flex flex-col gap-2">
          <h1 className="font-display text-wiki-title text-[33px] leading-[1.05] font-bold text-balance">
            {world.name}
          </h1>
          <p className="text-wiki-text/85">
            {where ? `${where.campaign.name}, ${where.one.name}` : es.panels.noPlaythrough}
          </p>
          {world.description && <p className="text-wiki-muted text-sm">{world.description}</p>}
          <p className="text-wiki-muted flex items-center gap-1.5 text-sm">
            {isGm ? (
              <CrownIcon size={14} className="text-wiki-decor" />
            ) : (
              <UsersThreeIcon size={14} />
            )}
            {isGm ? es.worlds.youAreGm : es.worlds.youArePlayer}
          </p>
          <dl className="mt-2 flex gap-7">
            {stats.map((stat) => (
              <div key={stat.label} className="flex flex-col-reverse">
                <dt className="text-wiki-muted text-[13.5px]">{stat.label}</dt>
                <dd className="text-[22px] leading-tight font-bold tabular-nums">{stat.value}</dd>
              </div>
            ))}
          </dl>
        </header>

        {session && (
          <SessionCard worldSlug={world.slug} session={session} report={isGm && !viewAs} />
        )}
        <Recents />
        {isGm && !viewAs && <NewPageButton worldId={world.id} templates={templates} />}
      </div>

      <div className="flex min-w-0 flex-col gap-8">
        <WorldCanvas
          worldId={world.id}
          worldSlug={world.slug}
          viewAsId={viewAs?.id}
          canEdit={isGm && !viewAs}
          pages={isGm && !viewAs ? flatPages(tree) : []}
        />
        <Campaigns
          world={shownWorld}
          isGm={isGm}
          sessions={sessions}
          manageSessions={isGm && !viewAs}
          sheetTemplates={sheetTemplates}
        />
        <Members world={world} />
      </div>
    </div>
  );
}

/** La sesión en curso o la última de la partida actual. Lleva al resumen o, si es el GM, al informe. */
function SessionCard({
  worldSlug,
  session,
  report,
}: {
  worldSlug: string;
  session: GameSession;
  report: boolean;
}) {
  const href = session.summaryPageId
    ? pageHref(worldSlug, session.summaryPageId)
    : report
      ? `/w/${worldSlug}/sesiones/${session.id}`
      : null;
  const body = (
    <>
      <span className="text-wiki-muted block text-[13.5px]">
        {session.endedAt ? es.panels.lastSession : es.panels.sessionNow}
      </span>
      <span className="font-display block text-[19px] leading-snug font-bold">
        {sessionName(session)}
      </span>
      <span className="text-wiki-text/85 block text-sm">{shortDate(session.startedAt)}</span>
    </>
  );
  const box = `bg-wiki-panel rounded-wiki block border-l-[3px] px-4 py-3 ${
    session.endedAt ? "border-wiki-border" : "border-wiki-accent"
  }`;
  return href ? (
    <Link href={href} className={`${box} hover:bg-wiki-hover`}>
      {body}
    </Link>
  ) : (
    <div className={box}>{body}</div>
  );
}

function Campaigns({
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

/** Las páginas que se ven en el árbol (en "Ver como…", las que ve ese personaje). */
function treeIds(tree: TreeNode[]): Set<string> {
  const seen = new Set<string>();
  const walk = (nodes: TreeNode[]) =>
    nodes.forEach((node) => {
      seen.add(node.id);
      walk(node.children);
    });
  walk(tree);
  return seen;
}

function hideUnseenSummaries(
  sessions: Map<string, GameSession[]>,
  seen: Set<string>,
): Map<string, GameSession[]> {
  return new Map(
    [...sessions].map(([playthroughId, list]) => [
      playthroughId,
      list.map((session) =>
        session.summaryPageId && !seen.has(session.summaryPageId)
          ? { ...session, summaryPageId: null }
          : session,
      ),
    ]),
  );
}

/** Lo mismo con las fichas de partida (F5.5). */
function hideUnseenSheets(world: WorldDetail, seen: Set<string>): WorldDetail {
  return {
    ...world,
    campaigns: world.campaigns.map((campaign) => ({
      ...campaign,
      playthroughs: campaign.playthroughs.map((playthrough) => ({
        ...playthrough,
        participants: playthrough.participants.map((participant) =>
          participant.sheetPageId && !seen.has(participant.sheetPageId)
            ? { ...participant, sheetId: null, sheetPageId: null }
            : participant,
        ),
      })),
    })),
  };
}

const shortDate = (iso: string) =>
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

function Members({ world }: { world: WorldDetail }) {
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

const flatPages = (nodes: TreeNode[]): { id: string; title: string }[] =>
  nodes.flatMap((n) => [
    ...(n.kind === "folder" ? [] : [{ id: n.id, title: n.title }]),
    ...flatPages(n.children),
  ]);

/**
 * El lienzo del mundo, a la derecha del inicio: el primer lienzo que esta persona ve (la base ya filtra por visibilidad).
 * Todavía no hay forma de marcar cuál es «el lienzo del mundo»: se usa el primero (pregunta abierta en QUESTIONS.md).
 */
async function WorldCanvas({
  worldId,
  worldSlug,
  viewAsId,
  canEdit,
  pages,
}: {
  worldId: string;
  worldSlug: string;
  viewAsId: string | undefined;
  canEdit: boolean;
  pages: { id: string; title: string }[];
}) {
  const boards = await listBoards(worldId, viewAsId);
  const first = boards.find((one) => one.kind === "canvas");
  const view = first ? await getBoard(worldId, first.id, viewAsId) : null;
  if (!view) {
    // Sin lienzo visible: un lugar vacío, con la invitación a crearlo solo para el GM
    return (
      <section
        aria-label={es.panels.canvas.label}
        className="border-wiki-border text-wiki-muted rounded-wiki flex min-h-48 flex-col items-center justify-center gap-3 border border-dashed p-6 text-center"
      >
        <p>{es.panels.canvas.empty}</p>
        {canEdit && (
          <Link
            href={`/w/${worldSlug}/tableros`}
            className="bg-wiki-accent text-wiki-bg rounded-wiki min-h-10 px-4 py-2 font-semibold"
          >
            {es.panels.canvas.create}
          </Link>
        )}
      </section>
    );
  }
  const { nodes, edges } = viewToSurface(view);
  return (
    <section aria-label={view.board.name} className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-display text-[22px] font-bold">{view.board.name}</h2>
        <Link
          href={`/w/${worldSlug}/tableros/${view.board.id}`}
          className="text-wiki-link text-sm underline"
        >
          {es.panels.canvas.open}
        </Link>
      </div>
      <BoardScreen
        worldSlug={worldSlug}
        board={view.board}
        initialNodes={nodes}
        initialEdges={edges}
        canEdit={canEdit}
        pages={pages}
      />
    </section>
  );
}
