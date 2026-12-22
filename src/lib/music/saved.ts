import { z } from "zod";
import { es } from "@/i18n/es";
import { builtTrack, type LoopKey, type MixTrack, trackOrigin } from "./tracks";

// Lo que la Música recuerda: las escenas y los volúmenes, en ESTE navegador y por persona y mundo. No va a la base.

const volume = z.number().min(0).max(1);
const track = z.object({
  id: z
    .string()
    .max(1000)
    .refine((id) => trackOrigin(id) !== null),
  name: z.string().max(300),
  group: z.string().max(300),
  volume,
});
export const SCENE_NAME_MAX = 60;
export const FADES = [0, 3, 8] as const;
const saved = z.object({
  scenes: z.array(
    z.object({
      id: z.string().min(1).max(60),
      name: z.string().min(1).max(SCENE_NAME_MAX),
      tracks: z.array(track).max(50),
    }),
  ),
  master: volume,
  fade: z.number().min(0).max(30),
});

export type Scene = { id: string; name: string; tracks: MixTrack[] };
export type SavedMusic = { scenes: Scene[]; master: number; fade: number };

const starter = (id: keyof typeof es.music.starters, tracks: [LoopKey, number][]): Scene => ({
  id,
  name: es.music.starters[id],
  tracks: tracks.map(([key, level]) => ({ ...builtTrack(key), volume: level })),
});
/** Con qué arranca quien entra por primera vez: escenas que ya suenan, sin elegir ninguna carpeta. */
export const freshMusic = (): SavedMusic => ({
  scenes: [
    starter("inn", [
      ["tavern", 0.7],
      ["campfire", 0.5],
      ["rain", 0.25],
    ]),
    starter("ambush", [
      ["march", 0.85],
      ["wind", 0.3],
    ]),
    starter("depths", [
      ["mystery", 0.6],
      ["cave", 0.6],
    ]),
    starter("travel", [
      ["road", 0.65],
      ["wind", 0.2],
    ]),
  ],
  master: 0.8,
  fade: 3,
});

export const musicScope = (userId: string, worldSlug: string) => `${userId}:${worldSlug}`;
const keyOf = (scope: string) => `wiki.music.v1:${scope}`;

export function loadMusic(storage: Pick<Storage, "getItem"> | null, scope: string): SavedMusic {
  try {
    const parsed = saved.safeParse(JSON.parse(storage?.getItem(keyOf(scope)) ?? ""));
    return parsed.success ? parsed.data : freshMusic();
  } catch {
    return freshMusic();
  }
}
/** false si no se pudo guardar: hay que avisar, porque es la única copia. */
export function saveMusic(
  storage: Pick<Storage, "setItem"> | null,
  scope: string,
  music: SavedMusic,
): boolean {
  try {
    if (!storage) return false;
    storage.setItem(keyOf(scope), JSON.stringify(music));
    return true;
  } catch {
    return false;
  }
}

/** ¿La mezcla de ahora es distinta de la escena guardada? */
export const sceneChanged = (scene: Scene, mix: MixTrack[]) =>
  scene.tracks.length !== mix.length ||
  scene.tracks.some((one) => mix.find(({ id }) => id === one.id)?.volume !== one.volume);
