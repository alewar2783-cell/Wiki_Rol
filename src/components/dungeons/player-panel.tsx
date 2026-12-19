import { UsersThreeIcon } from "@/components/icons/users-three";
import { es } from "@/i18n/es";
import type { PlayerDungeon, PlayerPin, PlayerRoom } from "@/lib/dungeons/player-types";
import { PIN_KIND_ICONS, ROOM_TYPE_ICONS } from "./pin-icons";
import {
  loosePins,
  pinKindOf,
  pinsInRoom,
  roomFlags,
  sortRoomsForPanel,
  visibleFlags,
} from "./player-calc";

// El panel de la vista de jugadores: las salas reveladas con su texto para leer en voz alta (la del grupo, primero)
// y lo que se ve en cada una. Pura y sin estado. Los textos del GM van siempre como texto de React (escapados),
// nunca como HTML, y con `whitespace-pre-wrap` para respetar los saltos de línea.

type Props = {
  data: PlayerDungeon;
  /** Variante chica para la pantalla completa (más compacta y con menos aire). */
  compact?: boolean;
};

export function PlayerPanelView({ data, compact = false }: Props) {
  const { cols, rows } = data;
  const flags = visibleFlags(data.visible, cols, rows);
  const isVisible = (pin: PlayerPin) =>
    pin.x !== null && pin.y !== null && flags[pin.y * cols + pin.x] === true;
  // Una sala sin ninguna casilla visible no se lista (ni su texto), traiga lo que traiga
  const rooms = sortRoomsForPanel(
    data.rooms.filter((room) => roomFlags(room, flags, cols, rows).some(Boolean)),
    data.partyRoomId,
  );
  const loose = loosePins(data.pins);
  const text = compact ? "text-sm" : "text-base";

  return (
    <section
      aria-label={es.dungeons.player.panelTitle}
      data-compact={compact ? "true" : undefined}
      className={`flex flex-col ${compact ? "gap-2" : "gap-4"} ${text}`}
    >
      <h2 className={`font-bold ${compact ? "text-base" : "text-lg"}`}>
        {es.dungeons.player.panelTitle}
      </h2>
      {rooms.length === 0 && <p className="text-wiki-muted">{es.dungeons.player.nothingYet}</p>}
      {rooms.map((room) => (
        <RoomEntry
          key={room.id}
          room={room}
          party={room.id === data.partyRoomId}
          pins={pinsInRoom(room, data.pins).filter(isVisible)}
          compact={compact}
        />
      ))}
      {loose.length > 0 && (
        <section className="flex flex-col gap-1">
          <h3 className="text-wiki-muted text-sm font-bold">{es.dungeons.player.loosePins}</h3>
          <PinList pins={loose} />
        </section>
      )}
    </section>
  );
}

function RoomEntry({
  room,
  party,
  pins,
  compact,
}: {
  room: PlayerRoom;
  party: boolean;
  pins: PlayerPin[];
  compact: boolean;
}) {
  const TypeIcon = ROOM_TYPE_ICONS[room.roomType];
  return (
    <article
      data-panel-room={room.id}
      data-panel-party={party ? room.id : undefined}
      className={`rounded-wiki bg-wiki-panel flex flex-col gap-2 border ${
        compact ? "p-2" : "p-3"
      } ${party ? "border-wiki-accent border-2" : "border-wiki-border"}`}
    >
      <header className="flex flex-col gap-1">
        <h3 className="flex items-center gap-2 font-bold break-words">
          <TypeIcon size={16} className="shrink-0" aria-hidden />
          <span>{room.name || es.dungeons.defaultRoomName}</span>
        </h3>
        <p className="text-wiki-muted text-xs">
          {es.dungeons.roomTypes[room.roomType]} · {es.dungeons.lights[room.light]}
        </p>
        {party && (
          <p className="text-wiki-accent flex items-center gap-1 text-sm font-bold">
            <UsersThreeIcon size={14} aria-hidden /> {es.dungeons.player.partyHere}
          </p>
        )}
      </header>
      {room.readAloud.trim() === "" ? (
        <p className="text-wiki-muted text-sm">{es.dungeons.player.noReadAloud}</p>
      ) : (
        <div className="flex flex-col gap-1">
          <p className="text-wiki-muted text-xs font-bold">{es.dungeons.player.readAloud}</p>
          <p className="break-words whitespace-pre-wrap">{room.readAloud}</p>
        </div>
      )}
      {pins.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="text-wiki-muted text-xs font-bold">{es.dungeons.player.roomPins}</p>
          <PinList pins={pins} />
        </div>
      )}
    </article>
  );
}

function PinList({ pins }: { pins: readonly PlayerPin[] }) {
  return (
    <ul className="flex flex-col gap-1">
      {pins.map((pin) => {
        const kind = pinKindOf(pin.pinType);
        const Icon = PIN_KIND_ICONS[kind];
        return (
          <li
            key={pin.id}
            data-panel-pin={pin.id}
            className={`flex items-center gap-2 break-words ${
              pin.resolved ? "text-wiki-muted line-through" : ""
            }`}
          >
            <Icon size={14} className="shrink-0" aria-hidden />
            <span>
              {pin.label || es.dungeons.pinKinds[kind]}
              {pin.quantity !== null && ` ${es.dungeons.player.quantity(pin.quantity)}`}
              {pin.resolved && ` (${es.dungeons.player.resolved})`}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
