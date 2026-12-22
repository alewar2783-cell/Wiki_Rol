"use client";

import { ImageIcon } from "@/components/icons/image";
import { ImagesIcon } from "@/components/icons/images";
import { XIcon } from "@/components/icons/x";
import { useRouter } from "@/components/panels/panel-context";
import { useImageUpload } from "@/components/editor/use-image-upload";
import { useEffect, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { es } from "@/i18n/es";
import { setSheetImage, uploadSheetImage } from "@/server/actions/sheets";
import type { ImageInfo } from "@/server/queries/assets";

/** Lo que necesita el selector: las imágenes que se pueden elegir y cuáles están puestas. */
export type SheetImagePickerData = {
  participationId: string;
  options: { assetId: string; image: ImageInfo }[];
  portraitId: string | null;
  coverId: string | null;
};

type Target = "portrait" | "cover";

/**
 * El botón «Imágenes» de la cabecera de la ficha: abre las imágenes de la ficha y de lo importado
 * para usar una como retrato o como portada. En el celular es una hoja que sube desde abajo.
 */
export function SheetImagePicker({
  worldId,
  worldSlug,
  data,
  buttonClass,
}: {
  worldId: string;
  worldSlug: string;
  data: SheetImagePickerData;
  buttonClass: string;
}) {
  const t = es.sheets.imagePicker;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // Lo recién elegido, hasta que llega la ficha nueva
  const [chosen, setChosen] = useState<Partial<Record<Target, string>>>({});
  const {
    upload,
    uploading,
    error: uploadError,
  } = useImageUpload(worldId, (formData) => {
    formData.set("worldSlug", worldSlug);
    formData.set("participationId", data.participationId);
    formData.set("target", "cover");
    return uploadSheetImage(formData);
  });
  const problem = error ?? uploadError;
  const current = {
    portrait: chosen.portrait ?? data.portraitId,
    cover: chosen.cover ?? data.coverId,
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const choose = (assetId: string, target: Target) =>
    start(async () => {
      setError(null);
      const result = await setSheetImage({
        worldSlug,
        participationId: data.participationId,
        assetId,
        target,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setChosen((before) => ({ ...before, [target]: assetId }));
      router.refresh();
    });

  const choice = (assetId: string, target: Target) => {
    const on = current[target] === assetId;
    return (
      <button
        type="button"
        disabled={pending || on}
        aria-pressed={on}
        title={on ? (target === "portrait" ? t.isPortrait : t.isCover) : undefined}
        aria-label={target === "portrait" ? t.usePortrait : t.useCover}
        onClick={() => choose(assetId, target)}
        className="bg-wiki-canvas/85 text-wiki-text hover:bg-wiki-hover aria-pressed:bg-wiki-accent aria-pressed:text-wiki-bg rounded-wiki px-2 py-0.5 text-xs font-semibold disabled:cursor-default"
      >
        {target === "portrait" ? t.portrait : t.cover}
      </button>
    );
  };

  return (
    <>
      <button
        type="button"
        title={t.openHint}
        onClick={() => setOpen(true)}
        className={buttonClass}
      >
        <ImagesIcon size={18} aria-hidden />
        {t.open}
      </button>
      {open &&
        // Al cuerpo de la página: dentro de la cabecera, la barra de pestañas le quedaba encima
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.title}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center md:px-2"
            onClick={(event) => {
              if (event.target === event.currentTarget) setOpen(false);
            }}
          >
            <div className="border-wiki-border bg-wiki-canvas rounded-t-wiki md:rounded-wiki flex max-h-[85vh] w-full max-w-2xl flex-col gap-3 overflow-y-auto border p-4 shadow-2xl">
              <header className="flex items-center justify-between gap-2">
                <h2 className="font-display text-wiki-title text-lg font-bold">{t.title}</h2>
                <button
                  type="button"
                  aria-label={t.close}
                  onClick={() => setOpen(false)}
                  className="text-wiki-muted hover:text-wiki-text hover:bg-wiki-hover rounded-wiki p-1"
                >
                  <XIcon size={18} aria-hidden />
                </button>
              </header>
              <p className="text-wiki-muted text-sm">{t.hint}</p>
              <label
                className={`btn btn-sm focus-within:ring-wiki-accent cursor-pointer self-start focus-within:ring-2 pointer-coarse:min-h-11 ${uploading ? "opacity-50" : ""}`}
              >
                <ImageIcon size={16} aria-hidden />
                {uploading ? t.uploading : t.uploadCover}
                <input
                  type="file"
                  accept="image/*"
                  aria-label={t.uploadCover}
                  disabled={uploading}
                  className="sr-only"
                  onChange={async (event) => {
                    const image = await upload(event.target.files?.[0]);
                    event.target.value = "";
                    if (!image) return;
                    setError(null);
                    setChosen((before) => ({ ...before, cover: image.assetId }));
                    router.refresh();
                  }}
                />
              </label>
              <p className="text-wiki-muted text-xs">{t.uploadHint}</p>
              {problem && (
                <p role="alert" className="text-wiki-danger text-sm">
                  {problem}
                </p>
              )}
              {data.options.length === 0 ? (
                <p className="text-wiki-muted text-sm">{t.empty}</p>
              ) : (
                <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
                  {data.options.map(({ assetId, image }) => (
                    <li
                      key={assetId}
                      className={`bg-wiki-panel relative aspect-square overflow-hidden rounded-[var(--wiki-radius-panel)] ${
                        current.portrait === assetId || current.cover === assetId
                          ? "ring-wiki-accent ring-2"
                          : ""
                      }`}
                    >
                      {/* URL firmada que caduca en 1 h: next/image no la puede guardar en caché */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={image.thumbUrl} alt="" className="size-full object-cover" />
                      <div className="absolute inset-x-1.5 bottom-1.5 flex justify-center gap-1">
                        {choice(assetId, "portrait")}
                        {choice(assetId, "cover")}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
