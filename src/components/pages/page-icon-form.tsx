"use client";

import { useRouter } from "@/components/panels/panel-context";
import { useState, useTransition } from "react";
import { CaretDownIcon } from "@/components/icons/caret-down";
import { useImageUpload } from "@/components/editor/use-image-upload";
import { es } from "@/i18n/es";
import { assetIcon, galleryIcon, hasPageIcon, parsePageIcon } from "@/lib/theme/page-icon";
import { setPageIcon } from "@/server/actions/pages";
import { IconGallery } from "./icon-gallery";

// El ícono de una página (GM): uno de la galería, una imagen subida o, detrás de «Más», un emoji escrito; «Quitar» lo borra.
export function PageIconForm({
  worldId,
  worldSlug,
  pageId,
  icon,
}: {
  worldId: string;
  worldSlug: string;
  pageId: string;
  icon: string | null;
}) {
  const t = es.theme.pageIcon;
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [emoji, setEmoji] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { upload, uploading, error: uploadError } = useImageUpload(worldId);

  const parsed = parsePageIcon(icon);

  const save = (value: string | null) => {
    setError(null);
    startTransition(async () => {
      const outcome = await setPageIcon({ worldSlug, pageId, icon: value });
      if (!outcome.ok) {
        setError(outcome.error);
        return;
      }
      setEmoji("");
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col gap-2">
      <IconGallery
        current={parsed.kind === "gallery" ? parsed.key : null}
        disabled={pending || uploading}
        onPick={(key) => save(galleryIcon(key))}
      />
      <div className="flex flex-wrap items-center gap-2">
        <label className="border-wiki-border hover:bg-wiki-hover rounded-wiki has-focus-visible:outline-wiki-accent flex cursor-pointer items-center border px-3 py-1 text-sm has-focus-visible:outline-2">
          {uploading ? t.uploading : t.upload}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={uploading || pending}
            onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              const image = await upload(file);
              if (image) save(assetIcon(image.assetId));
            }}
          />
        </label>
        {hasPageIcon(icon) && (
          <button
            type="button"
            disabled={pending}
            onClick={() => save(null)}
            className="text-wiki-danger px-2 text-sm hover:underline disabled:opacity-60"
          >
            {t.remove}
          </button>
        )}
      </div>
      {(error ?? uploadError) && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error ?? uploadError}
        </p>
      )}
      <details>
        <summary className="text-wiki-muted hover:text-wiki-text flex cursor-pointer items-center gap-1 text-sm">
          <CaretDownIcon size={12} /> {t.more}
        </summary>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <input
            aria-label={t.emoji}
            placeholder={t.emojiHint}
            value={emoji}
            maxLength={16}
            onChange={(event) => setEmoji(event.target.value)}
            className="border-wiki-border bg-wiki-bg rounded-wiki w-28 border px-2 py-1 text-sm"
          />
          <button
            type="button"
            disabled={pending || emoji.trim() === ""}
            onClick={() => save(emoji.trim())}
            className="border-wiki-accent text-wiki-accent rounded-wiki border px-3 py-1 text-sm font-bold disabled:opacity-60"
          >
            {t.useEmoji}
          </button>
        </div>
      </details>
    </div>
  );
}
