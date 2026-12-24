"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, startTransition, useState } from "react";
import { UploadSimpleIcon } from "@/components/icons/upload-simple";
import { es } from "@/i18n/es";
import { type AtlasPayload, hashOf, MAX_ATLAS_ZIP_BYTES, readAtlasZip } from "@/lib/atlas/import";
import { compressImage } from "@/lib/images/compress-to-webp";
import { THUMB_SIDE } from "@/lib/maps/limits";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import { getAtlasImportState, saveAtlas } from "@/server/actions/atlas";
import { confirmMapImage, requestMapImageUpload } from "@/server/actions/map-images";
import { createMap, deleteMap, updateMap } from "@/server/actions/maps";

const BUCKET = "world-assets";
const MIME = "image/webp";
const FOREVER = { contentType: MIME, cacheControl: "31536000" }; // una imagen nueva es un id nuevo

/** Un problema que ya tiene su texto para la pantalla. */
class ImportError extends Error {}

/** Sube la imagen tal cual (la herramienta ya la guardó en WebP), directo a Storage, con su miniatura. */
async function uploadImage(worldId: string, bytes: Uint8Array) {
  const file = new File([new Uint8Array(bytes)], "mapa.webp", { type: MIME });
  const bitmap = await createImageBitmap(file);
  const { width, height } = bitmap;
  bitmap.close();
  const thumb = await compressImage(file, THUMB_SIDE, 0.8);

  const ticket = await requestMapImageUpload({
    worldId,
    size: file.size,
    thumbSize: thumb.blob.size,
  });
  if (ticket.error !== null) throw new ImportError(ticket.error);
  if (!ticket.thumb) throw new ImportError(es.maps.errors.failed);
  const bucket = (await getSupabaseBrowserClient()).storage.from(BUCKET);
  const sent = [
    await bucket.uploadToSignedUrl(ticket.path, ticket.token, file, FOREVER),
    await bucket.uploadToSignedUrl(ticket.thumb.path, ticket.thumb.token, thumb.blob, FOREVER),
  ];
  if (sent.some((one) => one.error)) throw new ImportError(es.maps.errors.failed);
  const confirmed = await confirmMapImage({
    worldId,
    assetId: ticket.assetId,
    width,
    height,
    withThumb: true,
  });
  if (confirmed.error !== null) throw new ImportError(confirmed.error);
  return { baseAssetId: confirmed.assetId, width, height };
}

/** Importa el archivo y devuelve el id del mapa de más afuera. `report` dice en qué paso va. */
async function importAtlas(
  worldId: string,
  file: File,
  report: (step: string) => void,
  /** Hay mapas editados en la wiki: ¿se conservan, o se reemplazan por los del archivo? Null: no se importa. */
  ask: (names: string[]) => Promise<"keep" | "replace" | null>,
): Promise<string | null> {
  report(es.maps.atlas.importReading);
  if (file.size > MAX_ATLAS_ZIP_BYTES) throw new ImportError(es.maps.atlas.importBadFile);
  const atlas = readAtlasZip(new Uint8Array(await file.arrayBuffer()));
  if (!atlas) throw new ImportError(es.maps.atlas.importBadFile);
  const before = await getAtlasImportState(worldId);
  if (!before.ok) throw new ImportError(before.error);

  const edited = new Map(
    before.state.maps.filter((map) => map.edited).map((map) => [map.key, map.revision]),
  );
  const names = atlas.maps.filter((map) => edited.has(map.key)).map((map) => map.name);
  const choice = names.length > 0 ? await ask(names) : "keep";
  if (!choice) return null;

  const total = atlas.maps.reduce((sum, map) => sum + 1 + map.islands.length, 0);
  let done = 0;
  const created: string[] = [];
  try {
    const maps: AtlasPayload["maps"] = [];
    // De a una: varias imágenes de 4 000 px a la vez pueden dejar sin memoria a la pestaña
    for (const { name, ground, islands, ...map } of atlas.maps) {
      report(es.maps.atlas.importUploading(done, total));
      const hash = await hashOf(ground);
      const old = before.state.maps.find((one) => one.key === map.key);
      let id = old?.id;
      if (!id || old?.hash !== hash) {
        const image = await uploadImage(worldId, ground);
        const saved = id
          ? await updateMap(id, image)
          : await createMap({ worldId, name, ...image });
        if (!saved.ok) throw new ImportError(saved.error ?? es.maps.errors.generic);
        if (!id && "mapId" in saved && typeof saved.mapId === "string") {
          id = saved.mapId;
          created.push(id);
        }
      }
      if (!id) throw new ImportError(es.maps.errors.generic);
      done += 1;

      const spots = [...map.spots];
      for (const { mark, image, data } of islands) {
        report(es.maps.atlas.importUploading(done, total));
        const islandHash = await hashOf(image);
        const same = before.state.islands.find(
          (one) => one.key === mark && one.hash === islandHash,
        );
        const asset = same?.asset ?? (await uploadImage(worldId, image)).baseAssetId;
        spots.push({ mark, asset, data: { ...data, hash: islandHash } });
        done += 1;
      }
      const base = edited.get(map.key);
      const answer = !base ? {} : choice === "keep" ? { keep: true } : { base };
      maps.push({ ...map, id, hash, spots, ...answer });
    }
    report(es.maps.atlas.importSaving);
    const saved = await saveAtlas(worldId, { marks: atlas.marks, maps });
    if (!saved.ok) throw new ImportError(saved.error);
    return maps[0]!.id; // el archivo trae al menos un mapa, y el primero es el de más afuera
  } catch (error) {
    // Los mapas que se crearon en esta vuelta no quedan sueltos en la lista
    for (const id of created) await deleteMap(id).catch(() => null);
    throw error;
  }
}

/** «Importar atlas», en la lista de mapas. Solo la dibuja quien es GM. */
export function ImportAtlas({ worldId, worldSlug }: { worldId: string; worldSlug: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | undefined>();
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [question, setQuestion] = useState<{
    names: string[];
    answer: (choice: "keep" | "replace" | null) => void;
  } | null>(null);
  const ask = (names: string[]) => {
    setStep(es.maps.atlas.importEdited);
    return new Promise<"keep" | "replace" | null>((answer) => setQuestion({ names, answer }));
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!file || step !== null) return;
    setError(null);
    try {
      const mapId = await importAtlas(worldId, file, setStep, ask);
      if (!mapId) return setStep(null);
      // Next deja esta pantalla viva, oculta: sin esto, al volver seguiría «Guardando…»
      startTransition(() => {
        router.push(`/w/${worldSlug}/mapas/${mapId}`);
        setOpen(false);
        setFile(undefined);
        setStep(null);
      });
    } catch (caught) {
      setError(caught instanceof ImportError ? caught.message : es.maps.atlas.importFailed);
      setStep(null);
    }
  };

  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="btn"
      >
        <UploadSimpleIcon size={16} aria-hidden /> {es.maps.atlas.import}
      </button>
      {open && (
        <form
          onSubmit={submit}
          aria-label={es.maps.atlas.importTitle}
          className="border-wiki-border bg-wiki-panel rounded-wiki flex max-w-xl basis-full flex-col gap-3 border p-4"
        >
          <h2 className="font-bold">{es.maps.atlas.importTitle}</h2>
          <p className="text-wiki-muted text-sm">{es.maps.atlas.importHint}</p>
          <input
            type="file"
            accept=".zip"
            required
            aria-label={es.maps.atlas.importFile}
            disabled={step !== null}
            onChange={(event) => {
              setFile(event.target.files?.[0]);
              setError(null);
            }}
            className="text-xs disabled:opacity-60"
          />
          <p role="status" className="text-wiki-muted text-xs empty:hidden">
            {step}
          </p>
          <p role="alert" className="text-wiki-danger text-xs empty:hidden">
            {error}
          </p>
          {question ? (
            <div className="flex flex-col gap-2 text-sm">
              <p>{es.maps.atlas.importEditedMaps(question.names)}</p>
              <p className="text-wiki-muted text-xs">{es.maps.atlas.importEditedHint}</p>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ["keep", es.maps.atlas.importKeep],
                    ["replace", es.maps.atlas.importReplace],
                    [null, es.maps.atlas.importCancel],
                  ] as const
                ).map(([choice, label]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => {
                      setQuestion(null);
                      question.answer(choice);
                    }}
                    className={`btn btn-sm ${choice === "keep" ? "btn-primary" : ""}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div>
              <button type="submit" disabled={!file || step !== null} className="btn btn-primary">
                {es.maps.atlas.importStart}
              </button>
            </div>
          )}
        </form>
      )}
    </>
  );
}
