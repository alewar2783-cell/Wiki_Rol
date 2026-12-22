"use client";

import { ImageIcon } from "@/components/icons/image";
import { useRouter } from "@/components/panels/panel-context";
import { useState } from "react";
import { useImageUpload } from "@/components/editor/use-image-upload";
import { es } from "@/i18n/es";
import { uploadMiniPortrait } from "@/server/actions/minis";
import { uploadSheetImage } from "@/server/actions/sheets";
import type { ImageInfo } from "@/server/queries/assets";

/** De quién es el retrato: de un personaje (por su participación) o de una mini-ficha (por su ficha). */
export type PortraitTarget =
  { kind: "character"; participationId: string } | { kind: "mini"; sheetId: string };

/** El retrato del personaje o de la mini-ficha; quien puede editar la ficha lo cambia con un clic. */
export function Portrait({
  worldId,
  worldSlug,
  target,
  name,
  image,
  canEdit,
  compact = false,
}: {
  worldId: string;
  worldSlug: string;
  target: PortraitTarget;
  name: string;
  image: ImageInfo | null;
  canEdit: boolean;
  /** En la cabecera chica (fuera del Resumen). */
  compact?: boolean;
}) {
  const router = useRouter();
  const { upload, uploading, error } = useImageUpload(worldId, (formData) => {
    formData.set("worldSlug", worldSlug);
    if (target.kind === "mini") {
      formData.set("sheetId", target.sheetId);
      return uploadMiniPortrait(formData);
    }
    formData.set("participationId", target.participationId);
    formData.set("target", "portrait");
    return uploadSheetImage(formData);
  });
  const [uploaded, setUploaded] = useState<ImageInfo | null>(null);
  const shown = uploaded ?? image;

  const picture = shown ? (
    // URL firmada que caduca en 1 h: next/image no la puede optimizar ni guardar en caché
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={shown.thumbUrl}
      alt={es.sheets.portrait(name)}
      className="size-full object-cover object-[center_12%]"
    />
  ) : (
    <span
      aria-hidden
      className={`font-display text-wiki-muted ${compact ? "text-xl" : "text-3xl"}`}
    >
      {name.charAt(0)}
    </span>
  );
  const frame = `border-wiki-glass-line-strong bg-wiki-canvas flex aspect-[3/4] shrink-0 items-center justify-center overflow-hidden border ${
    compact ? "w-14 rounded-[10px]" : "w-[92px] rounded-[14px] pane-md:w-[140px]"
  }`;

  if (!canEdit) return <div className={frame}>{picture}</div>;
  return (
    <div className="flex flex-col gap-1">
      <label
        title={es.sheets.changePortrait}
        className={`${frame} group relative cursor-pointer ${uploading ? "opacity-50" : ""}`}
      >
        {picture}
        <span
          className={`bg-wiki-glass-strong border-wiki-glass-line absolute rounded-lg border p-1 ${
            compact
              ? "right-0.5 bottom-0.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
              : "right-1.5 bottom-1.5"
          }`}
        >
          <ImageIcon size={14} aria-hidden />
        </span>
        <input
          type="file"
          accept="image/*"
          aria-label={es.sheets.changePortrait}
          disabled={uploading}
          className="sr-only"
          onChange={async (event) => {
            const result = await upload(event.target.files?.[0]);
            event.target.value = "";
            if (result) {
              setUploaded(result);
              router.refresh();
            }
          }}
        />
      </label>
      {error && (
        <p role="alert" className="text-wiki-danger w-20 text-xs">
          {error}
        </p>
      )}
    </div>
  );
}
