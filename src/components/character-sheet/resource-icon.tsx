import { DiamondFillIcon } from "@/components/icons/diamond-fill";
import { FlameFillIcon } from "@/components/icons/flame-fill";
import { HeartFillIcon } from "@/components/icons/heart-fill";
import type { IconComponent } from "@/components/icons/icon";
import { LightningFillIcon } from "@/components/icons/lightning-fill";
import { ShieldCheckIcon } from "@/components/icons/shield-check";

// Aparte de sheet-field.tsx: también lo usa la app sin conexión, que no puede cargar los textos de la web.

const RESOURCE_ICONS: readonly [RegExp, IconComponent][] = [
  [/^(vida|hp|pv|salud)/, HeartFillIcon],
  [/^(mana|mp|pm|magia|energia)/, LightningFillIcon],
  [/^(armadura|escudo|defensa)/, ShieldCheckIcon],
  [/^(poder|furia|ira|fuego)/, FlameFillIcon],
];

/** El ícono de una barra, por su nombre. */
export function ResourceIcon({ fieldKey, color }: { fieldKey: string; color: string }) {
  const Icon = RESOURCE_ICONS.find(([name]) => name.test(fieldKey))?.[1] ?? DiamondFillIcon;
  return <Icon size={18} aria-hidden className="shrink-0" style={{ color }} />;
}
