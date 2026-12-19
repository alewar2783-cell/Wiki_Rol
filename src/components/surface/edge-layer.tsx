"use client";

import { memo } from "react";
import { es } from "@/i18n/es";
import { arrowsFor, edgeShape, pathData } from "@/lib/surface/geometry";
import { edgeText, relationOf, type TemplateId } from "@/lib/surface/templates";
import type { Point, Rect, SurfaceEdge } from "@/lib/surface/types";
import { COLOR_CLASS } from "./controls";

type Props = {
  edges: SurfaceEdge[];
  rects: Map<string, Rect>;
  titles: Map<string, string>;
  template: TemplateId | null;
  selected: string | null;
  readOnly: boolean;
  ghost: { from: string; to: Point } | null;
  onSelect: (id: string) => void;
};

function Edges({ edges, rects, titles, template, selected, readOnly, ghost, onSelect }: Props) {
  const drawn = edges.flatMap((edge) => {
    const a = rects.get(edge.from);
    const b = rects.get(edge.to);
    if (!a || !b) return [];
    const relation = relationOf(template, edge.type);
    const shape = edgeShape(a, b, template !== null);
    const color = COLOR_CLASS[relation?.color ?? edge.color ?? "muted"];
    return [{ edge, shape, color, dashed: relation?.dashed, text: edgeText(edge, template) }];
  });
  const from = ghost ? rects.get(ghost.from) : undefined;

  return (
    <>
      <svg className="absolute top-0 left-0 h-px w-px overflow-visible" aria-hidden>
        {drawn.map(({ edge, shape, color, dashed }) => {
          const d = pathData(shape.points);
          const on = edge.id === selected;
          return (
            <g key={edge.id} className={on ? "text-wiki-accent" : color}>
              <path
                d={d}
                data-edge={edge.id}
                fill="none"
                stroke="transparent"
                strokeWidth={14}
                className="cursor-pointer"
              />
              <path
                d={d}
                fill="none"
                stroke="currentColor"
                strokeWidth={on ? 3 : 1.75}
                strokeDasharray={dashed ? "6 5" : undefined}
                pointerEvents="none"
              />
              {arrowsFor(shape.points, edge.direction ?? "none").map((head) => (
                <path key={head} d={head} fill="currentColor" pointerEvents="none" />
              ))}
            </g>
          );
        })}
        {ghost && from ? (
          <path
            className="text-wiki-accent"
            d={pathData([edgeShape(from, { ...ghost.to, w: 0, h: 0 }).points[0]!, ghost.to])}
            stroke="currentColor"
            strokeWidth={2}
            strokeDasharray="4 4"
            pointerEvents="none"
          />
        ) : null}
      </svg>
      {drawn.map(({ edge, shape, color, text }) => (
        <button
          key={edge.id}
          type="button"
          data-edge={edge.id}
          tabIndex={readOnly ? -1 : 0}
          onClick={() => onSelect(edge.id)}
          aria-label={es.surface.edge(titles.get(edge.from) ?? "", titles.get(edge.to) ?? "", text)}
          style={{ left: shape.mid.x, top: shape.mid.y }}
          className={`bg-wiki-panel absolute -translate-x-1/2 -translate-y-1/2 rounded border whitespace-nowrap ${
            edge.id === selected
              ? "border-wiki-accent text-wiki-accent"
              : `border-wiki-border ${color}`
          } ${text ? "max-w-48 truncate px-1.5 text-xs" : "h-3 w-3"}`}
        >
          {text}
        </button>
      ))}
    </>
  );
}

export const EdgeLayer = memo(Edges);
