"use client";

import { AlertTriangle, Eye, FileText, Folder, Lock } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { es } from "@/i18n/es";
import type { TreeNode } from "@/server/queries/pages";

type Props = { nodes: TreeNode[]; worldSlug: string; isGm: boolean };

// Árbol de páginas del panel lateral (TREE-03). Ya llega filtrado por permisos desde el servidor;
// aquí solo se dibuja y se resalta la página abierta.
export function PageTree({ nodes, worldSlug, isGm }: Props) {
  const pathname = usePathname();
  if (nodes.length === 0) {
    return (
      <p className="text-wiki-muted px-2 text-xs">
        {isGm ? es.pages.treeEmpty : es.pages.treeEmptyPlayer}
      </p>
    );
  }
  return <TreeList nodes={nodes} worldSlug={worldSlug} pathname={pathname} depth={0} />;
}

function TreeList({
  nodes,
  worldSlug,
  pathname,
  depth,
}: {
  nodes: TreeNode[];
  worldSlug: string;
  pathname: string;
  depth: number;
}) {
  return (
    <ul>
      {nodes.map((node) => {
        const href = `/w/${worldSlug}/p/${node.id}`;
        const active = pathname === href;
        return (
          <li key={node.id}>
            <Link
              href={href}
              aria-current={active ? "page" : undefined}
              className={`rounded-wiki flex items-center gap-2 py-1 pr-2 ${
                active ? "bg-wiki-panel text-wiki-accent" : "hover:bg-wiki-panel"
              }`}
              style={{ paddingLeft: `${0.5 + depth * 0.9}rem` }}
            >
              {node.kind === "folder" ? (
                <Folder size={14} className="text-wiki-accent shrink-0" />
              ) : (
                <FileText size={14} className="text-wiki-muted shrink-0" />
              )}
              <span className="min-w-0 flex-1 truncate">{node.title}</span>
              {/* Indicadores para el GM (DESIGN §4) */}
              {node.visibility === "gm" && (
                <Lock
                  size={12}
                  className="shrink-0 text-[var(--vis-gm)]"
                  aria-label={es.pages.badgeGm}
                />
              )}
              {node.visibility === "custom" && (
                <Eye
                  size={12}
                  className="shrink-0 text-[var(--vis-custom)]"
                  aria-label={es.pages.badgeCustom}
                />
              )}
              {/* Para el jugador: el personaje activo no conoce esta página (R-02) */}
              {!node.knownByActive && (
                <AlertTriangle
                  size={12}
                  className="shrink-0 text-[var(--vis-unknown)]"
                  aria-label={es.pages.unknownBanner}
                />
              )}
            </Link>
            {node.children.length > 0 && (
              <TreeList
                nodes={node.children}
                worldSlug={worldSlug}
                pathname={pathname}
                depth={depth + 1}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}
