import {
  Anchor,
  Beer,
  Building2,
  Castle,
  Church,
  CircleQuestionMark,
  FileText,
  Flag,
  Flame,
  Gem,
  House,
  Landmark,
  MapPin as MapPinIcon,
  Mountain,
  Pickaxe,
  Ship,
  Signpost,
  Skull,
  Star,
  Swords,
  Tent,
  Trees,
  Waves,
  type LucideIcon,
} from "lucide-react";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import type { PinIconKey } from "@/lib/maps/pins";

// Los íconos de los pines. Un pin es HTML crudo dentro de un `divIcon` de Leaflet, así que cada
// ícono de Lucide se pasa a texto (SVG) una sola vez y se guarda.

const ICONS: Record<PinIconKey, LucideIcon> = {
  pin: MapPinIcon,
  castle: Castle,
  city: Building2,
  temple: Church,
  camp: Tent,
  mountain: Mountain,
  forest: Trees,
  ship: Ship,
  port: Anchor,
  danger: Skull,
  battle: Swords,
  flag: Flag,
  house: House,
  tavern: Beer,
  treasure: Gem,
  fire: Flame,
  water: Waves,
  mine: Pickaxe,
  crossroads: Signpost,
  landmark: Landmark,
  star: Star,
  question: CircleQuestionMark,
  // «page» usa el emoji de la página destino; este es el de reserva si la página no trae uno
  page: FileText,
};

const cache = new Map<PinIconKey, string>();

/** El ícono de la clave como SVG de texto, listo para el HTML de un pin. */
export function pinIconSvg(key: PinIconKey): string {
  let svg = cache.get(key);
  if (svg === undefined) {
    svg = renderToStaticMarkup(createElement(ICONS[key], { size: 16, strokeWidth: 2.25 }));
    cache.set(key, svg);
  }
  return svg;
}

/** Para las listas de elección (el editor de pines): el componente de cada clave. */
export const pinIconComponent = (key: PinIconKey): LucideIcon => ICONS[key];
