import type { IconComponent } from "@/components/icons/icon";
import { BackpackIcon } from "@/components/icons/backpack";
import { BookOpenTextIcon } from "@/components/icons/book-open-text";
import { CalendarBlankIcon } from "@/components/icons/calendar-blank";
import { CalendarDotsIcon } from "@/components/icons/calendar-dots";
import { CastleTurretIcon } from "@/components/icons/castle-turret";
import { ChatTeardropTextIcon } from "@/components/icons/chat-teardrop-text";
import { ClipboardTextIcon } from "@/components/icons/clipboard-text";
import { ClockCounterClockwiseIcon } from "@/components/icons/clock-counter-clockwise";
import { DiceFiveIcon } from "@/components/icons/dice-five";
import { FileTextIcon } from "@/components/icons/file-text";
import { FilmSlateIcon } from "@/components/icons/film-slate";
import { FolderIcon } from "@/components/icons/folder";
import { GearSixIcon } from "@/components/icons/gear-six";
import { GiftIcon } from "@/components/icons/gift";
import { GraphIcon } from "@/components/icons/graph";
import { HammerIcon } from "@/components/icons/hammer";
import { IdentificationCardIcon } from "@/components/icons/identification-card";
import { MapTrifoldIcon } from "@/components/icons/map-trifold";
import { MusicNotesIcon } from "@/components/icons/music-notes";
import { NotebookIcon } from "@/components/icons/notebook";
import { PackageIcon } from "@/components/icons/package";
import { PawPrintIcon } from "@/components/icons/paw-print";
import { ScrollIcon } from "@/components/icons/scroll";
import { ShieldChevronIcon } from "@/components/icons/shield-chevron";
import { SparkleIcon } from "@/components/icons/sparkle";
import { SpinnerBallIcon } from "@/components/icons/spinner-ball";
import { SwordIcon } from "@/components/icons/sword";
import { TableIcon } from "@/components/icons/table";
import { TrashIcon } from "@/components/icons/trash";
import { UsersThreeIcon } from "@/components/icons/users-three";
import { PageIconView } from "@/components/pages/page-icon-view";
import type { Card } from "@/lib/panels/cards";
import { hasPageIcon, parsePageIcon } from "@/lib/theme/page-icon";

export const KIND_ICONS: Record<Card["kind"], IconComponent> = {
  home: BookOpenTextIcon,
  wiki: BookOpenTextIcon,
  people: UsersThreeIcon,
  world: MapTrifoldIcon,
  tools: HammerIcon,
  dice: DiceFiveIcon,
  page: FileTextIcon,
  folder: FolderIcon,
  collection: TableIcon,
  sheet: IdentificationCardIcon,
  sheets: ClipboardTextIcon,
  item: BackpackIcon,
  ability: SparkleIcon,
  map: MapTrifoldIcon,
  maps: MapTrifoldIcon,
  dungeon: CastleTurretIcon,
  dungeons: CastleTurretIcon,
  calendar: CalendarBlankIcon,
  calendars: CalendarBlankIcon,
  timeline: CalendarDotsIcon,
  quests: ScrollIcon,
  graph: GraphIcon,
  catalog: PackageIcon,
  journal: NotebookIcon,
  requests: ChatTeardropTextIcon,
  request: ChatTeardropTextIcon,
  session: FilmSlateIcon,
  simulator: SwordIcon,
  combat: ShieldChevronIcon,
  music: MusicNotesIcon,
  chest: GiftIcon,
  roulette: SpinnerBallIcon,
  bestiary: PawPrintIcon,
  settings: GearSixIcon,
  trash: TrashIcon,
  audit: ClockCounterClockwiseIcon,
};

/** La imagen chica de una tarjeta: la suya si tiene, o el ícono de su tipo. */
export function CardThumb({
  card,
  worldSlug,
  size = 28,
}: {
  card: Pick<Card, "kind" | "icon">;
  worldSlug: string;
  size?: number;
}) {
  const Icon = KIND_ICONS[card.kind];
  const image = parsePageIcon(card.icon).kind === "image";
  return (
    <span
      aria-hidden
      className="text-wiki-muted grid shrink-0 place-items-center"
      style={{ width: size, height: size }}
    >
      {hasPageIcon(card.icon) ? (
        <PageIconView
          icon={card.icon}
          worldSlug={worldSlug}
          size={image ? `${size}px` : `${Math.round(size * 0.64)}px`}
        />
      ) : (
        <Icon size={Math.min(20, Math.round(size * 0.64))} />
      )}
    </span>
  );
}
