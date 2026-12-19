"use client";

import { TrashIcon } from "@/components/icons/trash";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { es } from "@/i18n/es";
import { editorHref } from "@/lib/image-edit/targets";
import { MAX_MAP_NAME } from "@/lib/maps/limits";
import type { MapData } from "@/lib/maps/types";
import { ACCEPTED_MAP_TYPES } from "@/lib/maps/upload";
import type { AudienceGroups } from "@/lib/visibility";
import { deleteMap, setMapVisibility, updateMap } from "@/server/actions/maps";
import type { ExpansionOption } from "@/server/queries/expansions";
import type { MapGmInfo } from "@/server/queries/maps";
import { EditImageLink } from "../image-editor/edit-image-link";
import { AudienceField, ErrorLine, revertToOriginal, useEditorRun } from "./editor-parts";
import { PageSearch } from "./page-search";
import { useMapUpload } from "./use-map-upload";

const text = es.maps.editor.settings;

type Props = {
  worldId: string;
  worldSlug: string;
  data: MapData;
  /** Lo que puso el GM: quién ve el mapa y de qué expansión es. */
  info: MapGmInfo["map"];
  /** F9a: la imagen base salió del editor de imágenes (se puede «volver a la original»). */
  baseEdited: boolean;
  groups: AudienceGroups;
  expansions: ExpansionOption[];
};

// Ajustes del mapa: nombre, página asociada, expansión, visibilidad, imagen base y borrado.
export function MapSettings({
  worldId,
  worldSlug,
  data,
  info,
  baseEdited,
  groups,
  expansions,
}: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const { run, error, setError, pending } = useEditorRun();
  const { upload, uploading, warning, error: uploadError, clear } = useMapUpload(worldId);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [fileKey, setFileKey] = useState(0);

  const busy = pending || uploading || deleting;

  const replaceImage = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    clear();
    // Con miniatura: la lista de mapas muestra la de la imagen base
    const image = await upload(file, { thumb: true });
    if (!image) {
      setFileKey((key) => key + 1);
      return;
    }
    await run(() =>
      updateMap(data.id, { baseAssetId: image.assetId, width: image.width, height: image.height }),
    );
    setFileKey((key) => key + 1);
  };

  const revertBase = () => {
    if (!window.confirm(es.imageEditor.revertConfirm)) return;
    void run(() =>
      revertToOriginal({
        worldId,
        target: { kind: "mapa", id: data.id },
        currentAssetId: data.baseAssetId,
      }),
    );
  };

  const removeMap = async () => {
    if (!window.confirm(text.deleteMapConfirm(data.name))) return;
    const typed = window.prompt(text.deleteMapTyped(data.name));
    if (typed === null || typed.trim() !== data.name) return;
    setDeleteError(null);
    setDeleting(true);
    try {
      const result = await deleteMap(data.id);
      if (!result.ok) {
        setDeleteError(result.error ?? es.maps.errors.generic);
        setDeleting(false);
        return;
      }
      router.push(`/w/${worldSlug}/mapas`);
    } catch {
      setDeleteError(es.maps.errors.generic);
      setDeleting(false);
    }
  };

  const heading = "text-wiki-muted text-xs tracking-wide uppercase";
  return (
    <div className="flex flex-col gap-5 text-sm">
      <label className="flex flex-col gap-1">
        <span className={heading}>{text.name}</span>
        <input
          key={data.name}
          defaultValue={data.name}
          maxLength={MAX_MAP_NAME}
          disabled={busy}
          onBlur={(event) => {
            const name = event.target.value.trim();
            if (name && name !== data.name) void run(() => updateMap(data.id, { name }));
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
          className="border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1 disabled:opacity-60"
        />
      </label>

      <div className="flex flex-col gap-1">
        <p className={heading}>{text.page}</p>
        <p className="text-xs" aria-live="polite">
          {data.page ? es.maps.page(data.page.title) : text.noPage}
        </p>
        <PageSearch
          worldSlug={worldSlug}
          disabled={busy}
          onPick={(page) => void run(() => updateMap(data.id, { pageId: page.id }))}
        />
        {data.page && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void run(() => updateMap(data.id, { pageId: null }))}
            className="text-wiki-link self-start text-xs hover:underline disabled:opacity-60"
          >
            {text.clearPage}
          </button>
        )}
      </div>

      {expansions.length > 0 && (
        <label className="flex flex-col gap-1">
          <span className={heading}>{text.expansion}</span>
          <select
            value={info.expansionId ?? ""}
            disabled={busy}
            onChange={(event) =>
              void run(() => updateMap(data.id, { expansionId: event.target.value || null }))
            }
            className="border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1"
          >
            <option value="">{text.noExpansion}</option>
            {expansions.map((expansion) => (
              <option key={expansion.id} value={expansion.id}>
                {expansion.icon ? `${expansion.icon} ` : ""}
                {expansion.name}
              </option>
            ))}
          </select>
        </label>
      )}

      <AudienceField
        key={`${info.visibility}:${info.visibleTo.join(",")}`}
        value={info}
        groups={groups}
        inheritLabel={text.inherit}
        save={(value) => setMapVisibility("map", data.id, value)}
      />

      <div className="flex flex-col gap-1">
        <p className={heading}>{text.baseImage}</p>
        <p className="text-wiki-muted text-xs">{text.replaceHint}</p>
        <label className="flex flex-col gap-1 text-xs">
          <span className="text-wiki-muted">{text.replace}</span>
          <input
            key={fileKey}
            type="file"
            accept={ACCEPTED_MAP_TYPES.join(",")}
            disabled={busy}
            onChange={(event) => void replaceImage(event.target.files?.[0])}
            className="text-xs disabled:opacity-60"
          />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <EditImageLink
            href={editorHref(worldSlug, data.baseAssetId, { kind: "mapa", id: data.id }, pathname)}
            width={data.width}
            height={data.height}
            label={es.imageEditor.editBaseImage}
          />
          {baseEdited && (
            <button
              type="button"
              disabled={busy}
              onClick={revertBase}
              className="border-wiki-border bg-wiki-panel hover:bg-wiki-canvas rounded-wiki border px-2 py-1 text-xs disabled:opacity-60"
            >
              {pending ? es.imageEditor.reverting : es.imageEditor.revertImage}
            </button>
          )}
        </div>
        {uploading && (
          <p role="status" className="text-wiki-muted text-xs">
            {es.maps.uploading}
          </p>
        )}
        {pending && !uploading && !deleting && (
          <p role="status" className="text-wiki-muted text-xs">
            {es.maps.editor.saving}
          </p>
        )}
        {warning && (
          <p role="status" className="text-wiki-muted text-xs">
            {warning}
          </p>
        )}
        {/* Solo reemplazar la imagen toca los pines: ese error es «quedarían pines fuera» */}
        <ErrorLine
          message={
            uploadError ?? (error === es.maps.errors.pinOutside ? text.replaceTooSmall : error)
          }
        />
      </div>

      <div className="border-wiki-border flex flex-col gap-1 border-t pt-4">
        <button
          type="button"
          disabled={busy}
          onClick={() => void removeMap()}
          className="border-wiki-danger text-wiki-danger rounded-wiki inline-flex items-center gap-1 self-start border px-3 py-1 disabled:opacity-60"
        >
          <TrashIcon size={14} aria-hidden /> {deleting ? text.deleting : text.deleteMap}
        </button>
        <ErrorLine message={deleteError} />
      </div>
    </div>
  );
}
