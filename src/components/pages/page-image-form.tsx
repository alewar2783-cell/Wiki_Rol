"use client";

import { useState, useTransition } from "react";
import { useImageUpload } from "@/components/editor/use-image-upload";
import { ImageIcon } from "@/components/icons/image";
import { es } from "@/i18n/es";
import { addImageTab, updateImageTab } from "@/server/actions/infobox";
import type { ImageInfo } from "@/server/queries/assets";
import type { InfoboxImage } from "@/server/queries/infobox";
import type { FormState } from "@/server/actions/worlds";
import type { AudienceGroups, VisibilityValue } from "@/lib/visibility";
import { VisibilityBadge } from "@/components/visibility/visibility-picker";

export type PageImageTab = Pick<
  InfoboxImage,
  "id" | "label" | "assetId" | "visibility" | "visibleTo"
>;

/** La visibilidad propia de una pestaña, si no es la de la página. */
const ownVisibility = ({ visibility, visibleTo }: PageImageTab): VisibilityValue | null =>
  visibility === "gm" || visibility === "custom" ? { visibility, visibleTo } : null;

// La imagen de la página (GM), desde la cabecera: es la de la Infobox. Si la página no tiene ninguna, subirla crea la
// primera pestaña. Nombre, pie, visibilidad y borrado de cada pestaña siguen en la Infobox.
export function PageImageForm({
  worldId,
  pageId,
  tabs,
  images,
  audiences,
}: {
  worldId: string;
  pageId: string;
  tabs: PageImageTab[];
  images: Record<string, ImageInfo>;
  audiences: AudienceGroups;
}) {
  const t = es.pageHeader;
  const [chosen, setChosen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const { upload, uploading, error: uploadError } = useImageUpload(worldId);
  const current = tabs.find((tab) => tab.id === chosen) ?? tabs[0];
  const image = current?.assetId ? images[current.assetId] : undefined;
  const busy = pending || uploading;

  const save = (action: () => Promise<FormState>) =>
    startTransition(async () => setError((await action()).error));

  return (
    <div className="flex flex-col gap-3 text-sm">
      {/* También con una sola si está oculta: que se note antes de subirle algo */}
      {(tabs.length > 1 || tabs.some(ownVisibility)) && (
        <div role="group" aria-label={t.imageWhich} className="flex flex-wrap gap-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={tab.id === current?.id}
              onClick={() => setChosen(tab.id)}
              className="btn btn-sm aria-pressed:bg-wiki-selected"
            >
              {tab.label}
              <VisibilityBadge
                value={ownVisibility(tab)}
                groups={audiences}
                inheritLabel={es.visibility.asPage}
              />
            </button>
          ))}
        </div>
      )}
      {image && (
        // eslint-disable-next-line @next/next/no-img-element -- URL firmada que caduca
        <img
          src={image.thumbUrl}
          alt=""
          className="rounded-wiki bg-wiki-canvas max-h-48 w-full object-contain"
        />
      )}
      <div className="flex flex-wrap gap-2">
        <label
          className={`btn focus-within:outline-wiki-focus cursor-pointer focus-within:outline-2 ${
            busy ? "pointer-events-none opacity-60" : ""
          }`}
        >
          <ImageIcon size={16} aria-hidden />
          {uploading ? es.blocks.imageUploading : image ? t.imageChange : t.imageUpload}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={busy}
            onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              const result = await upload(file);
              if (!result) return;
              const { assetId } = result;
              save(() =>
                current
                  ? updateImageTab(current.id, { assetId })
                  : addImageTab({ worldId, pageId, label: t.imageTab, assetId }),
              );
            }}
          />
        </label>
        {current && image && (
          <button
            type="button"
            disabled={busy}
            onClick={() => save(() => updateImageTab(current.id, { assetId: null }))}
            className="btn btn-danger"
          >
            {t.imageRemove}
          </button>
        )}
      </div>
      <p className="text-wiki-muted text-xs">{t.imageHint}</p>
      {(error ?? uploadError) && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error ?? uploadError}
        </p>
      )}
    </div>
  );
}
