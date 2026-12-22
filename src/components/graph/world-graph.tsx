"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowsOutSimpleIcon } from "@/components/icons/arrows-out-simple";
import { GraphIcon } from "@/components/icons/graph";
import { es } from "@/i18n/es";
import { graphHref, type GraphParams } from "@/lib/graph/params";
import type { GraphData } from "@/lib/graph/types";
import { GraphScreen } from "./graph-screen";

const WHOLE_WORLD: GraphParams = { collectionIds: [], focus: null, hops: 1, orphans: false };

/** El grafo de la pantalla Mundo. El lienzo (y su librería) se carga recién al llegar hasta él. */
export function WorldGraph({
  data,
  worldSlug,
  images,
}: {
  data: GraphData;
  worldSlug: string;
  images: Record<string, string>;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const element = root.current;
    if (!element || near) return;
    const observer = new IntersectionObserver(
      (entries) => entries.some((entry) => entry.isIntersecting) && setNear(true),
      { rootMargin: "200px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [near]);

  const title = (
    <h2 className="flex items-center gap-2 font-display text-[21px] leading-tight font-bold">
      <GraphIcon size={18} className="text-wiki-muted" />
      {es.graph.worldTitle}
      <Link
        href={graphHref(worldSlug, {})}
        aria-label={es.graph.openFull}
        title={es.graph.openFull}
        className="text-wiki-muted hover:bg-wiki-hover hover:text-wiki-text rounded-wiki grid size-11 place-items-center md:size-7"
      >
        <ArrowsOutSimpleIcon size={18} />
      </Link>
    </h2>
  );
  return (
    <div ref={root} className="min-h-[31rem]">
      {near ? (
        <GraphScreen
          data={data}
          params={WHOLE_WORLD}
          worldSlug={worldSlug}
          images={images}
          title={title}
          embedded
        />
      ) : (
        title
      )}
    </div>
  );
}
