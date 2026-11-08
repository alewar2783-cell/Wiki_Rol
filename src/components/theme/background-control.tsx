"use client";

import { es } from "@/i18n/es";
import type { ThemeBackground } from "@/lib/theme/schema";
import { useImageUpload } from "@/components/editor/use-image-upload";
import { InheritMark, type Inheritance } from "./inherit-mark";

// La imagen de fondo del mundo: se sube como las demás imágenes del mundo y se muestra detrás de toda la pantalla, con
// una capa del color de fondo encima (su opacidad se regula) para que los paneles sigan legibles.
export function BackgroundControl({
  worldId,
  worldSlug,
  background,
  onChange,
  inheritance,
}: {
  worldId: string;
  worldSlug: string;
  background: ThemeBackground;
  onChange: (field: keyof ThemeBackground, value: string | number | boolean | null) => void;
  inheritance: Inheritance;
}) {
  const t = es.theme.background;
  const { upload, uploading, error } = useImageUpload(worldId);
  return (
    <div className="flex flex-col gap-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        {background.assetId ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/w/${worldSlug}/imagen/${background.assetId}?t=thumb`}
            alt=""
            className="rounded-wiki h-12 w-20 object-cover"
          />
        ) : (
          <span className="text-wiki-muted">{t.none}</span>
        )}
        <label className="border-wiki-border hover:bg-wiki-hover rounded-wiki cursor-pointer border px-2 py-1">
          {uploading ? t.uploading : t.upload}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={uploading}
            onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              const image = await upload(file);
              if (image) onChange("assetId", image.assetId);
            }}
          />
        </label>
        {background.assetId && (
          <button
            type="button"
            onClick={() => onChange("assetId", null)}
            className="text-wiki-danger hover:underline"
          >
            {t.remove}
          </button>
        )}
        <InheritMark inheritance={inheritance} group="background" field="assetId" />
      </div>
      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}
      <label className="flex flex-wrap items-center gap-2">
        <span className="min-w-40">{t.fit}</span>
        <select
          value={background.fit}
          aria-label={t.fit}
          onChange={(event) => onChange("fit", event.target.value)}
          className="border-wiki-border bg-wiki-bg rounded-wiki border px-1.5 py-0.5"
        >
          {(["cover", "repeat", "center"] as const).map((value) => (
            <option key={value} value={value}>
              {t.fits[value]}
            </option>
          ))}
        </select>
        <InheritMark inheritance={inheritance} group="background" field="fit" />
      </label>
      <label className="flex flex-wrap items-center gap-2">
        <span className="min-w-40">{t.veil}</span>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={background.veil}
          aria-label={t.veil}
          onChange={(event) => onChange("veil", Number(event.target.value))}
        />
        <span className="w-10 tabular-nums">{background.veil}</span>
        <InheritMark inheritance={inheritance} group="background" field="veil" />
      </label>
      <label className="flex flex-wrap items-center gap-2">
        <input
          type="checkbox"
          checked={background.fixed}
          onChange={(event) => onChange("fixed", event.target.checked)}
        />
        <span>{t.fixed}</span>
        <InheritMark inheritance={inheritance} group="background" field="fixed" />
      </label>
    </div>
  );
}
