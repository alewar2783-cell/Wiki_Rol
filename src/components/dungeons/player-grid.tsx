import { esDungeons } from "@/i18n/dungeons";
import { boundarySegments, flagRuns } from "@/lib/dungeons/fog-view";
import type { PlayerDungeon, PlayerPin, PlayerRoom } from "@/lib/dungeons/player-types";
import type { Door } from "@/lib/dungeons/types";
import { DoorMark, PartyToken } from "./grid-marks";
import { PIN_KIND_ICONS, ROOM_TYPE_ICONS } from "./pin-icons";
import {
  hasVisibleCell,
  partyAnchor,
  pinKindOf,
  roomFlags,
  roomLabelSpot,
  tokenLayerOf,
  visibleFlags,
} from "./player-calc";
import { TokenMarks } from "./token-marks";

// El plano de un piso tal como lo ven los jugadores, todo en SVG y sin estado (se prueba con renderToStaticMarkup).
// Solo dibuja lo que vino en `PlayerDungeon`: el fondo es oscuro (`--wiki-bg`) y lo visible se pinta encima, así
// que lo que el GM no mostró queda en blanco. Los textos del GM van siempre como texto de SVG, nunca como HTML.
// Los colores salen de los tokens del tema, sin hex fijos.

const GRID_PATTERN_ID = "player-grid-cells";

const ROOM_FILL = "color-mix(in srgb, var(--wiki-success) 10%, var(--wiki-panel-bg))";
const PARTY_ROOM_FILL = "color-mix(in srgb, var(--wiki-accent) 24%, var(--wiki-panel-bg))";

type Props = {
  data: PlayerDungeon;
  /** Lado de una casilla en píxeles. */
  cell: number;
};

/** El trazo de un contorno a partir de segmentos en casillas. */
function outlinePath(segments: ReturnType<typeof boundarySegments>, cell: number): string {
  return segments
    .map(([x1, y1, x2, y2]) => `M ${x1 * cell} ${y1 * cell} L ${x2 * cell} ${y2 * cell}`)
    .join(" ");
}

export function PlayerGridView({ data, cell }: Props) {
  const { cols, rows } = data;
  const width = cols * cell;
  const height = rows * cell;
  const flags = visibleFlags(data.visible, cols, rows);
  // Sin ninguna casilla visible no se dibuja nada más que el fondo, traigan lo que traigan los datos
  const anything = hasVisibleCell(data.visible);
  const isVisible = (col: number | null, row: number | null) =>
    col !== null && row !== null && col >= 0 && col < cols && row >= 0 && row < rows
      ? flags[row * cols + col] === true
      : false;
  const floorName = data.floors.find((floor) => floor.id === data.floorId)?.name ?? "";
  const fontSize = Math.max(9, Math.round(cell * 0.38));
  const rooms = anything ? data.rooms : [];
  const partyRoom = rooms.find((room) => room.id === data.partyRoomId) ?? null;
  const partyAt = partyRoom ? partyAnchor(partyRoom, flags, cols, rows) : null;
  const pins = anything
    ? data.pins.filter((pin) => pin.x !== null && pin.y !== null && isVisible(pin.x, pin.y))
    : [];
  const tokens = anything ? data.tokens.filter((token) => isVisible(token.col, token.row)) : [];

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="group"
      aria-label={esDungeons.player.planLabel(data.dungeon.name, floorName)}
      style={{ color: "var(--wiki-text)", display: "block" }}
    >
      <defs>
        {/* El color del suelo con la cuadrícula tenue: solo se usa sobre casillas visibles */}
        <pattern id={GRID_PATTERN_ID} width={cell} height={cell} patternUnits="userSpaceOnUse">
          <rect width={cell} height={cell} fill="var(--wiki-panel-bg)" />
          <path
            d={`M ${cell} 0 V ${cell} H 0`}
            fill="none"
            stroke="var(--wiki-text-muted)"
            strokeWidth={1}
            opacity={0.25}
          />
        </pattern>
      </defs>
      <rect width={width} height={height} fill="var(--wiki-bg)" />

      {anything &&
        flagRuns(flags, cols, rows).map((run) => (
          <rect
            key={`${run.col},${run.row}`}
            data-visible-run={`${run.col},${run.row},${run.len}`}
            x={run.col * cell}
            y={run.row * cell}
            width={run.len * cell}
            height={cell}
            fill={`url(#${GRID_PATTERN_ID})`}
          />
        ))}

      {rooms.map((room) => (
        <RoomShape
          key={room.id}
          room={room}
          flags={flags}
          cols={cols}
          rows={rows}
          cell={cell}
          party={room.id === data.partyRoomId}
        />
      ))}

      {rooms.map((room) => (
        <RoomName
          key={room.id}
          room={room}
          flags={flags}
          cols={cols}
          rows={rows}
          cell={cell}
          fontSize={fontSize}
        />
      ))}

      {anything &&
        data.doors.map((door) => {
          const mark: Door = {
            id: door.id,
            x: door.x,
            y: door.y,
            side: door.side,
            kind: door.kind,
          };
          return (
            <DoorMark
              key={door.id}
              door={mark}
              cell={cell}
              selected={false}
              editing={false}
              look={door.open ? "open" : undefined}
            />
          );
        })}

      {pins.map((pin) => (
        <PlayerPinMark
          key={pin.id}
          pin={pin}
          cx={((pin.x ?? 0) + 0.5) * cell}
          cy={((pin.y ?? 0) + 0.5) * cell}
          radius={cell * 0.32}
        />
      ))}

      {tokens.length > 0 && <TokenMarks layer={tokenLayerOf(tokens, data.floorId)} cell={cell} />}

      {partyAt && (
        <PartyToken cx={(partyAt.col + 0.5) * cell} cy={(partyAt.row + 0.5) * cell} cell={cell} />
      )}
    </svg>
  );
}

/** El relleno y el contorno de una sala, recortados a sus casillas visibles (lo tapado con el pincel no se delata). */
function RoomShape({
  room,
  flags,
  cols,
  rows,
  cell,
  party,
}: {
  room: PlayerRoom;
  flags: readonly boolean[];
  cols: number;
  rows: number;
  cell: number;
  party: boolean;
}) {
  const inside = roomFlags(room, flags, cols, rows);
  const runs = flagRuns(inside, cols, rows);
  if (runs.length === 0) return null;
  const outline = outlinePath(boundarySegments(inside, cols, rows), cell);
  return (
    <g data-room-id={room.id} data-room-party={party ? room.id : undefined} pointerEvents="none">
      {runs.map((run) => (
        <rect
          key={`${run.col},${run.row}`}
          data-room-run={`${run.col},${run.row},${run.len}`}
          x={run.col * cell}
          y={run.row * cell}
          width={run.len * cell}
          height={cell}
          fill={party ? PARTY_ROOM_FILL : ROOM_FILL}
        />
      ))}
      <path
        d={outline}
        fill="none"
        stroke={party ? "var(--wiki-accent)" : "var(--wiki-text)"}
        strokeWidth={party ? 4 : 2}
        strokeLinecap="square"
      />
    </g>
  );
}

/** Ícono del tipo y nombre de la sala en su primera casilla visible, recortados al ancho visible de esa fila. */
function RoomName({
  room,
  flags,
  cols,
  rows,
  cell,
  fontSize,
}: {
  room: PlayerRoom;
  flags: readonly boolean[];
  cols: number;
  rows: number;
  cell: number;
  fontSize: number;
}) {
  const spot = roomLabelSpot(room, flags, cols, rows);
  if (!spot) return null;
  const TypeIcon = ROOM_TYPE_ICONS[room.roomType];
  const pad = 3;
  const w = spot.len * cell;
  const nameLength = w - fontSize - pad * 2;
  return (
    <svg
      x={spot.col * cell}
      y={spot.row * cell}
      width={w}
      height={cell}
      overflow="hidden"
      pointerEvents="none"
    >
      <TypeIcon x={pad} y={pad} width={fontSize} height={fontSize} aria-hidden />
      {nameLength > fontSize && (
        <text
          x={fontSize + pad * 2}
          y={pad + fontSize * 0.82}
          fontSize={fontSize}
          fontWeight={700}
          fill="currentColor"
        >
          {room.name || esDungeons.defaultRoomName}
        </text>
      )}
    </svg>
  );
}

/** Un pin para mirar: el ícono de su tipo; resuelto = atenuado y tachado. Sin notas ni destino (no vienen). */
function PlayerPinMark({
  pin,
  cx,
  cy,
  radius,
}: {
  pin: PlayerPin;
  cx: number;
  cy: number;
  radius: number;
}) {
  const kind = pinKindOf(pin.pinType);
  const Icon = PIN_KIND_ICONS[kind];
  const size = radius * 1.4;
  const name = pin.label || esDungeons.pinKinds[kind];
  const full = pin.quantity !== null ? `${name} ${esDungeons.player.quantity(pin.quantity)}` : name;
  const title = pin.resolved ? `${full} (${esDungeons.player.resolved})` : full;
  return (
    <g opacity={pin.resolved ? 0.45 : undefined} pointerEvents="none">
      <circle
        data-pin-id={pin.id}
        data-pin-resolved={String(pin.resolved)}
        cx={cx}
        cy={cy}
        r={radius}
        fill="var(--wiki-bg)"
        stroke="var(--wiki-text)"
        strokeWidth={1.5}
      />
      <Icon
        x={cx - size / 2}
        y={cy - size / 2}
        width={size}
        height={size}
        color="var(--wiki-text)"
        aria-hidden
      />
      {pin.resolved && (
        <line
          data-pin-strike={pin.id}
          x1={cx - radius}
          y1={cy + radius}
          x2={cx + radius}
          y2={cy - radius}
          stroke="var(--wiki-text)"
          strokeWidth={2}
          strokeLinecap="round"
        />
      )}
      <title>{title}</title>
    </g>
  );
}
