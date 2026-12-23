import { CheckIcon } from "@/components/icons/check";
import { UsersThreeIcon } from "@/components/icons/users-three";
import Link from "next/link";
import type { KeyboardEvent, PointerEvent } from "react";
import { esDungeons } from "@/i18n/dungeons";
import type { Edge } from "@/lib/dungeons/editor";
import type { DoorLook } from "@/lib/dungeons/play-view";
import type { Door, Pin, Room } from "@/lib/dungeons/types";
import { PIN_KIND_ICONS } from "./pin-icons";

// Las marcas sueltas del plano (puertas, pines, borde resaltado y lo que suma el estado de la partida en
// «Dirigir»). Todas puras; los colores salen de los tokens del tema, sin hex fijos.

export const HATCH_PATTERN_ID = "dungeon-hidden-hatch";

const DOOR_COLOR: Record<Door["kind"], string> = {
  normal: "var(--wiki-warning)",
  locked: "var(--wiki-danger)",
  secret: "var(--wiki-text-muted)",
};

export function doorSegment(
  door: Pick<Door, "x" | "y" | "side">,
  cell: number,
  gap: number,
): [number, number, number, number] {
  return door.side === "n"
    ? [door.x * cell + gap, door.y * cell, (door.x + 1) * cell - gap, door.y * cell]
    : [door.x * cell, door.y * cell + gap, door.x * cell, (door.y + 1) * cell - gap];
}

/** Trazo de una puerta según su aspecto en la partida (sin aspecto = el del editor, como siempre). */
function doorStroke(door: Door, look: DoorLook | undefined, cell: number) {
  const width = door.kind === "locked" ? Math.max(6, cell * 0.28) : Math.max(5, cell * 0.2);
  const plain = {
    stroke: DOOR_COLOR[door.kind],
    width,
    dash: door.kind === "secret" ? "4 3" : undefined,
    opacity: undefined as number | undefined,
  };
  if (look === "hidden") return { ...plain, dash: "2 4", opacity: 0.45 };
  if (look === "revealed") return { ...plain, stroke: "var(--wiki-accent)", dash: "4 3" };
  // Abierta: una raya fina y verde, claramente distinta del trazo grueso de la cerrada
  if (look === "open") {
    return {
      ...plain,
      stroke: "var(--wiki-success)",
      width: Math.max(2, cell * 0.08),
      dash: undefined,
    };
  }
  return plain;
}

export function DoorMark({
  door,
  cell,
  selected,
  editing,
  look,
  onActivate,
  onClick,
}: {
  door: Door;
  cell: number;
  selected: boolean;
  editing: boolean;
  /** Aspecto según el estado de la partida (modo Dirigir); sin esto, el del editor. */
  look?: DoorLook | undefined;
  /** Enter o espacio sobre la puerta enfocada (modo edición: el toque lo maneja quien envuelve el plano). */
  onActivate?: ((doorId: string) => void) | undefined;
  /** Dirigir: tocar la puerta. */
  onClick?: ((doorId: string) => void) | undefined;
}) {
  // Un trazo corto y grueso en la mitad del borde (la puerta no ocupa toda la casilla)
  const [x1, y1, x2, y2] = doorSegment(door, cell, cell * 0.2);
  const look_ = doorStroke(door, look, cell);
  const name = esDungeons.doorKinds[door.kind];
  // Zona de toque: todo el borde y bastante más ancha que el trazo, para acertarle con el puntero
  const [hx1, hy1, hx2, hy2] = doorSegment(door, cell, 0);
  const activate = onClick ?? onActivate;
  return (
    <>
      {selected && (
        <line
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          stroke="var(--wiki-accent)"
          strokeWidth={look_.width + 6}
          strokeLinecap="butt"
          pointerEvents="none"
        />
      )}
      <line
        data-door={door.id}
        data-door-selected={selected ? "true" : undefined}
        data-door-state={look}
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke={look_.stroke}
        strokeWidth={look_.width}
        strokeLinecap="butt"
        strokeDasharray={look_.dash}
        opacity={look_.opacity}
        pointerEvents="none"
      >
        <title>{look ? `${name}: ${esDungeons.play.doorLooks[look]}` : name}</title>
      </line>
      {(editing || onClick) && (
        <line
          data-door-hit={door.id}
          x1={hx1}
          y1={hy1}
          x2={hx2}
          y2={hy2}
          stroke="transparent"
          strokeWidth={Math.max(12, cell * 0.6)}
          strokeLinecap="butt"
          pointerEvents="stroke"
          role="button"
          tabIndex={0}
          aria-label={`${esDungeons.doorMenu.title}: ${name}${look ? `, ${esDungeons.play.doorLooks[look]}` : ""}`}
          onClick={onClick ? () => onClick(door.id) : undefined}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              activate?.(door.id);
            }
          }}
          style={{ cursor: "pointer" }}
        />
      )}
    </>
  );
}

export function EdgeHighlight({ edge, cell }: { edge: Edge; cell: number }) {
  const [x1, y1, x2, y2] = doorSegment(edge, cell, 0);
  return (
    <line
      data-door-highlight=""
      x1={x1}
      y1={y1}
      x2={x2}
      y2={y2}
      stroke="var(--wiki-accent)"
      strokeWidth={Math.max(4, cell * 0.2)}
      strokeLinecap="butt"
      opacity={0.8}
      pointerEvents="none"
    />
  );
}

export function PinMark({
  pin,
  cx,
  cy,
  radius,
  onClick,
  editing,
  stairLinks,
  onActivate,
  resolved,
  onPinClick,
}: {
  pin: Pin;
  cx: number;
  cy: number;
  radius: number;
  onClick?: (() => void) | undefined;
  editing: boolean;
  stairLinks: boolean;
  onActivate?: ((pinId: string) => void) | undefined;
  /** Con estado de partida: si el pin está resuelto (atenuado y tachado). `undefined` = sin estado. */
  resolved?: boolean | undefined;
  /** Dirigir: tocar el pin (es un botón que nunca navega). */
  onPinClick?: ((pinId: string) => void) | undefined;
}) {
  const Icon = PIN_KIND_ICONS[pin.kind];
  const size = radius * 1.4;
  const name = pin.label || esDungeons.pinKinds[pin.kind];
  // En edición (y en Dirigir) el pin es un botón, no un enlace: tocarlo nunca navega
  const press = onPinClick ?? onActivate;
  const asButton = editing || onPinClick !== undefined;
  const buttonProps = asButton
    ? {
        "data-pin-hit": pin.id,
        role: "button",
        tabIndex: 0,
        "aria-label": resolved ? `${name} (${esDungeons.play.resolved})` : name,
        // En Dirigir (con herramienta Pin) el pin es un interruptor: presionado = resuelto
        "aria-pressed": onPinClick ? resolved === true : undefined,
        onKeyDown: (event: KeyboardEvent) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            press?.(pin.id);
          }
        },
      }
    : {};
  const mark = (
    <g
      {...buttonProps}
      opacity={resolved ? 0.45 : undefined}
      onClick={onPinClick ? () => onPinClick(pin.id) : onClick}
      style={onClick || asButton ? { cursor: "pointer" } : undefined}
    >
      <circle
        data-pin-id={pin.id}
        data-pin-resolved={resolved === undefined ? undefined : String(resolved)}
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
      {resolved && (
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
      <title>{resolved ? `${name} (${esDungeons.play.resolved})` : name}</title>
    </g>
  );
  if (!asButton && stairLinks && pin.kind === "stairs" && pin.target.kind === "floor") {
    return (
      <Link
        href={`?piso=${pin.target.floorId}`}
        aria-label={esDungeons.stairsTo(pin.target.floorName)}
      >
        {mark}
      </Link>
    );
  }
  return mark;
}

/** La trama de «oculta para jugadores»: rayas finas con el color tenue del tema. */
export function HatchPattern() {
  return (
    <pattern
      id={HATCH_PATTERN_ID}
      width={8}
      height={8}
      patternUnits="userSpaceOnUse"
      patternTransform="rotate(45)"
    >
      <line
        x1={0}
        y1={0}
        x2={0}
        y2={8}
        stroke="var(--wiki-text-muted)"
        strokeWidth={2}
        opacity={0.3}
      />
    </pattern>
  );
}

/** Lo que el estado suma a una sala: trama si está oculta; borde y tinte si está revelada; marca si fue visitada. */
export function RoomStateMarks({
  room,
  cell,
  revealed,
  visited,
  hatchHidden = true,
}: {
  room: Room;
  cell: number;
  revealed: boolean;
  visited: boolean;
  /** Dibuja la trama de la sala oculta. Con la capa de niebla se apaga: la trama sale de las casillas no visibles. */
  hatchHidden?: boolean;
}) {
  const x = room.x * cell;
  const y = room.y * cell;
  const width = room.w * cell;
  const height = room.h * cell;
  // La marca cuelga de la esquina de arriba a la derecha, donde un pin (que va dentro de su casilla) no la tapa
  const r = Math.max(5, cell * 0.2);
  return (
    <>
      {revealed ? (
        <rect
          data-room-outline={room.id}
          x={x + 1}
          y={y + 1}
          width={Math.max(0, width - 2)}
          height={Math.max(0, height - 2)}
          fill="color-mix(in srgb, var(--wiki-success) 12%, transparent)"
          stroke="var(--wiki-success)"
          strokeWidth={2}
          pointerEvents="none"
        />
      ) : hatchHidden ? (
        <rect
          data-room-hidden={room.id}
          x={x}
          y={y}
          width={width}
          height={height}
          fill={`url(#${HATCH_PATTERN_ID})`}
          pointerEvents="none"
        />
      ) : null}
      {visited && (
        <g data-room-visited={room.id} pointerEvents="none">
          <circle cx={x + width - 2} cy={y + 2} r={r} fill="var(--wiki-success)" />
          <CheckIcon
            x={x + width - 2 - r * 0.7}
            y={y + 2 - r * 0.7}
            width={r * 1.4}
            height={r * 1.4}
            color="var(--wiki-bg)"
            aria-hidden
          />
          <title>{esDungeons.play.visited}</title>
        </g>
      )}
    </>
  );
}

/** La ficha del grupo: un círculo con un ícono, centrado en `(cx, cy)`. Con manejador se puede arrastrar. */
export function PartyToken({
  cx,
  cy,
  cell,
  onPointerDown,
}: {
  cx: number;
  cy: number;
  cell: number;
  onPointerDown?: ((event: PointerEvent<SVGGElement>) => void) | undefined;
}) {
  const r = Math.max(8, cell * 0.42);
  const draggable = onPointerDown !== undefined;
  return (
    <g
      data-party-token=""
      data-party-draggable={draggable ? "" : undefined}
      // Arrastrar no tiene teclado: se llega igual con las salas (herramienta Grupo, Enter o espacio)
      role={draggable ? "button" : "img"}
      tabIndex={draggable ? 0 : undefined}
      aria-label={esDungeons.play.partyToken}
      transform={`translate(${cx} ${cy})`}
      pointerEvents={draggable ? undefined : "none"}
      onPointerDown={onPointerDown}
      style={draggable ? { cursor: "grab", touchAction: "none" } : undefined}
    >
      <circle r={r} fill="var(--wiki-accent)" stroke="var(--wiki-bg)" strokeWidth={2} />
      <UsersThreeIcon
        x={-r * 0.6}
        y={-r * 0.6}
        width={r * 1.2}
        height={r * 1.2}
        color="var(--wiki-bg)"
        aria-hidden
      />
      <title>{esDungeons.play.partyToken}</title>
    </g>
  );
}
