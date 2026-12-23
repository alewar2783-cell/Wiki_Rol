import type { PointerEvent } from "react";
import { esDungeons } from "@/i18n/dungeons";
import { tokenInitials } from "@/lib/dungeons/token-view";
import type { Token } from "@/lib/dungeons/tokens";

// Las fichas de jugadores sobre el plano (modo «Dirigir»): un círculo con las iniciales del personaje y el color
// de su orden en la lista. Pura (se prueba con renderToStaticMarkup). Dos fichas en la misma casilla llegan con un
// corrimiento (`offsets`) para que se vean las dos; la que se arrastra se dibuja donde está el puntero.

const FALLBACK_COLOR = "var(--wiki-text-muted)";

export type TokenLayer = {
  /** Las fichas del piso que se mira, en un orden estable. */
  items: Token[];
  /** El color por participación (las fichas sueltas usan uno neutro). */
  colors: Record<string, string>;
  /** Corrimiento por id de ficha, en fracciones de casilla. */
  offsets: Record<string, { dx: number; dy: number }>;
  /** Dónde está la ficha que se arrastra (píxeles del plano). */
  dragging?: { id: string; x: number; y: number } | null | undefined;
  /** El jugador elegido en el panel: su ficha lleva un aro. */
  selectedParticipationId?: string | null | undefined;
  /** Con manejador las fichas se arrastran; sin él son solo para mirar. */
  onPointerDown?: ((event: PointerEvent<SVGGElement>, token: Token) => void) | undefined;
};

export function TokenMarks({ layer, cell }: { layer: TokenLayer; cell: number }) {
  const r = Math.max(8, cell * 0.36);
  const draggable = layer.onPointerDown !== undefined;
  // La que se arrastra va al final: se dibuja arriba de todas
  const items = [...layer.items].sort(
    (a, b) => Number(a.id === layer.dragging?.id) - Number(b.id === layer.dragging?.id),
  );
  return (
    <g data-token-layer="">
      {items.map((token) => {
        const drag = layer.dragging?.id === token.id ? layer.dragging : null;
        const shift = layer.offsets[token.id] ?? { dx: 0, dy: 0 };
        const cx = drag ? drag.x : (token.col + 0.5 + shift.dx) * cell;
        const cy = drag ? drag.y : (token.row + 0.5 + shift.dy) * cell;
        const color =
          (token.participationId && layer.colors[token.participationId]) || FALLBACK_COLOR;
        const picked =
          token.participationId !== null && token.participationId === layer.selectedParticipationId;
        const name = esDungeons.play.players.tokenName(token.label);
        return (
          <g
            key={token.id}
            data-token=""
            data-token-id={token.id}
            data-token-participation={token.participationId ?? undefined}
            data-token-dragging={drag ? "" : undefined}
            // Arrastrar no tiene teclado: no se finge un botón (sin foco). Se llega igual con el panel (Poner)
            role="img"
            aria-label={name}
            transform={`translate(${cx} ${cy})`}
            pointerEvents={draggable ? undefined : "none"}
            opacity={drag ? 0.85 : undefined}
            onPointerDown={
              layer.onPointerDown ? (event) => layer.onPointerDown?.(event, token) : undefined
            }
            style={
              draggable ? { cursor: drag ? "grabbing" : "grab", touchAction: "none" } : undefined
            }
          >
            {picked && <circle r={r + 3} fill="none" stroke="var(--wiki-accent)" strokeWidth={3} />}
            <circle r={r} fill={color} stroke="var(--wiki-bg)" strokeWidth={2} />
            <text
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={Math.max(8, Math.round(r * 0.9))}
              fontWeight={700}
              fill="var(--wiki-bg)"
              pointerEvents="none"
            >
              {tokenInitials(token.label)}
            </text>
            <title>{name}</title>
          </g>
        );
      })}
    </g>
  );
}
