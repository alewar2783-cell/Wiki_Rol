import Link from "next/link";
import { es } from "@/i18n/es";
import type { MapSummary } from "@/lib/maps/types";

type Props = {
  map: MapSummary;
  /** La pantalla del mapa. */
  href: string;
  /** La miniatura (ruta estable con `?t=thumb`). */
  thumbHref: string;
  /** Quién ve el mapa. Solo se pasa al GM: sin ella, no hay insignia. */
  visibility?: "gm" | "all" | "custom" | undefined;
};

// Una tarjeta de la lista de mapas: miniatura, nombre y, si es de una expansión, su insignia. Solo dibuja.
export function MapCard({ map, href, thumbHref, visibility }: Props) {
  return (
    <Link
      href={href}
      className="border-wiki-border bg-wiki-panel rounded-wiki hover:border-wiki-accent group flex flex-col overflow-hidden border"
    >
      <div className="bg-wiki-canvas aspect-[4/3] w-full overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element -- la ruta estable redirige a una URL firmada */}
        <img
          src={thumbHref}
          alt=""
          loading="lazy"
          className="h-full w-full object-cover transition-transform group-hover:scale-105"
        />
      </div>
      <div className="flex flex-col items-start gap-1 p-3">
        <span className="font-bold break-words">{map.name}</span>
        {visibility && (
          <span className="border-wiki-border text-wiki-muted rounded-wiki border px-2 py-0.5 text-xs">
            {es.maps.visibilityBadge[visibility]}
          </span>
        )}
        {map.expansionName && (
          <span className="border-wiki-border text-wiki-muted rounded-wiki border px-2 py-0.5 text-xs">
            {es.maps.expansion(map.expansionName)}
          </span>
        )}
      </div>
    </Link>
  );
}
