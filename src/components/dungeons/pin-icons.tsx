import {
  ArrowUpDown,
  Bed,
  Box,
  CircleQuestionMark,
  Crown,
  DoorOpen,
  Gem,
  Puzzle,
  Route,
  Skull,
  Square,
  StickyNote,
  TriangleAlert,
  User,
  type LucideIcon,
} from "lucide-react";
import type { PinKind, RoomType } from "@/lib/dungeons/types";

// Íconos de las mazmorras: uno por tipo de pin y uno por tipo de sala.
export const PIN_KIND_ICONS: Record<PinKind, LucideIcon> = {
  enemy: Skull,
  loot: Gem,
  trap: TriangleAlert,
  puzzle: Puzzle,
  npc: User,
  object: Box,
  note: StickyNote,
  stairs: ArrowUpDown,
};

export const ROOM_TYPE_ICONS: Record<RoomType, LucideIcon> = {
  entrance: DoorOpen,
  corridor: Route,
  chamber: Square,
  treasure: Gem,
  boss: Crown,
  rest: Bed,
  other: CircleQuestionMark,
};
