"use client";

import { ArrowDownIcon } from "@/components/icons/arrow-down";
import { ArrowUpIcon } from "@/components/icons/arrow-up";
import { PlusIcon } from "@/components/icons/plus";
import { TrashIcon } from "@/components/icons/trash";
import { usePathname } from "next/navigation";
import { type FormEvent, useState } from "react";
import { es } from "@/i18n/es";
import { editorHref } from "@/lib/image-edit/targets";
import {
  canMoveLayer,
  layerLimitReached,
  movedLayerPosition,
  nextLayerPosition,
  sortedLayers,
} from "@/lib/maps/editor";
import { MAX_LAYER_NAME, MAX_LAYERS } from "@/lib/maps/limits";
import type { MapLayer } from "@/lib/maps/types";
import { ACCEPTED_MAP_TYPES } from "@/lib/maps/upload";
import type { AudienceGroups } from "@/lib/visibility";
import { addLayer, deleteLayer, setMapVisibility, updateLayer } from "@/server/actions/maps";
import type { MapAudience, MapEditedFlags } from "@/server/queries/maps";
import { EditImageLink } from "../image-editor/edit-image-link";
import { AudienceField, ErrorLine, revertToOriginal, useEditorRun } from "./editor-parts";
import { useMapUpload } from "./use-map-upload";

const text = es.maps.editor.layers;

type Props = {
  worldId: string;
  worldSlug: string;
  mapId: string;
  layers: MapLayer[];
  /** Quién ve cada capa (lo que puso el GM). */
  audiences: Record<string, MapAudience>;
  /** F9a: por capa, si su imagen salió del editor de imágenes (se puede «volver a la original»). */
  edited: MapEditedFlags["layers"];
  /** F9a: lo que mide la imagen de cada capa (el editor no abre imágenes de más de 4 096 px). */
  sizes: MapEditedFlags["layerSizes"];
  groups: AudienceGroups;
};

/** La opacidad se guarda al soltar el control (no en cada paso del arrastre). */
function OpacityRange({
  layer,
  disabled,
  onCommit,
}: {
  layer: MapLayer;
  disabled: boolean;
  onCommit: (opacity: number) => void;
}) {
  const [value, setValue] = useState(layer.opacity);
  const commit = () => {
    if (Number.isFinite(value) && value !== layer.opacity) onCommit(value);
  };
  return (
    <label className="flex items-center gap-2 text-xs">
      <span className="text-wiki-muted">{text.opacity}</span>
      <input
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={value}
        disabled={disabled}
        onChange={(event) => setValue(Number(event.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
        className="min-w-0 flex-1 accent-[var(--wiki-accent)]"
      />
      <span className="w-12 shrink-0 text-right whitespace-nowrap tabular-nums">
        {Math.round(value * 100)} %
      </span>
    </label>
  );
}

function LayerRow({
  worldId,
  worldSlug,
  layer,
  layers,
  audience,
  edited,
  size,
  groups,
}: {
  worldId: string;
  worldSlug: string;
  layer: MapLayer;
  layers: MapLayer[];
  audience: MapAudience | undefined;
  edited: boolean;
  size: { width: number | null; height: number | null };
  groups: AudienceGroups;
}) {
  const { run, error, setError, pending } = useEditorRun();
  const pathname = usePathname();
  const move = async (direction: "up" | "down") => {
    const position = movedLayerPosition(layers, layer.id, direction);
    if (position === null) {
      setError(es.maps.errors.generic);
      return;
    }
    await run(() => updateLayer(layer.id, { position }));
  };
  const current = audience ?? { visibility: "gm" as const, visibleTo: [] };

  return (
    <li className="border-wiki-border rounded-wiki flex flex-col gap-2 border p-2">
      <div className="flex items-center gap-1">
        <input
          // El nombre se confirma al salir del campo o con Enter; una nueva versión del servidor reinicia el campo
          key={`${layer.id}:${layer.name}`}
          defaultValue={layer.name}
          aria-label={text.nameLabel}
          maxLength={MAX_LAYER_NAME}
          disabled={pending}
          onBlur={(event) => {
            const name = event.target.value.trim();
            if (name && name !== layer.name) void run(() => updateLayer(layer.id, { name }));
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
          className="border-wiki-border bg-wiki-bg rounded-wiki min-w-0 flex-1 border px-2 py-1 text-sm"
        />
        <button
          type="button"
          title={text.up}
          aria-label={text.up}
          disabled={pending || !canMoveLayer(layers, layer.id, "up")}
          onClick={() => void move("up")}
          className="border-wiki-border rounded-wiki border p-1 disabled:opacity-40"
        >
          <ArrowUpIcon size={14} aria-hidden />
        </button>
        <button
          type="button"
          title={text.down}
          aria-label={text.down}
          disabled={pending || !canMoveLayer(layers, layer.id, "down")}
          onClick={() => void move("down")}
          className="border-wiki-border rounded-wiki border p-1 disabled:opacity-40"
        >
          <ArrowDownIcon size={14} aria-hidden />
        </button>
      </div>
      <OpacityRange
        key={`${layer.id}:${layer.opacity}`}
        layer={layer}
        disabled={pending}
        onCommit={(opacity) => void run(() => updateLayer(layer.id, { opacity }))}
      />
      <div className="flex flex-wrap items-center gap-2">
        <EditImageLink
          href={editorHref(worldSlug, layer.assetId, { kind: "capa", id: layer.id }, pathname)}
          width={size.width}
          height={size.height}
          label={es.imageEditor.editImage}
        />
        {edited && (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              if (!window.confirm(es.imageEditor.revertConfirm)) return;
              void run(() =>
                revertToOriginal({
                  worldId,
                  target: { kind: "capa", id: layer.id },
                  currentAssetId: layer.assetId,
                }),
              );
            }}
            className="border-wiki-border bg-wiki-panel hover:bg-wiki-canvas rounded-wiki border px-2 py-1 text-xs disabled:opacity-60"
          >
            {es.imageEditor.revertImage}
          </button>
        )}
      </div>
      <AudienceField
        key={`${layer.id}:${current.visibility}:${current.visibleTo.join(",")}`}
        value={current}
        groups={groups}
        inheritLabel={text.inherit}
        save={(value) => setMapVisibility("layer", layer.id, value)}
      />
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!window.confirm(text.deleteConfirm(layer.name))) return;
          void run(() => deleteLayer(layer.id));
        }}
        className="border-wiki-danger text-wiki-danger rounded-wiki inline-flex items-center gap-1 self-start border px-2 py-1 text-xs disabled:opacity-60"
      >
        <TrashIcon size={12} aria-hidden /> {text.delete}
      </button>
      <ErrorLine message={error} />
    </li>
  );
}

// Las capas de imagen del mapa: alta (subiendo la imagen), orden, opacidad, visibilidad y borrado.
export function LayerEditor({
  worldId,
  worldSlug,
  mapId,
  layers,
  audiences,
  edited,
  sizes,
  groups,
}: Props) {
  const { upload, uploading, warning, error: uploadError, clear } = useMapUpload(worldId);
  const { run, error, setError, pending } = useEditorRun();
  const [name, setName] = useState("");
  const [file, setFile] = useState<File | undefined>();
  const [fileKey, setFileKey] = useState(0);
  // La imagen ya subida de este archivo: si añadir la capa falla, al reintentar no se sube otra vez
  const [uploaded, setUploaded] = useState<{ file: File; assetId: string } | null>(null);

  const full = layerLimitReached(layers.length);
  const busy = uploading || pending;
  const canSubmit = name.trim() !== "" && file !== undefined && !busy && !full;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const chosen = file;
    if (!canSubmit || !chosen) return;
    let assetId = uploaded && uploaded.file === chosen ? uploaded.assetId : null;
    if (!assetId) {
      const image = await upload(chosen, { thumb: false });
      if (!image) return; // el error lo muestra `useMapUpload`
      assetId = image.assetId;
      setUploaded({ file: chosen, assetId });
    }
    const imageId = assetId;
    const added = await run(() =>
      addLayer({
        worldId,
        mapId,
        name: name.trim(),
        assetId: imageId,
        position: nextLayerPosition(layers),
      }),
    );
    if (added) {
      setName("");
      setFile(undefined);
      setUploaded(null);
      setFileKey((key) => key + 1);
    }
  };

  const dismiss = () => {
    setError(null);
    clear();
  };

  // De arriba hacia abajo, como se apilan (la de arriba tapa a las demás)
  const ordered = sortedLayers(layers).reverse();
  return (
    <div className="flex flex-col gap-4 text-sm">
      <h3 className="font-bold">{text.title}</h3>
      {ordered.length === 0 ? (
        <p className="text-wiki-muted text-xs">{text.empty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {ordered.map((layer) => (
            <LayerRow
              key={layer.id}
              worldId={worldId}
              worldSlug={worldSlug}
              layer={layer}
              layers={layers}
              audience={audiences[layer.id]}
              edited={edited[layer.id] === true}
              size={sizes[layer.id] ?? { width: null, height: null }}
              groups={groups}
            />
          ))}
        </ul>
      )}

      <form
        onSubmit={submit}
        aria-label={text.add}
        className="border-wiki-border rounded-wiki flex flex-col gap-2 border p-2"
      >
        <label className="flex flex-col gap-1">
          <span className="text-wiki-muted text-xs">{text.nameLabel}</span>
          <input
            value={name}
            maxLength={MAX_LAYER_NAME}
            disabled={busy || full}
            onChange={(event) => {
              setName(event.target.value);
              dismiss();
            }}
            className="border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1 disabled:opacity-60"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-wiki-muted text-xs">{text.fileLabel}</span>
          <input
            key={fileKey}
            type="file"
            accept={ACCEPTED_MAP_TYPES.join(",")}
            disabled={busy || full}
            onChange={(event) => {
              setFile(event.target.files?.[0]);
              dismiss();
            }}
            className="text-xs disabled:opacity-60"
          />
          <span className="text-wiki-muted text-xs">{text.fileHint}</span>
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
        {full && <p className="text-wiki-muted text-xs">{text.limit(MAX_LAYERS)}</p>}
        <ErrorLine message={uploadError ?? error} />
        <div>
          <button
            type="submit"
            disabled={!canSubmit}
            className="bg-wiki-accent text-wiki-bg rounded-wiki inline-flex items-center gap-1 px-3 py-1 text-sm font-bold disabled:opacity-60"
          >
            <PlusIcon size={14} aria-hidden /> {busy ? text.adding : text.add}
          </button>
        </div>
      </form>
    </div>
  );
}
