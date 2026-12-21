import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { WikiHome } from "@/components/wiki/wiki-home";
import { es } from "@/i18n/es";
import { pageHref } from "@/lib/page-path";
import { pageCount, wikiSections } from "@/lib/wiki/sections";
import { getWorldTree } from "@/server/queries/pages";
import { getPlaythroughScope, scopeTree } from "@/server/queries/playthrough-scope";
import { getViewAs } from "@/server/queries/view-as";
import { getSectionImages } from "@/server/queries/wiki-sections";
import { splitDiaries } from "@/server/queries/workspace";
import { getWorldContext } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${es.nav.wiki} — ${es.app.name}` };

// La portada de la Wiki: una tarjeta por sección. Cada sección es una carpeta con su propia página.
export default function WikiPage(props: PageProps<"/w/[worldSlug]/wiki">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <WikiContent params={props.params} />
    </Suspense>
  );
}

async function WikiContent({ params }: { params: Promise<{ worldSlug: string }> }) {
  const { worldSlug } = await params;
  const world = await getWorldContext(worldSlug);
  if (!world) notFound();
  const viewAs = await getViewAs(world);
  const [fullTree, scope] = await Promise.all([
    getWorldTree(world.id, viewAs?.id),
    getPlaythroughScope(world, viewAs),
  ]);
  // Lo mismo que muestra la lista: sin los diarios ni las fichas, que van en Personajes
  const { tree } = await splitDiaries(world.id, await scopeTree(world.id, fullTree, scope));
  const { sections, loose } = wikiSections(tree);
  const images = await getSectionImages(
    sections.map((one) => one.id),
    viewAs?.id,
  );
  return (
    <WikiHome
      worldSlug={world.slug}
      worldName={world.name}
      canEdit={world.myRole === "gm" && !viewAs}
      sections={sections.map((one) => ({
        id: one.id,
        title: one.title,
        icon: one.icon,
        position: one.position,
        href: pageHref(world.slug, one.id, one.title),
        pages: pageCount(one.children),
        image: images[one.id] ?? null,
        isCollection: one.ownCollectionId !== null,
        hidden: one.visibility === "gm",
      }))}
      loose={loose.map((one) => ({
        id: one.id,
        title: one.title,
        href: pageHref(world.slug, one.id, one.title),
      }))}
    />
  );
}
