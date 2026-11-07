import { es } from "@/i18n/es";
import type { TempEffect } from "@/lib/sheets/effects";

// La lógica de los efectos temporales, sin React.

export const MAX_TEMP_ROUNDS = 9999;

/** Los que siguen corriendo y los que terminaron (sin rondas o apagados), en el mismo orden. */
export function splitTemps(temps: readonly TempEffect[]): {
  running: TempEffect[];
  finished: TempEffect[];
} {
  return {
    running: temps.filter((temp) => temp.isActive),
    finished: temps.filter((temp) => !temp.isActive),
  };
}

/** El aviso de «Pasó una ronda»: qué terminó y cuántos usos se recuperaron (nada: sin aviso). */
export function advanceNotice(
  expired: readonly string[],
  recovered: number,
  minisEnded: readonly string[] = [],
): string | null {
  const t = es.effects.active;
  const parts = [
    ...(expired.length > 0 ? [t.ended([...expired])] : []),
    ...(recovered > 0 ? [t.recovered(recovered)] : []),
    ...(minisEnded.length > 0 ? [es.minis.ended([...minisEnded])] : []),
  ];
  return parts.length > 0 ? parts.join(" ") : null;
}

/** El aviso de «Descansé»: cuántos efectos se apagaron y cuántos usos se recuperaron. */
export function restNotice(
  ended: number,
  recovered: number,
  minisEnded: readonly string[] = [],
): string | null {
  const t = es.effects.active;
  const parts = [
    ...(ended > 0 ? [t.restEnded(ended)] : []),
    ...(recovered > 0 ? [t.recovered(recovered)] : []),
    ...(minisEnded.length > 0 ? [es.minis.ended([...minisEnded])] : []),
  ];
  return parts.length > 0 ? parts.join(" ") : null;
}

export type NewTempEffect = { name: string; durationKind: "rounds" | "rest"; rounds?: number };

/** Lo escrito en el formulario de un efecto temporal: un nombre (hasta 80) y, por rondas, de 0 a 9.999. */
export function validateTempEffect(input: {
  name: string;
  durationKind: "rounds" | "rest";
  roundsText: string;
}): { ok: true; value: NewTempEffect } | { ok: false; error: string } {
  const t = es.effects.active.form;
  const name = input.name.trim();
  if (name.length < 1 || name.length > 80) return { ok: false, error: t.invalidName };
  if (input.durationKind === "rest") {
    return { ok: true, value: { name, durationKind: "rest" } };
  }
  const text = input.roundsText.trim();
  if (!/^\d{1,4}$/.test(text) || Number(text) > MAX_TEMP_ROUNDS) {
    return { ok: false, error: t.invalidRounds };
  }
  return { ok: true, value: { name, durationKind: "rounds", rounds: Number(text) } };
}
