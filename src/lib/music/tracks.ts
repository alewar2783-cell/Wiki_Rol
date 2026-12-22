import { es } from "@/i18n/es";

// Qué puede sonar y de dónde sale. Una pista se reconoce por su id, que dice el origen:
//   built:rain            un sonido que arma el propio navegador
//   pc:Batalla/Dragón.mp3 un archivo de la carpeta que eligió el GM (nunca se sube)
//   web:Midnight Tale.mp3 un tema de Incompetech, que suena desde su sitio

export type Track = { id: string; name: string; group: string };
export type MixTrack = Track & { volume: number };

export const LOOPS = [
  "tavern",
  "road",
  "march",
  "mystery",
  "rain",
  "campfire",
  "wind",
  "waves",
  "cave",
] as const;
export type LoopKey = (typeof LOOPS)[number];
export const EFFECTS = [
  "thunder",
  "swords",
  "bell",
  "door",
  "roar",
  "dice",
  "heartbeat",
  "spell",
] as const;
export type EffectKey = (typeof EFFECTS)[number];

const GROUP: Record<LoopKey, keyof typeof es.music.groups> = {
  tavern: "towns",
  road: "towns",
  march: "battle",
  mystery: "mystery",
  rain: "ambience",
  campfire: "ambience",
  wind: "ambience",
  waves: "ambience",
  cave: "ambience",
};

export const builtTrack = (key: LoopKey): Track => ({
  id: `built:${key}`,
  name: es.music.loops[key],
  group: es.music.groups[GROUP[key]],
});
export const BUILT_TRACKS = LOOPS.map(builtTrack);

export type TrackOrigin =
  { kind: "built"; key: LoopKey } | { kind: "pc"; path: string } | { kind: "web"; file: string };

export function trackOrigin(id: string): TrackOrigin | null {
  const at = id.indexOf(":");
  const rest = id.slice(at + 1);
  if (at < 0 || !rest) return null;
  switch (id.slice(0, at)) {
    case "built": {
      const key = LOOPS.find((one) => one === rest);
      return key ? { kind: "built", key } : null;
    }
    case "pc":
      return { kind: "pc", path: rest };
    case "web":
      return /^[^/\\]+\.mp3$/i.test(rest) ? { kind: "web", file: rest } : null;
    default:
      return null;
  }
}
