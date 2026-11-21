import type { KeyboardEvent, PointerEvent } from "react";
import { es } from "@/i18n/es";
import { summarizePins, wallSegments } from "@/lib/dungeons/geometry";
import type { Edge } from "@/lib/dungeons/editor";
import { visibleGrid } from "@/lib/dungeons/fog";
import type { PlayState } from "@/lib/dungeons/play-types";
import { doorLook, partyPlace } from "@/lib/dungeons/play-view";
import type { Danger, Floor, FloorContent, Pin, Rect, Room } from "@/lib/dungeons/types";
import {
  DoorMark,
  EdgeHighlight,
  HatchPattern,
  PartyToken,
  PinMark,
  RoomStateMarks,
} from "./grid-marks";
import { FogLayerView } from "./fog-layer-marks";
import { PIN_KIND_ICONS, ROOM_TYPE_ICONS } from "./pin-icons";

// El plano de un piso, todo en SVG y sin estado (se prueba con renderToStaticMarkup). Los textos del GM van
// siempre como texto de SVG, nunca como HTML. Los colores salen de los tokens del tema, sin hex fijos.

const GRID_PATTERN_ID = "dungeon-grid-cells";

/** Relleno de una sala según su peligro: una mezcla suave del color con el panel, para que el texto se lea. */
const DANGER_FILL: Record<Danger, string> = {
  safe: "var(--wiki-panel-bg)",
  low: "color-mix(in srgb, var(--wiki-success) 22%, var(--wiki-panel-bg))",
  medium: "color-mix(in srgb, var(--wiki-warning) 28%, var(--wiki-panel-bg))",
  high: "color-mix(in srgb, var(--wiki-danger) 30%, var(--wiki-panel-bg))",
  deadly: "color-mix(in srgb, var(--wiki-danger) 50%, var(--wiki-panel-bg))",
};

type Props = {
  floor: Pick<Floor, "cols" | "rows"> & { name?: string };
  content: FloorContent;
  /** Lado de una casilla en píxeles. */
  cell: number;
  selectedRoomId: string | null;
  onRoomClick?: ((roomId: string) => void) | undefined;
  /** Rectángulo fantasma de un gesto en curso (rojo si no se puede soltar ahí). */
  ghost?: { rect: Rect; valid: boolean } | undefined;
  /** Manija de la esquina inferior derecha de la sala elegida, para cambiarle el tamaño (modo edición). */
  resizeHandle?: boolean | undefined;
  /**
   * Modo edición: los pines no navegan (se editan) y pines y puertas se pueden enfocar con el teclado; cada
   * puerta suma una zona de toque más ancha que su trazo. Los clics con el puntero los maneja quien envuelve el plano.
   */
  editing?: boolean | undefined;
  /** Las escaleras enlazan a su piso (`?piso=`). Un plano incrustado en una página lo apaga para no navegar. */
  stairLinks?: boolean | undefined;
  /** Borde de casilla resaltado bajo el puntero con la herramienta Puerta (ya validado por quien lo pasa). */
  edgeHighlight?: Edge | null | undefined;
  /** Puerta cuyo menú está abierto. */
  selectedDoorId?: string | null | undefined;
  /** Enter o espacio sobre un pin enfocado (modo edición). */
  onPinActivate?: ((pinId: string) => void) | undefined;
  /** Enter o espacio sobre una puerta enfocada (modo edición). */
  onDoorActivate?: ((doorId: string) => void) | undefined;
  /**
   * El estado de la partida (modo Dirigir): dibuja salas reveladas u ocultas, visitadas, puertas, pines resueltos
   * y la ficha del grupo. Sin esto el plano se ve como siempre (editor y bloque).
   */
  play?: PlayState | undefined;
  /** Dirigir: tocar una sala la revela u oculta (la sala es un interruptor `aria-pressed`). */
  roomToggle?: boolean | undefined;
  /** Dirigir: tocar una puerta (suma su zona de toque). */
  onDoorClick?: ((doorId: string) => void) | undefined;
  /** Dirigir: tocar un pin (es un botón que nunca navega). */
  onPinClick?: ((pinId: string) => void) | undefined;
  /** Dirigir: la ficha del grupo se puede arrastrar (el manejador recibe el toque sobre la ficha). */
  onPartyPointerDown?: ((event: PointerEvent<SVGGElement>) => void) | undefined;
  /** Dirigir: dónde dibujar la ficha mientras se arrastra (en píxeles del plano), en vez de en su sala. */
  partyAt?: { x: number; y: number } | null | undefined;
  /**
   * Dirigir (con `play`): la niebla pintada del piso. Con esto el rayado «los jugadores no lo ven» sale de las
   * casillas no visibles (`visibleGrid`), no de la sala entera, y el pincel se marca con bordes. `previewRect` es
   * el rectángulo que se está arrastrando. Sin esto el plano se ve como hasta ahora.
   */
  fog?: { cells: string | null; previewRect?: Rect | null | undefined } | undefined;
};

/** Agrupa los pines por sala, en orden de aparición (sin `Map.groupBy`, que Safari/iOS < 17.4 no tiene). */
export function groupPinsByRoom(pins: readonly Pin[]): Map<string, Pin[]> {
  const byRoom = new Map<string, Pin[]>();
  for (const pin of pins) {
    const group = byRoom.get(pin.roomId);
    if (group) group.push(pin);
    else byRoom.set(pin.roomId, [pin]);
  }
  return byRoom;
}

/** El nombre de la sala y, con el estado de la partida, si está revelada u oculta. */
function roomLabel(room: Room, play: PlayState | undefined): string {
  const name = room.name || es.dungeons.defaultRoomName;
  if (!play) return name;
  const state = play.rooms[room.id]?.revealed
    ? es.dungeons.play.roomRevealed
    : es.dungeons.play.roomHidden;
  return `${name}, ${state}`;
}

export function DungeonGridView({
  floor,
  content,
  cell,
  selectedRoomId,
  onRoomClick,
  ghost,
  resizeHandle,
  editing,
  stairLinks = true,
  edgeHighlight,
  selectedDoorId,
  onPinActivate,
  onDoorActivate,
  play,
  roomToggle,
  onDoorClick,
  onPinClick,
  onPartyPointerDown,
  partyAt,
  fog,
}: Props) {
  const { rooms, doors, pins } = content;
  const fontSize = Math.max(9, Math.round(cell * 0.38));
  const walls = wallSegments(rooms);
  const roomById = new Map(rooms.map((room) => [room.id, room]));
  const pinsByRoom = groupPinsByRoom(pins);
  const width = floor.cols * cell;
  const height = floor.rows * cell;
  const place = play ? partyPlace(rooms, play.party) : null;
  const visible =
    play && fog ? visibleGrid(fog.cells, rooms, play.rooms, floor.cols, floor.rows) : null;
  const partyCenter = partyAt
    ? partyAt
    : place?.kind === "here"
      ? { x: (place.room.x + place.room.w / 2) * cell, y: (place.room.y + place.room.h / 2) * cell }
      : null;

  const keyHandler = (roomId: string) => (event: KeyboardEvent) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onRoomClick?.(roomId);
    }
  };

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="group"
      aria-label={es.dungeons.gridLabel(floor.name ?? "")}
      style={{ color: "var(--wiki-text)", display: "block" }}
    >
      <defs>
        <pattern id={GRID_PATTERN_ID} width={cell} height={cell} patternUnits="userSpaceOnUse">
          <path
            d={`M ${cell} 0 V ${cell} H 0`}
            fill="none"
            stroke="var(--wiki-text-muted)"
            strokeWidth={1}
            opacity={0.25}
          />
        </pattern>
        {play && <HatchPattern />}
      </defs>
      <rect width={width} height={height} fill="var(--wiki-bg)" />
      <rect width={width} height={height} fill={`url(#${GRID_PATTERN_ID})`} />

      {rooms.map((room) => (
        <rect
          key={room.id}
          data-room-id={room.id}
          data-selected={room.id === selectedRoomId ? "true" : undefined}
          data-room-revealed={play ? String(play.rooms[room.id]?.revealed === true) : undefined}
          x={room.x * cell}
          y={room.y * cell}
          width={room.w * cell}
          height={room.h * cell}
          fill={DANGER_FILL[room.danger]}
          onClick={onRoomClick ? () => onRoomClick(room.id) : undefined}
          onKeyDown={onRoomClick ? keyHandler(room.id) : undefined}
          role={onRoomClick ? "button" : undefined}
          tabIndex={onRoomClick ? 0 : undefined}
          aria-label={roomLabel(room, play)}
          aria-pressed={
            play && onRoomClick && roomToggle ? play.rooms[room.id]?.revealed === true : undefined
          }
          style={onRoomClick ? { cursor: "pointer" } : undefined}
        />
      ))}

      {play &&
        rooms.map((room) => (
          <RoomStateMarks
            key={room.id}
            room={room}
            cell={cell}
            revealed={play.rooms[room.id]?.revealed === true}
            visited={play.rooms[room.id]?.visited === true}
            hatchHidden={!fog}
          />
        ))}

      {visible && fog && (
        <FogLayerView
          cols={floor.cols}
          rows={floor.rows}
          cell={cell}
          cells={fog.cells}
          visible={visible}
          previewRect={fog.previewRect}
        />
      )}

      {rooms.map((room) => (
        <RoomLabel
          key={room.id}
          room={room}
          pins={pinsByRoom.get(room.id) ?? []}
          cell={cell}
          fontSize={fontSize}
        />
      ))}

      {walls.length > 0 && (
        <path
          d={walls
            .map((s) => `M ${s.x1 * cell} ${s.y1 * cell} L ${s.x2 * cell} ${s.y2 * cell}`)
            .join(" ")}
          fill="none"
          stroke="var(--wiki-text)"
          strokeWidth={2}
          strokeLinecap="square"
          pointerEvents="none"
        />
      )}

      {doors.map((door) => (
        <DoorMark
          key={door.id}
          door={door}
          cell={cell}
          selected={door.id === selectedDoorId}
          editing={editing === true}
          look={play ? doorLook(door.kind, play.doors[door.id]) : undefined}
          onActivate={onDoorActivate}
          onClick={onDoorClick}
        />
      ))}

      {edgeHighlight && <EdgeHighlight edge={edgeHighlight} cell={cell} />}

      {pins.map((pin) => {
        const room = roomById.get(pin.roomId);
        if (!room || pin.dx === null || pin.dy === null) return null;
        return (
          <PinMark
            key={pin.id}
            pin={pin}
            cx={(room.x + pin.dx + 0.5) * cell}
            cy={(room.y + pin.dy + 0.5) * cell}
            radius={cell * 0.32}
            onClick={onRoomClick ? () => onRoomClick(room.id) : undefined}
            editing={editing === true}
            stairLinks={stairLinks}
            onActivate={onPinActivate}
            resolved={play ? play.pins[pin.id]?.resolved === true : undefined}
            onPinClick={onPinClick}
          />
        );
      })}

      {selectedRoomId && roomById.has(selectedRoomId) && (
        <SelectionOutline room={roomById.get(selectedRoomId) as Room} cell={cell} />
      )}

      {resizeHandle && selectedRoomId && roomById.has(selectedRoomId) && (
        <ResizeHandle room={roomById.get(selectedRoomId) as Room} cell={cell} />
      )}

      {partyCenter && (
        <PartyToken
          cx={partyCenter.x}
          cy={partyCenter.y}
          cell={cell}
          onPointerDown={onPartyPointerDown}
        />
      )}

      {ghost && <GhostRect rect={ghost.rect} valid={ghost.valid} cell={cell} />}
    </svg>
  );
}

function SelectionOutline({ room, cell }: { room: Room; cell: number }) {
  return (
    <rect
      x={room.x * cell}
      y={room.y * cell}
      width={room.w * cell}
      height={room.h * cell}
      fill="none"
      stroke="var(--wiki-accent)"
      strokeWidth={3}
      pointerEvents="none"
    />
  );
}

function GhostRect({ rect, valid, cell }: { rect: Rect; valid: boolean; cell: number }) {
  const color = valid ? "var(--wiki-accent)" : "var(--wiki-danger)";
  return (
    <rect
      data-ghost={valid ? "valid" : "invalid"}
      x={rect.x * cell}
      y={rect.y * cell}
      width={rect.w * cell}
      height={rect.h * cell}
      fill={`color-mix(in srgb, ${color} 25%, transparent)`}
      stroke={color}
      strokeWidth={2}
      strokeDasharray="6 4"
      pointerEvents="none"
    />
  );
}

function ResizeHandle({ room, cell }: { room: Room; cell: number }) {
  const size = Math.max(10, Math.round(cell * 0.4));
  return (
    <rect
      data-resize-handle=""
      x={(room.x + room.w) * cell - size}
      y={(room.y + room.h) * cell - size}
      width={size}
      height={size}
      fill="var(--wiki-accent)"
      stroke="var(--wiki-bg)"
      strokeWidth={1}
      style={{ cursor: "nwse-resize" }}
    />
  );
}

/** Ícono del tipo de sala, nombre y resumen de pines, recortados a la sala para que no se desborden. */
function RoomLabel({
  room,
  pins,
  cell,
  fontSize,
}: {
  room: Room;
  pins: Pin[];
  cell: number;
  fontSize: number;
}) {
  const TypeIcon = ROOM_TYPE_ICONS[room.roomType];
  const summary = summarizePins(pins);
  const w = room.w * cell;
  const h = room.h * cell;
  const pad = 3;
  const itemWidth = fontSize * 2.6;
  // En una sala de una sola fila el resumen se alinea a la derecha del nombre; si no, va abajo
  const summaryY = room.h === 1 ? (h - fontSize) / 2 : h - fontSize - pad;
  const summaryX = room.h === 1 ? Math.max(0, w - summary.length * itemWidth - pad) : pad;
  const nameLength = room.h === 1 ? summaryX - fontSize - pad * 2 : w - fontSize - pad * 2;

  return (
    <svg
      x={room.x * cell}
      y={room.y * cell}
      width={w}
      height={h}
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
          {room.name || es.dungeons.defaultRoomName}
        </text>
      )}
      {summary.map((item, index) => {
        const Icon = PIN_KIND_ICONS[item.kind];
        const x = summaryX + index * itemWidth;
        return (
          <g key={item.kind}>
            <Icon x={x} y={summaryY} width={fontSize} height={fontSize} aria-hidden />
            <text
              x={x + fontSize + 2}
              y={summaryY + fontSize * 0.82}
              fontSize={fontSize}
              fill="currentColor"
            >
              {item.total}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
