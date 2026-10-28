import { Crown, Swords, Users } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CreatePageForm } from "@/components/pages/create-page-form";
import { PageTree } from "@/components/pages/page-tree";
import { CopyLinkButton } from "@/components/worlds/copy-link-button";
import { InlineCreateForm } from "@/components/worlds/inline-create-form";
import { es } from "@/i18n/es";
import { getPublicEnv } from "@/lib/env";
import { createInvite, revokeInvite } from "@/server/actions/invites";
import { createCampaign, createPlaythrough } from "@/server/actions/worlds";
import { getWorldTree } from "@/server/queries/pages";
import { getTemplates } from "@/server/queries/templates";
import { getViewAs } from "@/server/queries/view-as";
import {
  getWorldBySlug,
  getWorldContext,
  type PlaythroughDetail,
  type WorldDetail,
} from "@/server/queries/worlds";

export const metadata: Metadata = { title: es.app.name };

// Portada de un mundo: campañas con sus partidas y los miembros (el marco lo pone layout.tsx).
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
  // "Ver como…" (ROLE-08): el árbol del móvil también se ve como ese personaje
  const context = isGm ? await getWorldContext(worldSlug) : null;
  const viewAs = context ? await getViewAs(context) : null;
  const [tree, templates] = await Promise.all([
    getWorldTree(world.id, viewAs?.id),
    isGm && !viewAs ? getTemplates(world.id) : Promise.resolve([]),
  ]);

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-wiki-accent text-3xl font-bold md:text-4xl">
          {world.name}
        </h1>
        {world.description && <p className="text-wiki-muted">{world.description}</p>}
        <p className="text-wiki-muted flex items-center gap-1 text-sm">
          {isGm ? <Crown size={14} className="text-wiki-accent" /> : <Users size={14} />}
          {isGm ? es.worlds.youAreGm : es.worlds.youArePlayer}
        </p>
      </header>

      {/* En el móvil no hay panel lateral: el árbol de páginas se muestra aquí */}
      <section className="flex flex-col gap-2 md:hidden">
        <h2 className="text-xl font-bold">{es.pages.treeTitle}</h2>
        <div className="border-wiki-border bg-wiki-panel rounded-wiki border p-2 text-sm">
          <PageTree nodes={tree} worldSlug={world.slug} isGm={isGm && !viewAs} />
          {isGm && !viewAs && (
            <CreatePageForm
              worldId={world.id}
              worldSlug={world.slug}
              label={es.pages.newPage}
              templates={templates}
            />
          )}
        </div>
      </section>

      <Campaigns world={world} isGm={isGm} />
      <Members world={world} />
    </div>
  );
}

function Campaigns({ world, isGm }: { world: WorldDetail; isGm: boolean }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-bold">{es.worlds.campaignsTitle}</h2>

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
                <div className="grid gap-3 md:grid-cols-2">
                  {campaign.playthroughs.map((playthrough) => (
                    <PlaythroughCard
                      key={playthrough.id}
                      worldId={world.id}
                      playthrough={playthrough}
                      isGm={isGm}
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
  playthrough,
  isGm,
}: {
  worldId: string;
  playthrough: PlaythroughDetail;
  isGm: boolean;
}) {
  return (
    <div className="border-wiki-border bg-wiki-canvas rounded-wiki flex flex-col gap-2 border p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 font-bold">
          <Swords size={14} className="text-wiki-accent" />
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
            <li key={participant.participationId}>
              🧝 {participant.characterName}
              {participant.playerName && (
                <span className="text-wiki-muted text-xs">
                  {" "}
                  · {participant.isMine ? es.invites.you : participant.playerName}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      {isGm && <InvitePanel worldId={worldId} playthrough={playthrough} />}
    </div>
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
      <h2 className="text-xl font-bold">{es.worlds.membersTitle}</h2>
      <ul className="flex flex-wrap gap-2">
        {world.members.map((member) => (
          <li
            key={member.userId}
            className="border-wiki-border bg-wiki-panel flex items-center gap-2 rounded-full border px-3 py-1 text-sm"
          >
            {member.role === "gm" && <Crown size={12} className="text-wiki-accent" />}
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
