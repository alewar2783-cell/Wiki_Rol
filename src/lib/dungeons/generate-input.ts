export const MIN_GENERATE_ROOMS = 3;
export const MAX_GENERATE_ROOMS = 30;
export const MAX_GENERATE_SEED = 2147483647;

export type ParsedGenerateInput = { ok: true; roomCount: number; seed: number } | { ok: false };

// Solo dígitos: «8.5», «1e3», «12abc» o vacío no valen (no se truncan en silencio)
const asInteger = (text: string): number | null => {
  const trimmed = text.trim();
  if (!/^-?\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isInteger(value) ? value : null;
};

/** Lee los dos campos del generador (texto) y los valida con los mismos rangos que `generateInput`. */
export function parseGenerateInput(roomsText: string, seedText: string): ParsedGenerateInput {
  const roomCount = asInteger(roomsText);
  const seed = asInteger(seedText);
  if (roomCount === null || seed === null) return { ok: false };
  if (roomCount < MIN_GENERATE_ROOMS || roomCount > MAX_GENERATE_ROOMS) return { ok: false };
  if (seed < 0 || seed > MAX_GENERATE_SEED) return { ok: false };
  return { ok: true, roomCount, seed };
}
