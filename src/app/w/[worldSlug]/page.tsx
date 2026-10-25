import { Crown, Swords, Users } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { InlineCreateForm } from "@/components/worlds/inline-create-form";
import { es } from "@/i18n/es";
import { createCampaign, createPlaythrough } from "@/server/actions/worlds";
import { getWorldBySlug, type WorldDetail } from "@/server/queries/worlds";

export const metadata: Metadata = { title: es.app.name };

// Portada de un mundo: campañas con sus partidas y los miembros.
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

  return (
    <AppShell worldName={world.name} worldHref={`/w/${world.slug}`}>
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

        <Campaigns world={world} isGm={isGm} />
        <Members world={world} />
      </div>
    </AppShell>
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

      <div className="grid gap-4 md:grid-cols-2">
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
                <ul className="flex flex-col gap-1">
                  {campaign.playthroughs.map((playthrough) => (
                    <li
                      key={playthrough.id}
                      className="flex items-center justify-between gap-2 text-sm"
                    >
                      <span className="flex items-center gap-2">
                        <Swords size={14} className="text-wiki-accent" />
                        {playthrough.name}
                      </span>
                      <span className="text-wiki-muted text-xs">
                        {es.worlds.participants(playthrough.participants)} ·{" "}
                        {es.worlds.playthroughStatus[playthrough.status]}
                      </span>
                    </li>
                  ))}
                </ul>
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
