"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { type AtlasGm, MarkTools, RootNotice } from "@/components/atlas/gm-tools";
import { useAtlasLive } from "@/components/atlas/use-atlas-live";
import { ArrowsOutIcon } from "@/components/icons/arrows-out";
import { MinusIcon } from "@/components/icons/minus";
import { PlusIcon } from "@/components/icons/plus";
import { XIcon } from "@/components/icons/x";
import { es } from "@/i18n/es";
import { searchMarks } from "@/lib/atlas/search";
import type { Atlas } from "@/lib/atlas/types";
import type { AtlasPick, AtlasView } from "@/lib/atlas/view";
import { pageHref } from "@/lib/page-path";

const CONTROLS = [
  [es.maps.atlas.zoomIn, PlusIcon, (view: AtlasView) => view.zoom(1.6)],
  [es.maps.atlas.zoomOut, MinusIcon, (view: AtlasView) => view.zoom(1 / 1.6)],
  [es.maps.atlas.home, ArrowsOutIcon, (view: AtlasView) => view.home()],
] as const;

// Un atlas: un solo mapa que muestra más detalle al acercarse. La base ya sacó lo que esta persona no puede ver.
export function AtlasScreen({
  atlas,
  worldId,
  worldSlug,
  gm,
}: {
  atlas: Atlas;
  worldId: string;
  worldSlug: string;
  /** Las herramientas para descubrir y enlazar. Solo para el GM, y no en «Ver como…». */
  gm?: AtlasGm | undefined;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef<AtlasView | null>(null);
  const [picked, setPick] = useState<AtlasPick | null>(null);
  const [trail, setTrail] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");

  // Lo último que llegó: el visor se crea una sola vez por mundo y después solo se actualiza
  const latest = useRef(atlas);
  useEffect(() => {
    latest.current = atlas;
    viewRef.current?.update(atlas);
  }, [atlas]);
  useAtlasLive(worldId, !atlas.gm);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    // El motor se baja recién al abrir un atlas
    void import("@/lib/atlas/view").then(({ createAtlasView }) => {
      if (cancelled) return;
      viewRef.current = createAtlasView(canvas, {
        atlas: latest.current,
        worldSlug,
        onPick: setPick,
        onTrail: setTrail,
        onFail: () => setFailed(true),
      });
    });
    return () => {
      cancelled = true;
      viewRef.current?.destroy();
      viewRef.current = null;
    };
  }, [atlas.root, worldSlug]);

  const names = useMemo(() => new Map(atlas.maps.map((map) => [map.id, map.name])), [atlas]);
  const found = useMemo(() => searchMarks(atlas, query), [atlas, query]);
  const goTo = (target: AtlasPick) => {
    viewRef.current?.goToMark(target.mapId, target.mark.id);
    setPick(target);
    setQuery("");
  };
  // La marca elegida, como está ahora: pudo cambiar de nombre o dejar de verse
  const pick = useMemo(() => {
    const mark = atlas.maps
      .find((map) => map.id === picked?.mapId)
      ?.marks.find((one) => one.id === picked?.mark.id);
    return picked && mark ? { mapId: picked.mapId, mark } : null;
  }, [atlas, picked]);
  const inner = pick && atlas.maps.find((map) => map.parent?.mark === pick.mark.id);

  return (
    <div className="relative isolate min-h-0 flex-1 overflow-hidden">
      <canvas
        ref={canvasRef}
        tabIndex={0}
        role="application"
        aria-label={es.maps.atlas.canvasLabel(names.get(atlas.root) ?? "")}
        className="absolute inset-0 h-full w-full touch-none"
      />

      <div className="pointer-events-none absolute inset-x-2 top-2 flex flex-wrap items-start gap-2">
        <div className="wiki-float bg-wiki-bg! rounded-wiki pointer-events-auto w-60 max-w-full p-1.5">
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={es.maps.atlas.search}
            aria-label={es.maps.atlas.search}
            className="border-wiki-border bg-wiki-bg rounded-wiki placeholder:text-wiki-muted w-full border px-2 py-1 text-sm"
          />
          {query.trim() !== "" &&
            (found.length === 0 ? (
              <p role="status" className="text-wiki-muted px-2 py-1 text-sm">
                {es.maps.atlas.noResults}
              </p>
            ) : (
              <ul className="mt-1 max-h-64 overflow-y-auto">
                {found.map((one) => (
                  <li key={one.mark.id}>
                    <button
                      type="button"
                      onClick={() => goTo(one)}
                      className="btn btn-quiet w-full justify-start text-left text-sm"
                    >
                      {one.mark.name}
                    </button>
                  </li>
                ))}
              </ul>
            ))}
        </div>
        {trail.length > 1 && (
          <nav
            aria-label={es.maps.atlas.trail}
            className="wiki-float bg-wiki-bg! rounded-wiki pointer-events-auto flex max-w-full flex-wrap items-center p-1.5"
          >
            {trail.map((mapId, index) => (
              <span key={mapId} className="flex items-center">
                {index > 0 && (
                  <span aria-hidden className="text-wiki-muted">
                    ›
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => viewRef.current?.goToMap(mapId)}
                  className="btn btn-sm btn-quiet"
                >
                  {names.get(mapId)}
                </button>
              </span>
            ))}
          </nav>
        )}
        {gm && <RootNotice atlas={atlas} worldId={worldId} gm={gm} />}
      </div>

      {pick && (
        <div className="wiki-float bg-wiki-bg! rounded-wiki absolute bottom-2 left-2 flex max-h-[70%] w-72 max-w-[calc(100%-5rem)] flex-col gap-2 overflow-y-auto p-3">
          <div className="flex items-start justify-between gap-2">
            <h2 className="font-bold break-words">{pick.mark.name}</h2>
            <button
              type="button"
              aria-label={es.maps.atlas.close}
              onClick={() => setPick(null)}
              className="btn btn-sm btn-quiet"
            >
              <XIcon size={14} aria-hidden />
            </button>
          </div>
          {!pick.mark.shown && <p className="text-wiki-muted text-xs">{es.maps.atlas.hidden}</p>}
          <div className="flex flex-wrap gap-2">
            {pick.mark.page && (
              <Link
                href={pageHref(worldSlug, pick.mark.page.id, pick.mark.page.title)}
                className="btn btn-sm btn-primary"
              >
                {es.maps.atlas.openPage}
              </Link>
            )}
            <button
              type="button"
              onClick={() => (inner ? viewRef.current?.goToMap(inner.id) : goTo(pick))}
              className="btn btn-sm"
            >
              {es.maps.atlas.goTo}
            </button>
          </div>
          {gm && (
            <MarkTools
              key={pick.mark.id}
              atlas={atlas}
              mark={pick.mark}
              worldId={worldId}
              worldSlug={worldSlug}
              gm={gm}
            />
          )}
        </div>
      )}

      <div className="wiki-float bg-wiki-bg! rounded-wiki absolute top-1/2 right-2 flex -translate-y-1/2 flex-col p-1">
        {CONTROLS.map(([label, Icon, run]) => (
          <button
            key={label}
            type="button"
            aria-label={label}
            title={label}
            onClick={() => viewRef.current && run(viewRef.current)}
            className="btn btn-quiet pointer-coarse:min-h-11 pointer-coarse:min-w-11"
          >
            <Icon size={18} aria-hidden />
          </button>
        ))}
      </div>

      {failed && (
        <div
          role="status"
          className="wiki-float bg-wiki-bg! rounded-wiki absolute top-2 right-2 flex max-w-xs items-start gap-2 p-2 text-sm"
        >
          <span>{es.maps.atlas.loadFailed}</span>
          <button
            type="button"
            aria-label={es.maps.atlas.close}
            onClick={() => setFailed(false)}
            className="btn btn-sm btn-quiet"
          >
            <XIcon size={14} aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}
