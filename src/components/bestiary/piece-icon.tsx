import type { CSSProperties, ReactNode } from "react";
import type { IconComponent } from "@/components/icons/icon";
import { ArrowCircleRightIcon } from "@/components/icons/arrow-circle-right";
import { ArrowFatUpIcon } from "@/components/icons/arrow-fat-up";
import { ArrowUpRightIcon } from "@/components/icons/arrow-up-right";
import { ArrowsInIcon } from "@/components/icons/arrows-in";
import { ArrowsOutIcon } from "@/components/icons/arrows-out";
import { AxeIcon } from "@/components/icons/axe";
import { BandaidsIcon } from "@/components/icons/bandaids";
import { BarbellIcon } from "@/components/icons/barbell";
import { BirdIcon } from "@/components/icons/bird";
import { BoneIcon } from "@/components/icons/bone";
import { BrainIcon } from "@/components/icons/brain";
import { BugIcon } from "@/components/icons/bug";
import { CrosshairIcon } from "@/components/icons/crosshair";
import { CrownSimpleIcon } from "@/components/icons/crown-simple";
import { DetectiveIcon } from "@/components/icons/detective";
import { DiamondIcon } from "@/components/icons/diamond";
import { DogIcon } from "@/components/icons/dog";
import { DropIcon } from "@/components/icons/drop";
import { DropHalfBottomIcon } from "@/components/icons/drop-half-bottom";
import { EyeSlashIcon } from "@/components/icons/eye-slash";
import { FireIcon } from "@/components/icons/fire";
import { FirstAidIcon } from "@/components/icons/first-aid";
import { FlameIcon } from "@/components/icons/flame";
import { FolderSimpleIcon } from "@/components/icons/folder-simple";
import { FootprintsIcon } from "@/components/icons/footprints";
import { GhostIcon } from "@/components/icons/ghost";
import { HandFistIcon } from "@/components/icons/hand-fist";
import { HandGrabbingIcon } from "@/components/icons/hand-grabbing";
import { HeartIcon } from "@/components/icons/heart";
import { HeartHalfIcon } from "@/components/icons/heart-half";
import { HeartbeatIcon } from "@/components/icons/heartbeat";
import { KnifeIcon } from "@/components/icons/knife";
import { LightningIcon } from "@/components/icons/lightning";
import { MagicWandIcon } from "@/components/icons/magic-wand";
import { MedalIcon } from "@/components/icons/medal";
import { MegaphoneIcon } from "@/components/icons/megaphone";
import { MoonIcon } from "@/components/icons/moon";
import { MoonStarsIcon } from "@/components/icons/moon-stars";
import { MountainsIcon } from "@/components/icons/mountains";
import { NutIcon } from "@/components/icons/nut";
import { PawPrintIcon } from "@/components/icons/paw-print";
import { PersonIcon } from "@/components/icons/person";
import { ShieldIcon } from "@/components/icons/shield";
import { ShieldChevronIcon } from "@/components/icons/shield-chevron";
import { ShieldStarIcon } from "@/components/icons/shield-star";
import { SkullIcon } from "@/components/icons/skull";
import { SlidersHorizontalIcon } from "@/components/icons/sliders-horizontal";
import { SmileyAngryIcon } from "@/components/icons/smiley-angry";
import { SnowflakeIcon } from "@/components/icons/snowflake";
import { SparkleIcon } from "@/components/icons/sparkle";
import { SpeakerHighIcon } from "@/components/icons/speaker-high";
import { SwordIcon } from "@/components/icons/sword";
import { TShirtIcon } from "@/components/icons/t-shirt";
import { TagIcon } from "@/components/icons/tag";
import { TargetIcon } from "@/components/icons/target";
import { TrendDownIcon } from "@/components/icons/trend-down";
import { WallIcon } from "@/components/icons/wall";
import { WaveSineIcon } from "@/components/icons/wave-sine";
import { WindIcon } from "@/components/icons/wind";
import { byId } from "@/lib/bestiary/calc";
import type { BeastStat, Library, Piece, PieceKind } from "@/lib/bestiary/types";

// El dibujo de cada pieza: el suyo si tiene, si no el de su tipo o el de su clase. Y la tapa de una especie: su imagen
// (siempre la miniatura) o el ícono sobre el color de su tipo.

const ICONS: Record<string, IconComponent> = {
  "arrow-circle-right": ArrowCircleRightIcon,
  "arrow-fat-up": ArrowFatUpIcon,
  "arrows-in": ArrowsInIcon,
  "arrows-out": ArrowsOutIcon,
  axe: AxeIcon,
  bandaids: BandaidsIcon,
  bird: BirdIcon,
  bone: BoneIcon,
  brain: BrainIcon,
  bug: BugIcon,
  "crown-simple": CrownSimpleIcon,
  detective: DetectiveIcon,
  dog: DogIcon,
  "drop-half-bottom": DropHalfBottomIcon,
  "eye-slash": EyeSlashIcon,
  fire: FireIcon,
  "first-aid": FirstAidIcon,
  flame: FlameIcon,
  footprints: FootprintsIcon,
  ghost: GhostIcon,
  "hand-fist": HandFistIcon,
  "hand-grabbing": HandGrabbingIcon,
  "heart-half": HeartHalfIcon,
  heartbeat: HeartbeatIcon,
  knife: KnifeIcon,
  lightning: LightningIcon,
  "magic-wand": MagicWandIcon,
  medal: MedalIcon,
  megaphone: MegaphoneIcon,
  moon: MoonIcon,
  "moon-stars": MoonStarsIcon,
  mountains: MountainsIcon,
  nut: NutIcon,
  "paw-print": PawPrintIcon,
  person: PersonIcon,
  shield: ShieldIcon,
  "shield-chevron": ShieldChevronIcon,
  "shield-star": ShieldStarIcon,
  skull: SkullIcon,
  "smiley-angry": SmileyAngryIcon,
  snowflake: SnowflakeIcon,
  "speaker-high": SpeakerHighIcon,
  sword: SwordIcon,
  "t-shirt": TShirtIcon,
  tag: TagIcon,
  target: TargetIcon,
  "trend-down": TrendDownIcon,
  wall: WallIcon,
  "wave-sine": WaveSineIcon,
  wind: WindIcon,
};
/** Los nombres que se pueden guardar (los comprueba la prueba de la base de fábrica). */
export const PIECE_ICON_NAMES = Object.keys(ICONS);

export const KIND_PIECE_ICONS: Record<PieceKind, IconComponent> = {
  species: PawPrintIcon,
  modifier: SlidersHorizontalIcon,
  gear: SwordIcon,
  material: DiamondIcon,
  ability: SparkleIcon,
  type: TagIcon,
  group: FolderSimpleIcon,
};

export const STAT_ICONS: Record<BeastStat, IconComponent> = {
  hp: HeartIcon,
  mana: DropIcon,
  v: WindIcon,
  precision: CrosshairIcon,
  f: BarbellIcon,
  dmg: SwordIcon,
  dmgD: ArrowUpRightIcon,
  dmgM: MagicWandIcon,
};

export function PieceIcon({
  name,
  kind,
  size = 18,
  className,
}: {
  name: string | null | undefined;
  kind: PieceKind;
  size?: number;
  className?: string;
}) {
  const Icon = (name && ICONS[name]) || KIND_PIECE_ICONS[kind];
  return <Icon size={size} className={className} />;
}

export const iconOf = (piece: Piece): string | null => ("icon" in piece ? piece.icon : null);

/** Los ocho colores de los tipos: salen del tema, así sirven en cualquiera. */
const TONES = [
  "var(--wiki-success)",
  "var(--vis-private)",
  "var(--res-mp)",
  "var(--wiki-warning)",
  "var(--wiki-danger)",
  "color-mix(in srgb, var(--res-mp) 45%, var(--wiki-success))",
  "color-mix(in srgb, var(--vis-private) 50%, var(--wiki-danger))",
  "var(--wiki-text-muted)",
];
export const toneStyle = (tone: number) =>
  ({ "--tone": TONES[tone - 1] ?? TONES[7] }) as CSSProperties;

export function CoverView({
  image,
  icon,
  tone,
  iconSize = 60,
  className = "",
  children,
}: {
  /** La dirección de la miniatura. */
  image: string | null;
  icon: string | null;
  tone: number;
  iconSize?: number;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <span
      aria-hidden
      style={toneStyle(tone)}
      className={`relative grid place-items-center overflow-hidden bg-[color-mix(in_srgb,var(--tone)_20%,var(--wiki-canvas))] text-(--tone) ${className}`}
    >
      {image ? (
        // La ruta estable ya da la miniatura en WebP: next/image no suma nada
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={image}
          alt=""
          loading="lazy"
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <PieceIcon name={icon} kind="species" size={iconSize} />
      )}
      {children}
    </span>
  );
}

export const thumbUrl = (worldSlug: string, assetId: string | null) =>
  assetId ? `/w/${worldSlug}/imagen/${assetId}?t=thumb` : null;

/** La tapa de una especie (o el signo de la que falta). */
export function Cover({
  lib,
  worldSlug,
  species,
  ...rest
}: {
  lib: Library;
  worldSlug: string;
  species: Piece<"species"> | null | undefined;
  iconSize?: number;
  className?: string;
  children?: ReactNode;
}) {
  const type = byId(lib.type, species?.typeId);
  return (
    <CoverView
      image={thumbUrl(worldSlug, species?.image ?? null)}
      icon={species?.icon ?? type?.icon ?? null}
      tone={type?.tone ?? 8}
      {...rest}
    />
  );
}
