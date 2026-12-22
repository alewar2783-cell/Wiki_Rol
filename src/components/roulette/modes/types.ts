import type { Outcome, Rank } from "@/lib/roulette";

/**
 * Contrato de un modo visual. El motor ya decidió el resultado: el modo solo lo representa.
 * - Sin `outcome`: en reposo; al pulsar su disparador llama a `onDraw`.
 * - Con `outcome`: anima hasta mostrarlo y entonces llama a `onRevealed` (una sola vez).
 * El componente se monta de nuevo en cada tirada, así que su estado interno empieza limpio.
 */
export type ModeProps = {
  outcome: Outcome | null;
  /** Rangos que pueden salir en la tirada actual (o en la próxima, en reposo). */
  eligibleRanks: readonly Rank[];
  onDraw: () => void;
  onRevealed: () => void;
  /** Solo lo usan los modos que dan a elegir entre varias candidatas. */
  draft: DraftProps;
};

/**
 * Elección entre candidatas: `onDeal` las sortea (siguen en la bolsa) y llegan en `offer`;
 * `onChoose` confirma una, que es la única que sale de la bolsa.
 */
export type DraftProps = {
  count: number;
  /** Sin esto, la cantidad ya la eligió el GM. */
  onCountChange?: (count: number) => void;
  offer: readonly Outcome[] | null;
  onDeal: () => void;
  onChoose: (option: Outcome) => void;
};

/** Con "reducir movimiento" activado, las animaciones largas se acortan. */
export function motionFactor(): number {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches
    ? 0.15
    : 1;
}
