import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { GraphNoticeView } from "@/components/graph/graph-notice-view";
import { GraphScreen } from "@/components/graph/graph-screen";
import { es } from "@/i18n/es";
import { parseGraphParams } from "@/lib/graph/params";
import { getGraph } from "@/server/queries/graph";
import { getGraphImages } from "@/server/queries/graph-images";
import { getAudienceOptions } from "@/server/queries/pages";
import { filterGraphByScope } from "@/lib/graph/scope";
import { getPageScopes, getPlaythroughScope } from "@/server/queries/playthrough-scope";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${es.graph.title} — ${es.app.name}` };

// El grafo de conexiones del mundo (F10a). Lo que llega ya está filtrado en la base según quién mira
// ("Ver como…" incluido): lo que no se puede ver no existe para el navegador.
export default function GraphPage(props: PageProps<"/w/[worldSlug]/grafo">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <GraphContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function GraphContent({
  params,
  searchParams,
}: {
  params: Promise<{ worldSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ worldSlug }, query] = await Promise.all([params, searchParams]);
  const world = await getWorldContext(worldSlug);
  if (!world) notFound();
  const viewAs = await getViewAs(world);
  const graphParams = parseGraphParams(query);
  const fullData = await getGraph(world.id, graphParams, viewAs?.id);
  // Filtro de vista por partida (solo GM): nodos y conexiones de otras partidas quedan fuera
  const scope = await getPlaythroughScope(world, viewAs);
  const data =
    fullData && scope
      ? filterGraphByScope(fullData, scope, await getPageScopes(world.id))
      : fullData;
  // Solo el GM sin «Ver como…» edita el grafo (el cliente además exige puntero fino: escritorio)
  const canEdit = world.myRole === "gm" && !viewAs;
  const [groups, images] = await Promise.all([
    canEdit ? getAudienceOptions(world.id) : null,
    getGraphImages(data, viewAs?.id),
  ]);
  const title = <h1 className="text-2xl font-bold">{es.graph.title}</h1>;

  // El mundo y la pertenencia ya se resolvieron: `null` acá es un fallo (p. ej. el tiempo de espera de la
  // base), no una página que no existe.
  return data ? (
    <GraphScreen
      data={data}
      params={graphParams}
      worldSlug={world.slug}
      canEdit={canEdit}
      groups={groups}
      images={images}
      title={title}
    />
  ) : (
    <div className="flex flex-col gap-4">
      {title}
      <GraphNoticeView kind="error" worldSlug={world.slug} />
    </div>
  );
}
