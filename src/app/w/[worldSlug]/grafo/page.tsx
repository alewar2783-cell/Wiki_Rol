import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { GraphNoticeView } from "@/components/graph/graph-notice-view";
import { GraphScreen } from "@/components/graph/graph-screen";
import { es } from "@/i18n/es";
import { parseGraphParams } from "@/lib/graph/params";
import { getGraph } from "@/server/queries/graph";
import { getAudienceOptions } from "@/server/queries/pages";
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
  const data = await getGraph(world.id, graphParams, viewAs?.id);
  // Solo el GM sin «Ver como…» edita el grafo (el cliente además exige puntero fino: escritorio)
  const canEdit = world.myRole === "gm" && !viewAs;
  const groups = canEdit ? await getAudienceOptions(world.id) : null;

  // El mundo y la pertenencia ya se resolvieron: `null` acá es un fallo (p. ej. el tiempo de espera de la
  // base), no una página que no existe.
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">{es.graph.title}</h1>
      {data ? (
        <GraphScreen
          data={data}
          params={graphParams}
          worldSlug={world.slug}
          canEdit={canEdit}
          groups={groups}
        />
      ) : (
        <GraphNoticeView kind="error" worldSlug={world.slug} />
      )}
    </div>
  );
}
