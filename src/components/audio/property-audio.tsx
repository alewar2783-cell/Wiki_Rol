"use client";

import { usePathname } from "@/components/panels/panel-context";
import { AudioControls } from "./audio-controls";

/**
 * Un audio guardado en una propiedad (la voz de un NPC…), en la Infobox o en una celda de colección (AUD-02).
 * El título es el nombre de la propiedad, que ya se ve al lado, así que los controles van compactos.
 * `pageHref`: la página dueña del valor (en una colección, la entrada); sin él, la página que se está mirando.
 */
export function PropertyAudio({
  worldSlug,
  propertyId,
  label,
  assetId,
  pageHref,
}: {
  worldSlug: string;
  propertyId: string;
  label: string;
  assetId: string;
  pageHref?: string;
}) {
  const pathname = usePathname();
  const href = pageHref ?? pathname;
  return (
    <AudioControls
      compact
      track={{ worldSlug, assetId, title: label, coverAssetId: null }}
      origin={{ href, label, viewKey: `prop:${href}:${propertyId}` }}
    />
  );
}
