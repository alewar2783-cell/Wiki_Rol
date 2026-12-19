"use client";

import { CircleNotchIcon } from "@/components/icons/circle-notch";
import { ImageIcon } from "@/components/icons/image";
import { MusicNotesIcon } from "@/components/icons/music-notes";
import { AudioBlockPlayer } from "@/components/audio/audio-block-player";
import { useAudioUpload } from "@/components/audio/use-audio-upload";
import { es } from "@/i18n/es";
import { useImageUpload } from "./use-image-upload";

const AUDIO_ACCEPT = ".mp3,.ogg,.wav,.m4a,audio/mpeg,audio/ogg,audio/wav,audio/mp4,audio/x-m4a";

type Content = {
  asset_id?: unknown;
  title?: unknown;
  cover_asset_id?: unknown;
  loop?: unknown;
};

type ViewProps = {
  worldSlug: string;
  blockId: string;
  content: Content;
  uploading: boolean;
  coverUploading: boolean;
  warning: string | null;
  error: string | null;
  onPick: (file: File | undefined) => void;
  onTitle: (title: string) => void;
  onLoop: (loop: boolean) => void;
  onPickCover: (file: File | undefined) => void;
};

/** El bloque de audio del editor del GM (solo dibuja; AudioBlock le trae los datos y la subida). */
export function AudioBlockEditorView({
  worldSlug,
  blockId,
  content,
  uploading,
  coverUploading,
  warning,
  error,
  onPick,
  onTitle,
  onLoop,
  onPickCover,
}: ViewProps) {
  const assetId = typeof content.asset_id === "string" ? content.asset_id : null;
  const title = typeof content.title === "string" ? content.title : "";
  const cover = typeof content.cover_asset_id === "string" ? content.cover_asset_id : null;
  const loop = content.loop === true;

  const notices = (
    <>
      {warning && <p className="text-wiki-warning text-xs">{warning}</p>}
      {error && <p className="text-wiki-danger text-xs">{error}</p>}
    </>
  );

  if (!assetId) {
    return (
      <div className="flex flex-col gap-1">
        <label
          className={`border-wiki-border bg-wiki-panel rounded-wiki text-wiki-muted hover:text-wiki-text flex cursor-pointer items-center gap-3 border border-dashed p-4 text-sm ${
            uploading ? "pointer-events-none opacity-60" : ""
          }`}
        >
          {uploading ? (
            <CircleNotchIcon size={20} className="animate-spin" />
          ) : (
            <MusicNotesIcon size={20} />
          )}
          <span className="flex flex-col">
            <span className="font-bold">{uploading ? es.audio.uploading : es.audio.pick}</span>
            <span className="text-xs">{es.audio.hint}</span>
          </span>
          <input
            type="file"
            accept={AUDIO_ACCEPT}
            className="sr-only"
            disabled={uploading}
            onChange={(event) => onPick(event.target.files?.[0])}
          />
        </label>
        {notices}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <AudioBlockPlayer
        worldSlug={worldSlug}
        blockId={blockId}
        assetId={assetId}
        title={title}
        coverAssetId={cover}
        loop={loop}
      />
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <input
          value={title}
          maxLength={200}
          onChange={(event) => onTitle(event.target.value)}
          placeholder={es.audio.titlePlaceholder}
          aria-label={es.audio.titlePlaceholder}
          className="border-wiki-border bg-wiki-bg rounded-wiki min-w-40 flex-1 border px-2 py-1 text-sm"
        />
        <label className="text-wiki-muted flex items-center gap-1">
          <input
            type="checkbox"
            checked={loop}
            onChange={(event) => onLoop(event.target.checked)}
          />
          {es.audio.loopLabel}
        </label>
        <label className="text-wiki-muted hover:text-wiki-text flex cursor-pointer items-center gap-1">
          {coverUploading ? (
            <CircleNotchIcon size={14} className="animate-spin" />
          ) : (
            <ImageIcon size={14} />
          )}
          {cover ? es.audio.changeCover : es.audio.cover}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={coverUploading}
            onChange={(event) => onPickCover(event.target.files?.[0])}
          />
        </label>
        <label className="text-wiki-muted hover:text-wiki-text flex cursor-pointer items-center gap-1">
          {uploading ? (
            <CircleNotchIcon size={14} className="animate-spin" />
          ) : (
            <MusicNotesIcon size={14} />
          )}
          {uploading ? es.audio.uploading : es.audio.replace}
          <input
            type="file"
            accept={AUDIO_ACCEPT}
            className="sr-only"
            disabled={uploading}
            onChange={(event) => onPick(event.target.files?.[0])}
          />
        </label>
      </div>
      {notices}
    </div>
  );
}

/** Bloque de audio del editor (AUD-01): elegir, subir directo a Storage, título, portada y bucle. */
export function AudioBlock({
  worldId,
  worldSlug,
  blockId,
  content,
  onChange,
}: {
  worldId: string;
  worldSlug: string;
  blockId: string;
  content: Content;
  /** Cambios que se mezclan con el contenido del bloque. */
  onChange: (patch: Record<string, unknown>, kind: "structure" | "text") => void;
}) {
  const audio = useAudioUpload(worldId);
  const image = useImageUpload(worldId);
  return (
    <AudioBlockEditorView
      worldSlug={worldSlug}
      blockId={blockId}
      content={content}
      uploading={audio.uploading}
      coverUploading={image.uploading}
      warning={audio.warning}
      error={audio.error ?? image.error}
      onPick={async (file) => {
        const uploaded = await audio.upload(file);
        if (uploaded) onChange({ asset_id: uploaded.assetId }, "structure");
      }}
      onTitle={(title) => onChange({ title }, "text")}
      onLoop={(loop) => onChange({ loop }, "structure")}
      onPickCover={async (file) => {
        const uploaded = await image.upload(file);
        if (uploaded) onChange({ cover_asset_id: uploaded.assetId }, "structure");
      }}
    />
  );
}
