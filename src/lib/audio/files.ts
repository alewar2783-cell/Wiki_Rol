// Archivos de audio (AUD-01): qué formatos se aceptan y cuánto pueden pesar (STRUCTURE §6.1).
// Lo usan el navegador (para avisar antes de subir) y el servidor (que no confía en el navegador).

export const AUDIO_MIME_TYPES = [
  "audio/mpeg",
  "audio/ogg",
  "audio/wav",
  "audio/x-wav",
  "audio/mp4",
  "audio/x-m4a",
] as const;
export type AudioMime = (typeof AUDIO_MIME_TYPES)[number];

export const MAX_AUDIO_BYTES = 20 * 1024 * 1024;
export const WARN_AUDIO_BYTES = 10 * 1024 * 1024;

const EXTENSION: Record<AudioMime, "mp3" | "ogg" | "wav" | "m4a"> = {
  "audio/mpeg": "mp3",
  "audio/ogg": "ogg",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
};

// Algunos navegadores usan otros nombres para el mismo formato
const ALIAS: Record<string, AudioMime> = {
  "audio/mp3": "audio/mpeg",
  "audio/wave": "audio/wav",
  "audio/m4a": "audio/x-m4a",
  "application/ogg": "audio/ogg",
};

const BY_EXTENSION: Record<string, AudioMime> = {
  mp3: "audio/mpeg",
  ogg: "audio/ogg",
  oga: "audio/ogg",
  wav: "audio/wav",
  m4a: "audio/mp4",
};

export const audioExtension = (mime: AudioMime) => EXTENSION[mime];

const isAudioMime = (value: string): value is AudioMime =>
  (AUDIO_MIME_TYPES as readonly string[]).includes(value);

/** El tipo del archivo, ya normalizado; si el navegador no lo da, se infiere de la extensión. */
function mimeOf(name: string, type: string): AudioMime | null {
  const lower = type.toLowerCase();
  const candidate = ALIAS[lower] ?? lower;
  if (isAudioMime(candidate)) return candidate;
  // Sin tipo (o uno genérico, como en algunos selectores de Android o Linux): se mira la extensión
  if (lower !== "" && lower !== "application/octet-stream") return null;
  const extension = name.split(".").pop()?.toLowerCase() ?? "";
  return BY_EXTENSION[extension] ?? null;
}

export type AudioCheck =
  { ok: true; mime: AudioMime; warn: boolean } | { ok: false; reason: "type" | "empty" | "tooBig" };

export function checkAudioFile(file: { name: string; type: string; size: number }): AudioCheck {
  const mime = mimeOf(file.name, file.type);
  if (!mime) return { ok: false, reason: "type" };
  if (file.size <= 0) return { ok: false, reason: "empty" };
  if (file.size > MAX_AUDIO_BYTES) return { ok: false, reason: "tooBig" };
  return { ok: true, mime, warn: file.size > WARN_AUDIO_BYTES };
}
