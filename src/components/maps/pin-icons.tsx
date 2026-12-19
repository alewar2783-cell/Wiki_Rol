import type { IconComponent } from "@/components/icons/icon";
import { AnchorFillIcon } from "@/components/icons/anchor-fill";
import { BankFillIcon } from "@/components/icons/bank-fill";
import { BeerSteinFillIcon } from "@/components/icons/beer-stein-fill";
import { BoatFillIcon } from "@/components/icons/boat-fill";
import { BuildingsFillIcon } from "@/components/icons/buildings-fill";
import { CastleTurretFillIcon } from "@/components/icons/castle-turret-fill";
import { ChurchFillIcon } from "@/components/icons/church-fill";
import { DiamondFillIcon } from "@/components/icons/diamond-fill";
import { FileTextFillIcon } from "@/components/icons/file-text-fill";
import { FlagFillIcon } from "@/components/icons/flag-fill";
import { FlameFillIcon } from "@/components/icons/flame-fill";
import { HammerFillIcon } from "@/components/icons/hammer-fill";
import { HouseLineFillIcon } from "@/components/icons/house-line-fill";
import { MapPinFillIcon } from "@/components/icons/map-pin-fill";
import { MountainsFillIcon } from "@/components/icons/mountains-fill";
import { QuestionFillIcon } from "@/components/icons/question-fill";
import { SignpostFillIcon } from "@/components/icons/signpost-fill";
import { SkullFillIcon } from "@/components/icons/skull-fill";
import { StarFillIcon } from "@/components/icons/star-fill";
import { SwordFillIcon } from "@/components/icons/sword-fill";
import { TentFillIcon } from "@/components/icons/tent-fill";
import { TreeEvergreenFillIcon } from "@/components/icons/tree-evergreen-fill";
import { WavesFillIcon } from "@/components/icons/waves-fill";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import type { PinIconKey } from "@/lib/maps/pins";

// Los íconos de los pines. Un pin es HTML crudo dentro de un `divIcon` de Leaflet, así que cada
// ícono (Phosphor, versión rellena: se lee mejor a 16 px sobre el color del pin) se pasa a texto (SVG) una sola vez y se guarda.

const ICONS: Record<PinIconKey, IconComponent> = {
  pin: MapPinFillIcon,
  castle: CastleTurretFillIcon,
  city: BuildingsFillIcon,
  temple: ChurchFillIcon,
  camp: TentFillIcon,
  mountain: MountainsFillIcon,
  forest: TreeEvergreenFillIcon,
  ship: BoatFillIcon,
  port: AnchorFillIcon,
  danger: SkullFillIcon,
  battle: SwordFillIcon,
  flag: FlagFillIcon,
  house: HouseLineFillIcon,
  tavern: BeerSteinFillIcon,
  treasure: DiamondFillIcon,
  fire: FlameFillIcon,
  water: WavesFillIcon,
  mine: HammerFillIcon,
  crossroads: SignpostFillIcon,
  landmark: BankFillIcon,
  star: StarFillIcon,
  question: QuestionFillIcon,
  // «page» usa el emoji de la página destino; este es el de reserva si la página no trae uno
  page: FileTextFillIcon,
};

const cache = new Map<PinIconKey, string>();

/** El ícono de la clave como SVG de texto, listo para el HTML de un pin. */
export function pinIconSvg(key: PinIconKey): string {
  let svg = cache.get(key);
  if (svg === undefined) {
    svg = renderToStaticMarkup(createElement(ICONS[key], { size: 16 }));
    cache.set(key, svg);
  }
  return svg;
}

/** Para las listas de elección (el editor de pines): el componente de cada clave. */
export const pinIconComponent = (key: PinIconKey): IconComponent => ICONS[key];
