import { z } from "zod";

// Lo que el reproductor recuerda en el navegador: el volumen y la última pista con su minuto, para
// volver a mostrarla en pausa tras recargar (el navegador no deja sonar solo). Es una comodidad:
// si el almacenamiento falla o tiene basura, el reproductor arranca vacío.

const KEY = "wiki.audio.v1";

const savedTrack = z.object({
  worldSlug: z.string().regex(/^[a-z0-9][a-z0-9-]{0,99}$/),
  assetId: z.uuid(),
  title: z.string().max(200),
  coverAssetId: z.uuid().nullable(),
  // una dirección DEL sitio: «//otro.sitio» y «https://…» llevarían a otra parte
  originHref: z
    .string()
    .regex(/^\/(?!\/)/)
    .max(500),
  originLabel: z.string().max(200),
  viewKey: z.string().min(1).max(200),
  time: z.number().finite().min(0),
});
export type SavedTrack = z.infer<typeof savedTrack>;

export type SavedPlayer = { volume: number; track: SavedTrack | null };

const EMPTY: SavedPlayer = { volume: 1, track: null };
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

export function loadSavedPlayer(storage: Pick<Storage, "getItem"> | null): SavedPlayer {
  try {
    const raw = storage?.getItem(KEY);
    if (!raw) return EMPTY;
    const data: unknown = JSON.parse(raw);
    if (typeof data !== "object" || data === null) return EMPTY;
    const { volume, track } = data as { volume?: unknown; track?: unknown };
    const parsedTrack = savedTrack.safeParse(track);
    return {
      volume: typeof volume === "number" && Number.isFinite(volume) ? clamp01(volume) : 1,
      track: parsedTrack.success ? parsedTrack.data : null,
    };
  } catch {
    return EMPTY;
  }
}

export function savePlayer(storage: Pick<Storage, "setItem"> | null, saved: SavedPlayer): void {
  try {
    storage?.setItem(KEY, JSON.stringify(saved));
  } catch {
    // sin almacenamiento (modo privado, lleno…): se sigue sin recordar
  }
}
