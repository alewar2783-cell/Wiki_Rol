"use client";

import { usePathname } from "@/components/panels/panel-context";
import { AudioControls } from "./audio-controls";

/**
 * Un bloque de audio ya con archivo, para quien lo escucha (y para el GM en el editor): título, portada
 * pequeña y los controles. «Volver al origen» lleva a la página donde está ahora, en este bloque.
 */
export function AudioBlockPlayer({
  worldSlug,
  blockId,
  assetId,
  title,
  coverAssetId,
  loop,
}: {
  worldSlug: string;
  blockId: string;
  assetId: string;
  title: string;
  coverAssetId: string | null;
  loop: boolean;
}) {
  const pathname = usePathname();
  return (
    <div className="flex items-center gap-3">
      {coverAssetId && (
        // eslint-disable-next-line @next/next/no-img-element -- la ruta estable redirige a una URL firmada
        <img
          src={`/w/${worldSlug}/imagen/${coverAssetId}?t=thumb`}
          alt=""
          className="rounded-wiki h-14 w-14 shrink-0 object-cover"
        />
      )}
      <div className="min-w-0 flex-1">
        <AudioControls
          track={{ worldSlug, assetId, title, coverAssetId }}
          origin={{ href: `${pathname}#b-${blockId}`, label: "", viewKey: `block:${blockId}` }}
          loop={loop}
        />
      </div>
    </div>
  );
}
