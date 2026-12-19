"use client";

import { ArrowUUpLeftIcon } from "@/components/icons/arrow-u-up-left";
import { CircleNotchIcon } from "@/components/icons/circle-notch";
import { ImageIcon } from "@/components/icons/image";
import { useState } from "react";
import { es } from "@/i18n/es";
import type { ImageInfo } from "@/server/queries/assets";
import { EditImageLink } from "../image-editor/edit-image-link";
import { useImageUpload } from "./use-image-upload";

type Props = {
  worldId: string;
  caption: string;
  image: ImageInfo | undefined;
  /** El bloque ya tiene un archivo, pero no llegó su URL (borrado o sin permiso). */
  missing: boolean;
  onUploaded: (assetId: string, image: ImageInfo) => void;
  onCaption: (caption: string) => void;
  /** F9a: solo el GM, y con la imagen ya guardada. Sin esto (jugador) no hay botón de edición. */
  canEditImage: boolean;
  /** Enlace a la pantalla del editor de imágenes (`editorHref`). */
  editHref: string | null;
  /** Se espera antes de abrir el editor (que termine el autoguardado). `false`: no se abre. */
  onBeforeEdit?: () => Promise<boolean>;
  /**
   * La imagen ya salió del editor: vuelve a la original. Devuelve un error en español, o `null` si salió bien.
   * Solo se pasa si el bloque se puede «volver a la original».
   */
  onRevert?: () => Promise<string | null>;
};

// Bloque de imagen del editor (ED-05): elegir, comprimir a WebP en el navegador, subir y poner pie.
export function ImageBlock({
  worldId,
  caption,
  image,
  missing,
  onUploaded,
  onCaption,
  canEditImage,
  editHref,
  onBeforeEdit,
  onRevert,
}: Props) {
  const { upload, uploading, error } = useImageUpload(worldId);
  const [reverting, setReverting] = useState(false);
  const [revertError, setRevertError] = useState<string | null>(null);

  const revert = async () => {
    if (!onRevert || !window.confirm(es.imageEditor.revertConfirm)) return;
    setRevertError(null);
    setReverting(true);
    try {
      setRevertError(await onRevert());
    } catch {
      setRevertError(es.imageEditor.errors.generic);
    } finally {
      setReverting(false);
    }
  };

  const pick = async (file: File | undefined) => {
    const uploaded = await upload(file);
    if (uploaded) onUploaded(uploaded.assetId, uploaded);
  };

  if (!image) {
    return (
      <div className="flex flex-col gap-1">
        {missing && <p className="text-wiki-muted text-xs">{es.blocks.imageMissing}</p>}
        {revertError && (
          <p role="alert" className="text-wiki-danger text-xs">
            {revertError}
          </p>
        )}
        <label
          className={`border-wiki-border bg-wiki-panel rounded-wiki text-wiki-muted hover:text-wiki-text flex cursor-pointer items-center gap-3 border border-dashed p-4 text-sm ${
            uploading ? "pointer-events-none opacity-60" : ""
          }`}
        >
          {uploading ? (
            <CircleNotchIcon size={20} className="animate-spin" />
          ) : (
            <ImageIcon size={20} />
          )}
          <span className="flex flex-col">
            <span className="font-bold">
              {uploading ? es.blocks.imageUploading : es.blocks.imagePick}
            </span>
            <span className="text-xs">{es.blocks.imageHint}</span>
          </span>
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={uploading}
            onChange={(event) => void pick(event.target.files?.[0])}
          />
        </label>
        {error && <p className="text-wiki-danger text-xs">{error}</p>}
      </div>
    );
  }

  return (
    <figure className="flex flex-col gap-1">
      {/* URL firmada que caduca en 1 h: next/image no la puede optimizar ni guardar en caché */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={image.url}
        alt={caption}
        width={image.width ?? undefined}
        height={image.height ?? undefined}
        loading="lazy"
        className="rounded-wiki h-auto max-w-full"
      />
      <input
        value={caption}
        onChange={(event) => onCaption(event.target.value)}
        // Mientras vuelve a la original, lo que se escriba encolaría un guardado con la imagen vieja
        readOnly={reverting}
        placeholder={es.blocks.imageCaption}
        aria-label={es.blocks.imageCaption}
        className="text-wiki-muted placeholder:text-wiki-muted/60 bg-transparent text-center text-sm outline-none"
      />
      {canEditImage && editHref && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <EditImageLink
            href={editHref}
            width={image.width}
            height={image.height}
            label={es.imageEditor.editImage}
            beforeNavigate={onBeforeEdit}
          />
          {onRevert && (
            <button
              type="button"
              disabled={reverting}
              onClick={() => void revert()}
              className="border-wiki-border bg-wiki-panel hover:bg-wiki-canvas rounded-wiki inline-flex items-center gap-1 border px-2 py-1 text-xs disabled:opacity-60"
            >
              <ArrowUUpLeftIcon size={12} aria-hidden />{" "}
              {reverting ? es.imageEditor.reverting : es.imageEditor.revertImage}
            </button>
          )}
          {revertError && (
            <p role="alert" className="text-wiki-danger w-full text-center text-xs">
              {revertError}
            </p>
          )}
        </div>
      )}
    </figure>
  );
}
