import { FileTextIcon } from "@/components/icons/file-text";
import Link from "next/link";
import { es } from "@/i18n/es";
import type { GraphData, GraphNode } from "@/lib/graph/types";
import { pageHref } from "@/lib/page-path";
import { hasPageIcon } from "@/lib/theme/page-icon";
import { PageIconView } from "@/components/pages/page-icon-view";

// La alternativa accesible al lienzo (F10a): las mismas conexiones como una tabla, una fila por arista.
// Cada título enlaza a la página y lleva `data-mention-id`, así la vista previa global también funciona acá.

function PageLink({ node, worldSlug }: { node: GraphNode; worldSlug: string }) {
  return (
    <Link
      href={pageHref(worldSlug, node.id, node.title)}
      data-mention-id={node.id}
      title={es.graph.openPage}
      className="text-wiki-link inline-flex items-center gap-2 hover:underline"
    >
      {hasPageIcon(node.icon) ? (
        <PageIconView icon={node.icon} worldSlug={worldSlug} />
      ) : (
        <FileTextIcon size={14} aria-hidden />
      )}
      {node.title}
    </Link>
  );
}

export function GraphListView({ data, worldSlug }: { data: GraphData; worldSlug: string }) {
  const nodes = new Map(data.nodes.map((node) => [node.id, node]));
  // Una arista cuyo extremo no llegó (p. ej. por el tope del grafo local) no se puede mostrar
  const rows = data.edges.flatMap((edge) => {
    const source = nodes.get(edge.source);
    const target = nodes.get(edge.target);
    return source && target ? [{ edge, source, target }] : [];
  });

  if (rows.length === 0) {
    return <p className="text-wiki-muted text-sm">{es.graph.listEmpty}</p>;
  }

  return (
    <div className="wiki-surface rounded-wiki border-wiki-border overflow-x-auto border">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">{es.graph.listCaption}</caption>
        <thead className="bg-wiki-panel">
          <tr>
            <th scope="col" className="p-2 font-bold">
              {es.graph.listSource}
            </th>
            <th scope="col" className="p-2 font-bold">
              {es.graph.listConnection}
            </th>
            <th scope="col" className="p-2 font-bold">
              {es.graph.listTarget}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ edge, source, target }) => (
            <tr key={edge.id} className="border-wiki-border border-t">
              <td className="p-2">
                <PageLink node={source} worldSlug={worldSlug} />
              </td>
              <td className="p-2">
                <span className="text-wiki-muted">{es.graph.edgeKind(edge.kind)}</span>
                {edge.label && <span className="text-wiki-accent"> · {edge.label}</span>}
              </td>
              <td className="p-2">
                <PageLink node={target} worldSlug={worldSlug} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
