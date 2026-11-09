import { create } from "zustand";
import type { SavedPlayer } from "@/lib/audio/persist";

// Estado del reproductor global (F8a, STRUCTURE §7). Es solo estado: el único <audio> de la app
// (AudioPlayerHost) lo lee y lo cumple. Los bloques y propiedades de audio nunca reproducen por su cuenta:
// piden `play(track, origin)`, y así hay una sola pista a la vez (AUD-04).

export type AudioTrack = {
  worldSlug: string;
  assetId: string;
  title: string;
  coverAssetId: string | null;
};

/** Desde dónde se pidió: a dónde vuelve «Volver al origen» y qué vista (bloque o propiedad) es. */
export type AudioOrigin = { href: string; label: string; viewKey: string };

type AudioState = {
  track: AudioTrack | null;
  origin: AudioOrigin | null;
  playing: boolean;
  time: number;
  duration: number;
  volume: number;
  loop: boolean;
  failed: boolean;
  /** Cuántas veces hay que volver a cargar el archivo (reintento tras un error). */
  reloads: number;
  /** Un salto pedido (barra de progreso o minuto recordado) que el <audio> todavía no hizo. */
  pendingSeek: number | null;
  /** Cuántas vistas de cada origen hay montadas ahora (clave → cantidad). */
  views: Record<string, number>;

  play: (track: AudioTrack, origin: AudioOrigin, options?: { loop?: boolean }) => void;
  toggle: () => void;
  pause: () => void;
  seek: (seconds: number) => void;
  clearSeek: () => void;
  setVolume: (volume: number) => void;
  setLoop: (loop: boolean) => void;
  close: () => void;
  tick: (time: number, duration: number) => void;
  fail: () => void;
  registerView: (key: string) => () => void;
  restore: (saved: SavedPlayer) => void;
};

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

export const useAudioStore = create<AudioState>()((set, get) => ({
  track: null,
  origin: null,
  playing: false,
  time: 0,
  duration: 0,
  volume: 1,
  loop: false,
  failed: false,
  reloads: 0,
  pendingSeek: null,
  views: {},

  play: (track, origin, options) => {
    const { track: current, origin: currentOrigin } = get();
    const same = current?.assetId === track.assetId && currentOrigin?.viewKey === origin.viewKey;
    if (same) {
      // Tras un error el <audio> no reintenta solo: hay que pedirle que cargue el archivo de nuevo
      set((state) => ({
        playing: true,
        failed: false,
        reloads: state.failed ? state.reloads + 1 : state.reloads,
      }));
      return;
    }
    set({
      track,
      origin,
      playing: true,
      time: 0,
      duration: 0,
      loop: options?.loop ?? false,
      failed: false,
      // el mismo audio desde otro bloque no cambia de archivo: se le pide volver al principio
      pendingSeek: 0,
    });
  },
  toggle: () => {
    if (get().track) set({ playing: !get().playing });
  },
  pause: () => set({ playing: false }),
  seek: (seconds) => set({ time: seconds, pendingSeek: seconds }),
  clearSeek: () => set({ pendingSeek: null }),
  setVolume: (volume) => set({ volume: clamp01(volume) }),
  setLoop: (loop) => set({ loop }),
  close: () =>
    set({ track: null, origin: null, playing: false, time: 0, duration: 0, pendingSeek: null }),
  tick: (time, duration) => set({ time, duration }),
  fail: () => set({ failed: true, playing: false }),
  registerView: (key) => {
    set((state) => ({ views: { ...state.views, [key]: (state.views[key] ?? 0) + 1 } }));
    return () =>
      set((state) => ({
        views: { ...state.views, [key]: Math.max(0, (state.views[key] ?? 1) - 1) },
      }));
  },
  restore: (saved) => {
    set({ volume: clamp01(saved.volume) });
    const track = saved.track;
    if (!track) return;
    set({
      track: {
        worldSlug: track.worldSlug,
        assetId: track.assetId,
        title: track.title,
        coverAssetId: track.coverAssetId,
      },
      origin: { href: track.originHref, label: track.originLabel, viewKey: track.viewKey },
      playing: false,
      time: track.time,
      pendingSeek: track.time,
      failed: false,
    });
  },
}));

/** El mini-reproductor se ve cuando hay pista y su bloque o propiedad de origen no está a la vista. */
export function selectMiniVisible(state: Pick<AudioState, "track" | "origin" | "views">): boolean {
  if (!state.track) return false;
  return !(state.origin && (state.views[state.origin.viewKey] ?? 0) > 0);
}

/** ¿Esta vista (bloque o propiedad) es la que está sonando? */
export function isCurrent(
  state: Pick<AudioState, "track" | "origin">,
  assetId: string,
  viewKey: string,
): boolean {
  return state.track?.assetId === assetId && state.origin?.viewKey === viewKey;
}

/** La dirección estable del audio (la ruta decide el permiso y el service worker lo guarda). */
export const audioUrl = (track: Pick<AudioTrack, "worldSlug" | "assetId">) =>
  `/w/${track.worldSlug}/audio/${track.assetId}`;
