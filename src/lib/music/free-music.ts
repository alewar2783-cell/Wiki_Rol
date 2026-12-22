import { z } from "zod";
import { fold } from "@/lib/panels/sort";
import type { Track } from "./tracks";

// La música libre: el catálogo de Incompetech (Kevin MacLeod, CC BY 4.0), copiado con scripts/musica/generar.mjs.
// Los audios suenan desde su sitio. La licencia pide citar al autor: el crédito va en la lista y en lo que suena.

const AUDIO_ROOT = "https://incompetech.com/music/royalty-free/mp3-royaltyfree/";
export const CATALOG_URL = "/musica/incompetech.json";
export const FREE_CREDIT = { author: "Kevin MacLeod", site: "https://incompetech.com" };

export type FreeSong = { file: string; title: string; seconds: number; text: string };

const rows = z.array(z.tuple([z.string(), z.string(), z.number(), z.string(), z.string()]));

export const parseCatalog = (raw: unknown): FreeSong[] =>
  rows.parse(raw).map(([title, file, seconds, feel, description]) => ({
    title,
    file,
    seconds,
    text: fold(`${title} | ${feel} | ${description}`),
  }));

export const freeSongUrl = (file: string) => AUDIO_ROOT + encodeURIComponent(file);
export const freeTrack = (song: FreeSong, group: string): Track => ({
  id: `web:${song.file}`,
  name: song.title,
  group,
});

/** Para qué momento de la partida: el catálogo está en inglés, así que cada uno busca sus palabras. */
export const MOMENTS = {
  tavern: /\b(taverns?|medieval|ren faire|minstrel|lute|celtic|folk|jigs?|village|pub)\b/,
  battle:
    /\b(battles?|combat|fights?|war|warrior|aggressive|boss|attack)\b|epic.*action|action.*epic/,
  epic: /\b(epic|heroic|triumphant)\b/,
  mystery: /\b(mysterious|suspenseful|mystery)\b/,
  terror: /\b(horror|scary|eerie|unnerving|creepy|terror)\b/,
  dungeon: /\b(dungeons?|caves?|crypt|catacombs?|tomb|drone|cavern|ossuary)\b/,
  travel: /\b(adventure|journey|travel|traveling|forest|mountains?|sailing|sea|ocean|quest)\b/,
  calm: /\bcalming\b/,
  sad: /\b(somber|sad|sorrow|melancholy|mournful|funeral)\b/,
} as const;
export type Moment = keyof typeof MOMENTS;
export const MOMENT_KEYS = Object.keys(MOMENTS) as Moment[]; // las claves del objeto de arriba

// Lo que más se busca en una partida, en español
const SPANISH: Record<string, string> = {
  bosque: "forest",
  mar: "sea",
  pirata: "pirate",
  piratas: "pirate",
  magia: "magic",
  castillo: "castle",
  rey: "king",
  dragon: "dragon",
  noche: "night",
  muerte: "death",
  fantasma: "ghost",
  espacio: "space",
  oscuro: "dark",
  oscura: "dark",
  piano: "piano",
  tambores: "drum",
  desierto: "desert",
  invierno: "winter",
  nieve: "snow",
  monstruo: "monster",
  guerra: "war",
  viaje: "journey",
  cueva: "cave",
  taberna: "tavern",
  batalla: "battle",
  terror: "horror",
  misterio: "myster",
  triste: "somber",
  calma: "calming",
  epico: "epic",
  epica: "epic",
};

export function searchSongs(songs: FreeSong[], query: string, moment: Moment | null): FreeSong[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return songs.filter(
    (song) =>
      (!moment || MOMENTS[moment].test(song.text)) &&
      words.every((word) => {
        const english = Object.hasOwn(SPANISH, word) ? SPANISH[word] : undefined;
        return song.text.includes(word) || (!!english && song.text.includes(english));
      }),
  );
}
