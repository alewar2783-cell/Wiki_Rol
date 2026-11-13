"use server";

import {
  createMapImageUpload,
  finalizeMapImage,
  type ImageKind,
  type MapImageUploadTicket,
} from "@/server/storage/map-images";

/** El GM pide permiso para subir la imagen de un mapa (y su miniatura) directo a Storage (F8b). */
export async function requestMapImageUpload(input: {
  worldId: string;
  size: number;
  thumbSize: number | null;
}): Promise<MapImageUploadTicket> {
  return createMapImageUpload(input);
}

/** Después de subir los archivos: se comprueba lo guardado y se registra la imagen del mundo. */
export async function confirmMapImage(input: {
  worldId: string;
  assetId: string;
  width: number;
  height: number;
  withThumb: boolean;
  kind?: ImageKind;
}): Promise<{ error: string } | { error: null; assetId: string }> {
  return finalizeMapImage(input);
}
