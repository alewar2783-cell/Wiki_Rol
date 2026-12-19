"use client";

import { ArrowSquareOutIcon } from "@/components/icons/arrow-square-out";
import { TrashIcon } from "@/components/icons/trash";
import { es } from "@/i18n/es";
import { edgeText, type TemplateId } from "@/lib/surface/templates";
import type { EdgeChanges, SurfaceEdge, SurfaceNode } from "@/lib/surface/types";
import { FIELD_CLASS, SurfaceButton } from "./controls";
import { EdgeForm } from "./edge-form";

/** La misma superficie como lista: se puede abrir, quitar, conectar y editar sin ver el dibujo. */
export function SurfaceList({
  nodes,
  edges,
  template,
  onOpen,
  onRemove,
  onConnect,
  onEditEdge,
  onRemoveEdge,
}: {
  nodes: SurfaceNode[];
  edges: SurfaceEdge[];
  template: TemplateId | null;
  onOpen?: (id: string) => void;
  onRemove?: (id: string) => void;
  onConnect?: (from: string, to: string) => void;
  onEditEdge?: (id: string, changes: EdgeChanges) => void;
  onRemoveEdge?: (id: string) => void;
}) {
  const t = es.surface;
  const titles = new Map(nodes.map((n) => [n.id, n.title]));
  const visible = edges.filter((e) => titles.has(e.from) && titles.has(e.to));
  return (
    <div className="absolute inset-0 overflow-auto p-3 pb-24">
      <h3 className="text-wiki-title font-semibold">{t.cards}</h3>
      <ul className="mb-4">
        {nodes.map((node) => (
          <li
            key={node.id}
            className="border-wiki-border flex flex-wrap items-center gap-2 border-b py-2"
          >
            <span className="min-w-0 flex-1 basis-32 break-words">{node.title}</span>
            {onOpen ? (
              <SurfaceButton
                icon={ArrowSquareOutIcon}
                label={`${t.open}: ${node.title}`}
                onClick={() => onOpen(node.id)}
              />
            ) : null}
            {onConnect && nodes.length > 1 ? (
              <select
                aria-label={`${t.connectTo}: ${node.title}`}
                className={`${FIELD_CLASS} w-36`}
                value=""
                onChange={(e) => onConnect(node.id, e.target.value)}
              >
                <option value="" disabled>
                  {t.connectTo}
                </option>
                {nodes
                  .filter((other) => other.id !== node.id)
                  .map((other) => (
                    <option key={other.id} value={other.id}>
                      {other.title}
                    </option>
                  ))}
              </select>
            ) : null}
            {onRemove ? (
              <SurfaceButton
                icon={TrashIcon}
                label={`${t.remove}: ${node.title}`}
                onClick={() => onRemove(node.id)}
              />
            ) : null}
          </li>
        ))}
      </ul>
      <h3 className="text-wiki-title font-semibold">{t.connections}</h3>
      {visible.length === 0 ? <p className="text-wiki-muted text-sm">{t.noConnections}</p> : null}
      <ul>
        {visible.map((edge) => (
          <li key={edge.id} className="border-wiki-border space-y-1 border-b py-2">
            <p className="break-words">
              {t.edge(titles.get(edge.from)!, titles.get(edge.to)!, edgeText(edge, template))}
              {edge.direction && edge.direction !== "none" ? (
                <span className="text-wiki-muted text-sm"> ({t.directions[edge.direction]})</span>
              ) : null}
            </p>
            <EdgeForm
              edge={edge}
              template={template}
              onChange={onEditEdge && ((changes) => onEditEdge(edge.id, changes))}
              onDelete={onRemoveEdge && (() => onRemoveEdge(edge.id))}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
