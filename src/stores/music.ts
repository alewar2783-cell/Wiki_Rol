import { create } from "zustand";
import { es } from "@/i18n/es";
import {
  type FolderHandle,
  folderFromInput,
  type MusicFolder,
  pickFolder,
  readFolder,
  rememberedFolder,
  rememberFolder,
} from "@/lib/music/folder";
import { freeSongUrl } from "@/lib/music/free-music";
import { Mixer, type Source } from "@/lib/music/mixer";
import { freshMusic, loadMusic, type SavedMusic, saveMusic, type Scene } from "@/lib/music/saved";
import { type EffectKey, type MixTrack, type Track, trackOrigin } from "@/lib/music/tracks";

// La música de la partida (solo GM). El store dice qué suena; el mezclador lo cumple. Es aparte del reproductor de las
// páginas (stores/audio.ts), que sigue siendo de una sola pista.

const FIRST_VOLUME = 0.7;
const TOUCH_FADE = 0.5;
const STOP_FADE = 2;
/** Cuánto espera la escena de antes a que cargue la nueva. */
const SWAP_WAIT_MS = 15_000;

type MusicState = SavedMusic & {
  /** De quién y de qué mundo es lo cargado; null hasta que se lee el navegador. */
  scope: string | null;
  mix: MixTrack[];
  sceneId: string | null;
  /** Las de la escena que esperan su carpeta: entran al conectarla, y guardar la escena no las pierde. */
  waiting: MixTrack[];
  paused: boolean;
  /** Las que todavía están cargando. */
  loading: ReadonlySet<string>;
  /** Las que no se pudieron reproducir. */
  failed: ReadonlySet<string>;
  folder: MusicFolder | null;
  /** La carpeta de la otra vez, a la espera de un toque que la vuelva a permitir. */
  lastFolder: FolderHandle | null;
  readingFolder: boolean;
  /** Un aviso corto; `seq` cambia para poder repetir el mismo. */
  notice: { text: string; seq: number } | null;

  open: (scope: string) => void;
  leave: () => void;
  toggleTrack: (track: Track) => void;
  setTrackVolume: (id: string, volume: number) => void;
  playScene: (id: string) => void;
  stopAll: () => void;
  togglePause: () => void;
  setMaster: (volume: number) => void;
  setFade: (seconds: number) => void;
  effect: (key: EffectKey) => number;
  createScene: (name: string) => void;
  updateScene: () => void;
  deleteScene: () => void;
  chooseFolder: () => Promise<void>;
  reconnectFolder: () => Promise<void>;
  takeFiles: (files: File[]) => void;
};

const storage = (): Storage | null => {
  try {
    return window.localStorage;
  } catch {
    return null; // almacenamiento bloqueado
  }
};
const without = (ids: ReadonlySet<string>, id: string) =>
  new Set([...ids].filter((one) => one !== id));
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const silent = {
  mix: [],
  sceneId: null,
  waiting: [],
  paused: false,
  failed: new Set<string>(),
  loading: new Set<string>(),
};

export const useMusicStore = create<MusicState>()((set, get) => {
  const mixer = new Mixer((id, result) => {
    set((state) => ({
      loading: without(state.loading, id),
      ...(result === "failed" && { failed: new Set(state.failed).add(id) }),
    }));
    if (swap?.late.delete(id) && swap.late.size === 0) finishSwap();
  });

  // Un cambio de escena a medias: la de antes sigue sonando hasta que cargue lo que viene de internet, para que no haya
  // silencio. Cualquier otra orden lo termina en el acto.
  let swap: { late: Set<string>; run: () => void; timer: number } | null = null;
  const finishSwap = () => {
    const pending = swap;
    swap = null;
    if (!pending) return;
    window.clearTimeout(pending.timer);
    pending.run();
  };

  const say = (text: string) =>
    set((state) => ({ notice: { text, seq: (state.notice?.seq ?? 0) + 1 } }));
  const save = () => {
    const { scope, scenes, master, fade } = get();
    if (scope && !saveMusic(storage(), scope, { scenes, master, fade })) say(es.music.notSaved);
  };
  const sourceOf = (id: string): Source | null => {
    const origin = trackOrigin(id);
    if (!origin) return null;
    if (origin.kind === "built") return origin;
    if (origin.kind === "web") return { kind: "url", url: freeSongUrl(origin.file) };
    const file = get().folder?.files.get(id);
    return file ? { kind: "file", load: file.load } : null;
  };
  const start = (track: MixTrack, fade: number): boolean => {
    const source = sourceOf(track.id);
    if (!source) return false;
    if (source.kind !== "built" && !mixer.has(track.id))
      set((state) => ({ loading: new Set(state.loading).add(track.id) }));
    mixer.play(track.id, source, track.volume, fade);
    return true;
  };
  const wake = () => {
    if (!get().paused) return;
    set({ paused: false });
    mixer.setPaused(false);
  };
  const connect = (folder: MusicFolder) => {
    if (folder.tracks.length === 0) return say(es.music.library.empty);
    // Las que ya suenan de la carpeta anterior siguen; lo que cambia es de dónde se eligen las próximas
    set({ folder, lastFolder: null });
    const { waiting, mix, fade } = get();
    const found = waiting.filter((one) => start(one, fade));
    set({
      mix: [...mix, ...found],
      waiting: waiting.filter((one) => !found.includes(one)),
    });
    say(es.music.library.connected(folder.tracks.length, folder.name));
  };
  const read = async (handle: FolderHandle) => {
    set({ readingFolder: true });
    try {
      connect(await readFolder(handle));
    } catch {
      say(es.music.library.unreadable);
    } finally {
      set({ readingFolder: false });
    }
  };

  return {
    ...freshMusic(),
    ...silent,
    scope: null,
    folder: null,
    lastFolder: null,
    readingFolder: false,
    notice: null,

    open: (scope) => {
      if (get().scope === scope) return;
      const music = loadMusic(storage(), scope);
      mixer.setMaster(music.master);
      set({ ...music, scope, folder: null, lastFolder: null, notice: null });
      void rememberedFolder(scope).then(async (handle) => {
        if (!handle || get().scope !== scope || get().folder) return;
        const allowed = await handle.queryPermission({ mode: "read" }).catch(() => "denied");
        if (get().scope !== scope || get().folder) return;
        if (allowed === "granted") await read(handle);
        else set({ lastFolder: handle });
      });
    },
    leave: () => {
      finishSwap();
      for (const { id } of get().mix) mixer.stop(id, 0);
      mixer.setPaused(false);
      set(silent);
    },

    toggleTrack: ({ id, name, group }) => {
      finishSwap();
      const { mix, failed } = get();
      if (mix.some((one) => one.id === id)) {
        mixer.stop(id, TOUCH_FADE);
        const rest = mix.filter((one) => one.id !== id);
        set({ mix: rest, ...(rest.length === 0 && silent) });
        if (rest.length === 0) mixer.setPaused(false);
        return;
      }
      wake();
      const track = { id, name, group, volume: FIRST_VOLUME };
      set({ failed: without(failed, id) });
      if (start(track, TOUCH_FADE)) set({ mix: [...mix, track] });
    },
    setTrackVolume: (id, value) => {
      const volume = clamp01(value);
      mixer.setVolume(id, volume);
      set((state) => ({ mix: state.mix.map((one) => (one.id === id ? { ...one, volume } : one)) }));
    },
    playScene: (id) => {
      const { scenes, sceneId, mix, fade, stopAll } = get();
      const scene = scenes.find((one) => one.id === id);
      if (!scene) return;
      if (sceneId === id) return stopAll();
      finishSwap();
      wake();
      const next = scene.tracks.filter((one) => sourceOf(one.id) !== null);
      const waiting = scene.tracks.filter((one) => !next.includes(one));
      set({
        mix: next,
        waiting: next.length > 0 ? waiting : [],
        sceneId: next.length > 0 ? id : null,
        failed: new Set(),
      });
      const outgoing = mix.filter((one) => !next.some((track) => track.id === one.id));
      const late = next.filter((one) => one.id.startsWith("web:") && !mixer.has(one.id));
      for (const one of late) start(one, fade);
      const run = () => {
        for (const { id: old } of outgoing) mixer.stop(old, fade);
        for (const one of get().mix)
          if (!late.some(({ id: web }) => web === one.id)) start(one, fade);
      };
      if (outgoing.length === 0 || late.length === 0) run();
      else {
        const timer = window.setTimeout(finishSwap, SWAP_WAIT_MS);
        swap = { late: new Set(late.map((one) => one.id)), run, timer };
      }
      if (waiting.length > 0) say(es.music.missing(waiting.length));
    },
    stopAll: () => {
      finishSwap();
      const { mix, fade } = get();
      for (const { id } of mix) mixer.stop(id, Math.min(fade, STOP_FADE));
      mixer.setPaused(false);
      set(silent);
    },
    togglePause: () => {
      const paused = !get().paused;
      set({ paused });
      mixer.setPaused(paused);
    },
    setMaster: (value) => {
      const master = clamp01(value);
      set({ master });
      mixer.setMaster(master);
      save();
    },
    setFade: (fade) => {
      set({ fade });
      save();
    },
    effect: (key) => mixer.effect(key),

    createScene: (name) => {
      const scene: Scene = { id: crypto.randomUUID(), name, tracks: get().mix };
      set((state) => ({ scenes: [...state.scenes, scene], sceneId: scene.id, waiting: [] }));
      save();
    },
    updateScene: () => {
      const { sceneId, mix, waiting } = get();
      const tracks = [...mix, ...waiting];
      set((state) => ({
        scenes: state.scenes.map((one) => (one.id === sceneId ? { ...one, tracks } : one)),
      }));
      save();
    },
    deleteScene: () => {
      const { sceneId } = get();
      set((state) => ({
        scenes: state.scenes.filter((one) => one.id !== sceneId),
        sceneId: null,
        waiting: [],
      }));
      save();
    },

    chooseFolder: async () => {
      const handle = await pickFolder().catch(() => null);
      const { scope } = get();
      if (!handle || !scope) return;
      void rememberFolder(scope, handle);
      await read(handle);
    },
    reconnectFolder: async () => {
      const { lastFolder } = get();
      if (!lastFolder) return;
      const allowed = await lastFolder.requestPermission({ mode: "read" }).catch(() => "denied");
      if (allowed === "granted") await read(lastFolder);
    },
    takeFiles: (files) => {
      if (files.length > 0) connect(folderFromInput(files));
    },
  };
});
