import { CrownIcon } from "@/components/icons/crown";
import { UsersThreeIcon } from "@/components/icons/users-three";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CreateWorldCanvas } from "@/components/boards/create-world-canvas";
import { shortDate } from "@/components/worlds/campaigns-section";
import { NewPageButton, Recents } from "@/components/panels/home-parts";
import { es } from "@/i18n/es";
import { sessionName } from "@/lib/dice/log";
import { BoardScreen } from "@/components/boards/board-screen";
import { viewToSurface } from "@/lib/boards/surface";
import { getBoard, listBoards } from "@/server/queries/boards";
import { getGraph } from "@/server/queries/graph";
import { getWorldTree, type TreeNode } from "@/server/queries/pages";
import { filterGraphByScope } from "@/lib/graph/scope";
import { getPageScopes, getPlaythroughScope, scopeTree } from "@/server/queries/playthrough-scope";
import { type GameSession, listWorldSessions } from "@/server/queries/sessions";
import { getTemplates } from "@/server/queries/templates";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldBySlug, getWorldContext } from "@/server/queries/worlds";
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
  const [fullTree, templates, allSessions, fullGraph] = await Promise.all([
    getWorldTree(world.id, viewAs?.id),
    isGm && !viewAs ? getTemplates(world.id) : Promise.resolve([]),
    listWorldSessions(world.id),
    getGraph(world.id, parseGraphParams({}), viewAs?.id),
  ]);
  const tree = await scopeTree(world.id, fullTree, scope);
  // En "Ver como…", los enlaces a resúmenes y fichas solo salen si ese personaje puede verlos
  const seen = viewAs ? treeIds(tree) : null;
  const sessions = seen ? hideUnseenSummaries(allSessions, seen) : allSessions;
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
          worldName={world.name}
          worldSlug={world.slug}
          viewAsId={viewAs?.id}
          canEdit={isGm && !viewAs}
          pages={isGm && !viewAs ? flatPages(tree) : []}
        />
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
  worldName,
  worldSlug,
  viewAsId,
  canEdit,
  pages,
}: {
  worldId: string;
  worldName: string;
  worldSlug: string;
  viewAsId: string | undefined;
  canEdit: boolean;
  pages: { id: string; title: string }[];
}) {
  // El lienzo del mundo es el lienzo que se llama como el mundo (los de personajes tienen otro nombre)
  const boards = await listBoards(worldId, viewAsId);
  const mine = boards.find((one) => one.kind === "canvas" && sameName(one.name, worldName));
  const view = mine ? await getBoard(worldId, mine.id, viewAsId) : null;
  if (!view) {
    // Sin lienzo visible: un lugar vacío, con la invitación a crearlo solo para el GM
    return (
      <section
        aria-label={es.panels.canvas.label}
        className="border-wiki-border text-wiki-muted rounded-wiki flex min-h-48 flex-col items-center justify-center gap-3 border border-dashed p-6 text-center"
      >
        <p>{es.panels.canvas.empty}</p>
        {canEdit && <CreateWorldCanvas worldSlug={worldSlug} name={worldName} />}
      </section>
    );
  }
  const { nodes, edges } = viewToSurface(view);
  return (
    <section aria-label={view.board.name} className="flex flex-col gap-2">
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

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
