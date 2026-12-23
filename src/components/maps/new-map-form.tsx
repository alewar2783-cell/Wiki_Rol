"use client";

import { PlusIcon } from "@/components/icons/plus";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { es } from "@/i18n/es";
import { MAX_MAP_NAME } from "@/lib/maps/limits";
import { ACCEPTED_MAP_TYPES } from "@/lib/maps/upload";
import { createMap } from "@/server/actions/maps";
import { type UploadedMapImage, useMapUpload } from "./use-map-upload";

type Props = {
  worldId: string;
  worldSlug: string;
  /** Dentro de un menú: sin recuadro propio. */
  bare?: boolean;
};

/** El botón «Nuevo mapa» de la lista: el formulario se abre al tocarlo. Sin mapas, el botón se destaca. */
export function NewMapButton({
  worldId,
  worldSlug,
  highlight,
}: {
  worldId: string;
  worldSlug: string;
  highlight: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        data-new-map=""
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className={`btn ${highlight ? "btn-primary" : ""}`}
      >
        <PlusIcon size={16} aria-hidden /> {es.maps.newMap}
      </button>
      {open && (
        <div className="basis-full">
          <NewMapForm worldId={worldId} worldSlug={worldSlug} />
        </div>
      )}
    </>
  );
}

// Alta de un mapa (solo el GM): nombre + imagen. La imagen se sube directo a Storage (con su miniatura) y después se
// crea el mapa; nace oculto.
export function NewMapForm({ worldId, worldSlug, bare = false }: Props) {
  const router = useRouter();
  const { upload, uploading, warning, error: uploadError, clear } = useMapUpload(worldId);
  const [name, setName] = useState("");
  const [file, setFile] = useState<File | undefined>();
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  // La imagen ya subida de este archivo: si crear el mapa falla, al reintentar no se sube otra vez (no quedan huérfanas)
  const [uploaded, setUploaded] = useState<{ file: File; image: UploadedMapImage } | null>(null);

  const busy = uploading || creating;
  const canSubmit = name.trim() !== "" && file !== undefined && !busy;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const chosen = file;
    if (!canSubmit || !chosen) return;
    setCreateError(null);
    setCreating(true);
    // Si el mapa se crea bien NO se vuelve a habilitar el formulario: se está navegando y un segundo envío crearía otro
    let created = false;
    // Esta vuelta subió la imagen (el estado `uploaded` de este render es el de antes)
    let uploadedNow = false;
    try {
      let image = uploaded && uploaded.file === chosen ? uploaded.image : null;
      if (!image) {
        image = await upload(chosen, { thumb: true });
        if (!image) return; // el error lo muestra `useMapUpload`
        uploadedNow = true;
        setUploaded({ file: chosen, image });
      }
      const result = await createMap({
        worldId,
        name: name.trim(),
        baseAssetId: image.assetId,
        width: image.width,
        height: image.height,
      });
      if (!result.ok || !result.mapId) {
        setCreateError(`${result.error ?? es.maps.errors.generic} ${es.maps.retryAfterUpload}`);
        return;
      }
      created = true;
      router.push(`/w/${worldSlug}/mapas/${result.mapId}`);
    } catch {
      const retry = uploadedNow || uploaded?.file === chosen;
      setCreateError(`${es.maps.errors.generic} ${retry ? es.maps.retryAfterUpload : ""}`.trim());
    } finally {
      if (!created) setCreating(false);
    }
  };

  const dismissErrors = () => {
    setCreateError(null);
    clear();
  };

  const error = createError ?? uploadError;
  return (
    <form
      onSubmit={submit}
      aria-label={es.maps.newMap}
      className={`flex max-w-xl flex-col gap-3 ${
        bare ? "p-1.5" : "border-wiki-border bg-wiki-panel rounded-wiki border p-4"
      }`}
    >
      <h2 className="font-bold">{es.maps.newMap}</h2>
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-wiki-muted">{es.maps.nameLabel}</span>
        <input
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            dismissErrors();
          }}
          maxLength={MAX_MAP_NAME}
          required
          disabled={busy}
          placeholder={es.maps.namePlaceholder}
          className="border-wiki-border bg-wiki-bg rounded-wiki placeholder:text-wiki-muted border px-2 py-1 disabled:opacity-60"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-wiki-muted">{es.maps.fileLabel}</span>
        <input
          type="file"
          accept={ACCEPTED_MAP_TYPES.join(",")}
          required
          disabled={busy}
          onChange={(event) => {
            setFile(event.target.files?.[0]);
            dismissErrors();
          }}
          className="text-xs disabled:opacity-60"
        />
        <span className="text-wiki-muted text-xs">{es.maps.fileHint}</span>
      </label>
      {uploading && (
        <p role="status" className="text-wiki-muted text-xs">
          {es.maps.uploading}
        </p>
      )}
      {warning && (
        <p role="status" className="text-wiki-muted text-xs">
          {warning}
        </p>
      )}
      <p role="alert" className="text-wiki-danger text-xs empty:hidden">
        {error}
      </p>
      <div>
        <button
          type="submit"
          disabled={!canSubmit}
          className="bg-wiki-accent text-wiki-bg rounded-wiki inline-flex items-center gap-1 px-3 py-1 text-sm font-bold disabled:opacity-60"
        >
          <PlusIcon size={14} /> {busy ? es.maps.creating : es.maps.create}
        </button>
      </div>
    </form>
  );
}
