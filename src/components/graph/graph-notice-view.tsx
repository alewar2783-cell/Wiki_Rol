import Link from "next/link";
import { es } from "@/i18n/es";
import { graphHref } from "@/lib/graph/params";
import type { GraphCollection } from "@/lib/graph/types";

// Los avisos del grafo (F10a): vacío, mundo demasiado grande, grafo local recortado y página inaccesible.
// `notFound` no dice nada de la página (ni su título ni si existe): igual que la ruta de páginas, no
// filtra que algo está oculto.

type Props = {
  kind: "empty" | "truncated" | "trimmed" | "notFound" | "error";
  worldSlug: string;
  /** Solo `truncated`: cuántas páginas tiene el mundo. */
  totalNodes?: number;
  /** Solo `truncated`: las colecciones para filtrar. */
  collections?: GraphCollection[];
};

const box = "wiki-surface rounded-wiki border-wiki-border flex flex-col gap-2 border p-4 text-sm";

export function GraphNoticeView({ kind, worldSlug, totalNodes, collections = [] }: Props) {
  if (kind === "empty") {
    return (
      <p role="status" className={`${box} text-wiki-muted`}>
        {es.graph.emptyNotice}
      </p>
    );
  }

  if (kind === "trimmed") {
    return (
      <p role="status" className={`${box} text-wiki-muted`}>
        {es.graph.trimmedNotice}
      </p>
    );
  }

  if (kind === "notFound") {
    return (
      <p role="status" className={`${box} text-wiki-muted`}>
        {es.graph.notFoundNotice}
      </p>
    );
  }

  // Fallo al armar el grafo (p. ej. tiempo de espera de la base): se avisa sin dar detalles
  if (kind === "error") {
    return (
      <p role="alert" className={`${box} text-wiki-muted`}>
        {es.graph.errorNotice}
      </p>
    );
  }

  return (
    <section role="status" className={box}>
      <p className="font-bold">{es.graph.truncatedTitle(totalNodes ?? 0)}</p>
      <p className="text-wiki-muted">{es.graph.truncatedHelp}</p>
      {collections.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {collections.map((collection) => (
            <li key={collection.id}>
              <Link
                href={graphHref(worldSlug, { collectionIds: [collection.id] })}
                className="text-wiki-link rounded-wiki border-wiki-border inline-block border px-2 py-1 hover:underline"
              >
                {es.graph.truncatedCollection(collection.name, collection.count)}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
