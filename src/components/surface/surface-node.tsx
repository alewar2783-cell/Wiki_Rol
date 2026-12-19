"use client";

import { memo, type ReactNode } from "react";
import { es } from "@/i18n/es";
import type { SurfaceNode } from "@/lib/surface/types";

export type NodeState = { selected: boolean; connecting: boolean; readOnly: boolean };

type Props<N extends SurfaceNode> = NodeState & {
  node: N;
  x: number;
  y: number;
  linkable: boolean;
  renderNode: (node: N, state: NodeState) => ReactNode;
  measure: (element: HTMLElement | null) => void | (() => void);
};

function Node<N extends SurfaceNode>({
  node,
  x,
  y,
  linkable,
  renderNode,
  measure,
  ...state
}: Props<N>) {
  return (
    <div
      ref={measure}
      data-node={node.id}
      tabIndex={0}
      role="group"
      aria-label={state.selected ? `${node.title}, ${es.surface.selected(1)}` : node.title}
      style={{ left: x, top: y }}
      className={`group absolute w-max cursor-pointer rounded outline-offset-2 select-none ${
        state.selected || state.connecting ? "outline-wiki-accent outline-2" : ""
      }`}
    >
      {renderNode(node, state)}
      {linkable ? (
        <span
          data-handle
          aria-hidden
          title={es.surface.connectHandle}
          className={`border-wiki-accent bg-wiki-panel absolute top-1/2 -right-2.5 h-5 w-5 -translate-y-1/2 cursor-crosshair rounded-full border-2 group-hover:opacity-100 group-focus-within:opacity-100 ${
            state.selected ? "opacity-100" : "opacity-0"
          }`}
        />
      ) : null}
    </div>
  );
}

// Memorizado: al mover el encuadre o una sola tarjeta, las demás no se vuelven a dibujar
export const SurfaceNodeShell = memo(Node) as typeof Node;
