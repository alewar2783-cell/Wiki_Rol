import type { IconComponent } from "@/components/icons/icon";
import { ArrowsDownUpIcon } from "@/components/icons/arrows-down-up";
import { BedIcon } from "@/components/icons/bed";
import { CrownIcon } from "@/components/icons/crown";
import { CubeIcon } from "@/components/icons/cube";
import { DiamondIcon } from "@/components/icons/diamond";
import { DoorOpenIcon } from "@/components/icons/door-open";
import { NoteIcon } from "@/components/icons/note";
import { PathIcon } from "@/components/icons/path";
import { PuzzlePieceIcon } from "@/components/icons/puzzle-piece";
import { QuestionIcon } from "@/components/icons/question";
import { SkullIcon } from "@/components/icons/skull";
import { SquareIcon } from "@/components/icons/square";
import { UserIcon } from "@/components/icons/user";
import { WarningIcon } from "@/components/icons/warning";
import type { PinKind, RoomType } from "@/lib/dungeons/types";

// Íconos de las mazmorras: uno por tipo de pin y uno por tipo de sala.
export const PIN_KIND_ICONS: Record<PinKind, IconComponent> = {
  enemy: SkullIcon,
  loot: DiamondIcon,
  trap: WarningIcon,
  puzzle: PuzzlePieceIcon,
  npc: UserIcon,
  object: CubeIcon,
  note: NoteIcon,
  stairs: ArrowsDownUpIcon,
};

export const ROOM_TYPE_ICONS: Record<RoomType, IconComponent> = {
  entrance: DoorOpenIcon,
  corridor: PathIcon,
  chamber: SquareIcon,
  treasure: DiamondIcon,
  boss: CrownIcon,
  rest: BedIcon,
  other: QuestionIcon,
};
