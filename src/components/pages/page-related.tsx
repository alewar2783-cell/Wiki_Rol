import Link from "next/link";
import { Fragment } from "react";
import { LocalGraphPanel } from "@/components/pages/lazy-blocks";
import { es } from "@/i18n/es";
import { relatedPages } from "@/lib/graph/related";
import { pageHref } from "@/lib/page-path";
import type { AudienceGroups } from "@/lib/visibility";
import { getGraph } from "@/server/queries/graph";

/**
 * «Relacionado» y el grafo de la página. Las vecinas las filtra la base según quién mira («Ver como…» incluido). Sin
 * ninguna conexión no se dibuja nada; el GM que edita conserva «Conexiones», para agregar la primera.
 */
export async function PageRelated({
  worldId,
  worldSlug,
  pageId,
  pageTitle,
  viewAs,
  audiences,
  mentionedBy,
}: {
  worldId: string;
  worldSlug: string;
  pageId: string;
  pageTitle: string;
  viewAs: string | null;
  /** Solo el GM editando. */
  audiences: AudienceGroups | null;
  /** Las que ya salen en «Páginas que mencionan esto». */
  mentionedBy: Promise<string[]>;
}) {
  const [graph, mentioned] = await Promise.all([
    getGraph(worldId, { collectionIds: [], focus: pageId, hops: 1, orphans: false }, viewAs),
    mentionedBy,
  ]);
  const related = relatedPages(graph, pageId, new Set(mentioned));
  // Si el grafo no se pudo leer, el panel queda: al abrirlo se vuelve a pedir y avisa
  const showGraph = audiences !== null || graph === null || graph.edges.length > 0;
  return (
    <>
      {related.length > 0 && (
        <section aria-label={es.pages.related} className="flex flex-col gap-1.5">
          <h2 className="t-label">{es.pages.related}</h2>
          <p className="leading-relaxed">
            {related.map((page, index) => (
              <Fragment key={page.id}>
                {index > 0 && (
                  <span aria-hidden className="text-wiki-muted">
                    {" · "}
                  </span>
                )}
                <Link
                  href={pageHref(worldSlug, page.id, page.title)}
                  className="text-wiki-link hover:underline pointer-coarse:inline-block pointer-coarse:py-2.5"
                >
                  {page.title}
                </Link>
              </Fragment>
            ))}
          </p>
        </section>
      )}
      {showGraph && (
        <LocalGraphPanel
          key={pageId}
          pageId={pageId}
          worldSlug={worldSlug}
          pageTitle={pageTitle}
          canEdit={audiences !== null}
          groups={audiences}
        />
      )}
    </>
  );
}
