import { CrosshairIcon } from "@/components/icons/crosshair";
import { HandFistIcon } from "@/components/icons/hand-fist";
import type { IconComponent } from "@/components/icons/icon";
import { MagicWandIcon } from "@/components/icons/magic-wand";
import { ShieldIcon } from "@/components/icons/shield";
import { ShieldChevronIcon } from "@/components/icons/shield-chevron";
import { SwordIcon } from "@/components/icons/sword";
import { ArrowsLeftRightIcon } from "@/components/icons/arrows-left-right";
import { WindIcon } from "@/components/icons/wind";
import { ATTACK_STATS, type BasicAttackKind, type Defense } from "@/engines/combat/types";
import { esLiveCombat } from "@/i18n/live-combat";

export const ATTACK_ICONS: Record<BasicAttackKind, IconComponent> = {
  melee: SwordIcon,
  unarmed: HandFistIcon,
  ranged: CrosshairIcon,
  magic: MagicWandIcon,
};
export const DEFENSE_ICONS: Record<Defense, IconComponent> = {
  dodge: WindIcon,
  block: ShieldIcon,
  deflect: ArrowsLeftRightIcon,
  counter: ShieldChevronIcon,
};
export const speedLabel = (kind: BasicAttackKind) =>
  ATTACK_STATS[kind].speed === "precision" ? esLiveCombat.precision : esLiveCombat.speed;
