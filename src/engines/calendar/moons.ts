import { mod } from "./convert";
import { type Moon, type PhaseName, phaseNames } from "./types";

/** `value`: cuánto del ciclo pasó, de 0 (nueva) a casi 1; 0,5 es llena. */
export function moonPhase(
  moon: Pick<Moon, "cycleDays" | "offsetDays">,
  day: number,
): { value: number; name: PhaseName } {
  const value = mod(day - moon.offsetDays, moon.cycleDays) / moon.cycleDays;
  const index = Math.floor(value * phaseNames.length + 0.5) % phaseNames.length;
  return { value, name: phaseNames[index] as PhaseName };
}
