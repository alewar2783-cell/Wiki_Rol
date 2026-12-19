"use client";

import { useRouter } from "@/components/panels/panel-context";
import { useState, useTransition } from "react";
import { useImageUpload } from "@/components/editor/use-image-upload";
import { es } from "@/i18n/es";
import { assetIcon, hasPageIcon } from "@/lib/theme/page-icon";
import { setPageIcon } from "@/server/actions/pages";
import { PageIconView } from "./page-icon-view";

// El ícono de una página (GM): un emoji escrito o una imagen subida; «Quitar» lo borra. Se ve en menciones, búsqueda,
// colecciones y enlaces de vuelta.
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
    <div className="flex flex-col gap-1">
      <span className="flex items-center gap-2 text-sm font-bold">
        {t.title}
        {hasPageIcon(icon) && <PageIconView icon={icon} worldSlug={worldSlug} size="1.5em" />}
      </span>
      <div className="flex flex-wrap items-center gap-2">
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
        <label className="border-wiki-border hover:bg-wiki-hover rounded-wiki cursor-pointer border px-3 py-1 text-sm">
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
            className="text-wiki-danger text-sm hover:underline disabled:opacity-60"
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
    </div>
  );
}
