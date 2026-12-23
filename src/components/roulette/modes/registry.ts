import { CardsIcon } from "@/components/icons/cards";
import { CherriesIcon } from "@/components/icons/cherries";
import type { IconComponent } from "@/components/icons/icon";
import { PokerChipIcon } from "@/components/icons/poker-chip";
import { SpinnerBallIcon } from "@/components/icons/spinner-ball";
import { TriangleIcon } from "@/components/icons/triangle";
import { esRoulette } from "@/i18n/roulette";
import type { ComponentType } from "react";
import { DraftMode } from "./draft-mode";
import { OrbMode } from "./orb-mode";
import { PlinkoMode } from "./plinko-mode";
import { SlotsMode } from "./slots-mode";
import type { ModeProps } from "./types";
import { WheelMode } from "./wheel-mode";

export type VisualMode = {
  id: string;
  label: string;
  icon: IconComponent;
  Component: ComponentType<ModeProps>;
};

/** Modos visuales disponibles. Para añadir uno: un componente que cumpla ModeProps y una línea aquí. */
export const MODES: readonly VisualMode[] = [
  { id: "wheel", label: esRoulette.modes.wheel, icon: SpinnerBallIcon, Component: WheelMode },
  { id: "orb", label: esRoulette.modes.orb, icon: PokerChipIcon, Component: OrbMode },
  { id: "draft", label: esRoulette.modes.draft, icon: CardsIcon, Component: DraftMode },
  { id: "slots", label: esRoulette.modes.slots, icon: CherriesIcon, Component: SlotsMode },
  { id: "plinko", label: esRoulette.modes.plinko, icon: TriangleIcon, Component: PlinkoMode },
];

export function findMode(id: string): VisualMode {
  // MODES nunca está vacío: el primero es el modo por defecto.
  return MODES.find((mode) => mode.id === id) ?? (MODES[0] as VisualMode);
}
