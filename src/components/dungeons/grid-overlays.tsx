import type { Rect, Room } from "@/lib/dungeons/types";

// Lo que el plano dibuja encima de las salas mientras se edita: el contorno de la sala elegida, el rectángulo
// fantasma de un gesto en curso y la manija para cambiarle el tamaño. Puras, con colores del tema.

export function SelectionOutline({ room, cell }: { room: Room; cell: number }) {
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

export function GhostRect({ rect, valid, cell }: { rect: Rect; valid: boolean; cell: number }) {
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

export function ResizeHandle({ room, cell }: { room: Room; cell: number }) {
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
