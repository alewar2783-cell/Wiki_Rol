"use client";

import Link from "next/link";
import { useState } from "react";
import { MapTrifoldIcon } from "@/components/icons/map-trifold";
import { PlusIcon } from "@/components/icons/plus";
import { NewMapForm } from "@/components/maps/new-map-form";
import { HiddenChip } from "@/components/people/people-view";
import { PictureCard } from "@/components/people/picture-card";
import { es } from "@/i18n/es";

const t = es.worldHome;

export type WorldMap = {
  id: string;
  name: string;
  href: string;
  thumb: string;
  note: string;
  hidden: boolean;
};

/** Los mapas, al final de Mundo. `maps` null («Ver como…»): solo el acceso a la pantalla de mapas. */
export function WorldMaps({
  maps,
  allHref,
  create,
}: {
  maps: WorldMap[] | null;
  allHref: string;
  create: { worldId: string; worldSlug: string } | null;
}) {
  const [creating, setCreating] = useState(false);
  return (
    <section aria-labelledby="mundo-mapas" className="flex flex-col gap-3">
      <div className="border-wiki-glass-line flex flex-wrap items-center gap-2 border-b pb-2">
        <MapTrifoldIcon size={18} className="text-wiki-muted" />
        <h2 id="mundo-mapas" className="font-display text-[21px] leading-tight font-bold">
          {es.maps.title}
        </h2>
        <span className="ml-auto flex items-center gap-2">
          <Link href={allHref} className="btn btn-quiet btn-sm max-md:h-11">
            {t.allMaps}
          </Link>
          {create && (
            <button
              type="button"
              aria-expanded={creating}
              onClick={() => setCreating(!creating)}
              className="btn btn-sm max-md:h-11"
            >
              <PlusIcon size={15} /> {es.maps.newMap}
            </button>
          )}
        </span>
      </div>
      {create && creating && <NewMapForm {...create} />}
      {maps?.length === 0 && <p className="text-wiki-muted text-sm">{es.maps.empty}</p>}
      {maps && maps.length > 0 && (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(14.375rem,100%),1fr))] gap-3">
          {maps.map((map) => (
            <li key={map.id}>
              <PictureCard
                href={map.href}
                title={map.name}
                image={map.thumb}
                shape="landscape"
                fallback={null}
                dashed={map.hidden}
              >
                {map.note && <span className="block text-[12.5px] opacity-80">{map.note}</span>}
                {map.hidden && <HiddenChip />}
              </PictureCard>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
