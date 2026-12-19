"use client";

import { CaretDownIcon } from "@/components/icons/caret-down";
import { CaretRightIcon } from "@/components/icons/caret-right";
import { EyeIcon } from "@/components/icons/eye";
import { FileTextIcon } from "@/components/icons/file-text";
import { FolderIcon } from "@/components/icons/folder";
import { LockSimpleIcon } from "@/components/icons/lock-simple";
import { TableIcon } from "@/components/icons/table";
import { WarningIcon } from "@/components/icons/warning";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  type DragEvent,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import { es } from "@/i18n/es";
import { computeMove, type DropZone, zoneAt } from "@/lib/tree-move";
import { movePage } from "@/server/actions/pages";
import type { TreeNode } from "@/server/queries/pages";
import { isPagePath, pageHref } from "@/lib/page-path";

type Props = { nodes: TreeNode[]; worldSlug: string; isGm: boolean };

type Drop = { id: string; zone: DropZone };

// Las ramas plegadas se recuerdan en el navegador, por mundo (es solo una preferencia de vista)
const COLLAPSED_EVENT = "wiki:tree-collapsed";
const collapsedKey = (worldSlug: string) => `wiki-tree-collapsed:${worldSlug}`;

function readCollapsed(worldSlug: string): string {
  try {
    return localStorage.getItem(collapsedKey(worldSlug)) ?? "";
  } catch {
    return ""; // navegador sin almacenamiento (p. ej. modo privado estricto)
  }
}

const parseCollapsed = (raw: string) => new Set(raw.split(",").filter(Boolean));

function subscribeCollapsed(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(COLLAPSED_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(COLLAPSED_EVENT, onChange);
  };
}

function writeCollapsed(worldSlug: string, ids: ReadonlySet<string>) {
  try {
    localStorage.setItem(collapsedKey(worldSlug), [...ids].join(","));
  } catch {
    // sin almacenamiento: el árbol sigue funcionando, solo que no lo recuerda
  }
  window.dispatchEvent(new Event(COLLAPSED_EVENT));
}

/** Ids de las páginas por encima de la abierta (para desplegar su camino). */
function ancestorsOf(nodes: TreeNode[], isOpen: (id: string) => boolean): string[] {
  for (const node of nodes) {
    if (isOpen(node.id)) return [];
    const below = ancestorsOf(node.children, isOpen);
    if (below.length > 0 || node.children.some((child) => isOpen(child.id)))
      return [node.id, ...below];
  }
  return [];
}

/** Plegar y desplegar ramas (TREE-03). */
type FoldApi = { collapsed: ReadonlySet<string>; toggle: (id: string) => void };

/** Lo que necesitan las filas para arrastrar y soltar (solo el GM). */
type DragApi = {
  dragId: string | null;
  drop: Drop | null;
  start: (id: string) => void;
  over: (event: DragEvent<HTMLElement>, id: string) => void;
  release: (id: string) => void;
  end: () => void;
};

// Árbol de páginas del panel lateral (TREE-03). Ya llega filtrado por permisos desde el servidor;
// aquí se dibuja, se resalta la página abierta y el GM puede arrastrar para mover (TREE-04).
export function PageTree({ nodes, worldSlug, isGm }: Props) {
  const pathname = usePathname();
  const [dragId, setDragId] = useState<string | null>(null);
  const [drop, setDrop] = useState<Drop | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const stored = useSyncExternalStore(
    subscribeCollapsed,
    () => readCollapsed(worldSlug),
    () => "",
  );
  const fold = useMemo<FoldApi>(
    () => ({
      collapsed: parseCollapsed(stored),
      toggle: (id) => {
        // Se lee de nuevo: dos clics seguidos no deben pisarse
        const next = parseCollapsed(readCollapsed(worldSlug));
        if (next.has(id)) next.delete(id);
        else next.add(id);
        writeCollapsed(worldSlug, next);
      },
    }),
    [stored, worldSlug],
  );

  // Al abrir una página, se despliega el camino hasta ella (si estaba plegado)
  useEffect(() => {
    const saved = parseCollapsed(readCollapsed(worldSlug));
    const path = ancestorsOf(nodes, (id) => isPagePath(pathname, worldSlug, id));
    if (path.some((id) => saved.has(id))) {
      path.forEach((id) => saved.delete(id));
      writeCollapsed(worldSlug, saved);
    }
  }, [nodes, worldSlug, pathname]);

  if (nodes.length === 0) {
    return (
      <p className="text-wiki-muted px-2 text-xs">
        {isGm ? es.pages.treeEmpty : es.pages.treeEmptyPlayer}
      </p>
    );
  }

  const end = () => {
    setDragId(null);
    setDrop(null);
  };

  const dnd: DragApi | null = isGm
    ? {
        dragId,
        drop,
        start: (id) => {
          setError(null);
          setDragId(id);
        },
        over: (event, id) => {
          if (!dragId) return;
          event.preventDefault();
          const rect = event.currentTarget.getBoundingClientRect();
          const zone = zoneAt(event.clientY - rect.top, rect.height);
          if (drop?.id !== id || drop.zone !== zone) setDrop({ id, zone });
        },
        release: (id) => {
          const zone = drop?.id === id ? drop.zone : "inside";
          const pageId = dragId;
          end();
          if (!pageId) return;
          let move;
          try {
            move = computeMove(nodes, pageId, id, zone);
          } catch {
            setError(es.pages.errors.badMove);
            return;
          }
          if (!move) return;
          const { parentId, position } = move;
          startTransition(async () => {
            const result = await movePage(pageId, parentId, position);
            setError(result.error);
          });
        },
        end,
      }
    : null;

  return (
    <div className={pending ? "opacity-60" : undefined}>
      <TreeList
        nodes={nodes}
        worldSlug={worldSlug}
        pathname={pathname}
        depth={0}
        dnd={dnd}
        fold={fold}
      />
      {error && <p className="text-wiki-danger px-2 pt-1 text-xs">{error}</p>}
    </div>
  );
}

function dropClass(dnd: DragApi | null, id: string): string {
  if (!dnd?.drop || dnd.drop.id !== id || dnd.dragId === id) return "";
  if (dnd.drop.zone === "inside") return "ring-wiki-accent ring-1";
  return dnd.drop.zone === "before"
    ? "shadow-[inset_0_2px_0_var(--wiki-accent)]"
    : "shadow-[inset_0_-2px_0_var(--wiki-accent)]";
}

function TreeList({
  nodes,
  worldSlug,
  pathname,
  depth,
  dnd,
  fold,
}: {
  nodes: TreeNode[];
  worldSlug: string;
  pathname: string;
  depth: number;
  dnd: DragApi | null;
  fold: FoldApi;
}) {
  return (
    <ul>
      {nodes.map((node) => {
        const href = pageHref(worldSlug, node.id, node.title);
        const active = isPagePath(pathname, worldSlug, node.id);
        // Las entradas de una colección no se listan una por una: se ven en su tabla (F4)
        const children = node.ownCollectionId
          ? node.children.filter((child) => child.collectionId !== node.ownCollectionId)
          : node.children;
        const entries = node.children.length - children.length;
        const hasChildren = children.length > 0;
        const open = hasChildren && !fold.collapsed.has(node.id);
        return (
          <li key={node.id}>
            <div className="flex items-center" style={{ paddingLeft: `${depth * 0.9}rem` }}>
              {hasChildren ? (
                <button
                  type="button"
                  onClick={() => fold.toggle(node.id)}
                  aria-expanded={open}
                  aria-label={open ? es.pages.collapse(node.title) : es.pages.expand(node.title)}
                  className="text-wiki-muted hover:text-wiki-text flex h-6 w-5 shrink-0 items-center justify-center"
                >
                  {open ? <CaretDownIcon size={12} /> : <CaretRightIcon size={12} />}
                </button>
              ) : (
                <span className="w-5 shrink-0" />
              )}
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                draggable={dnd !== null}
                onDragStart={
                  dnd
                    ? (event) => {
                        event.dataTransfer.effectAllowed = "move";
                        event.dataTransfer.setData("application/x-wiki-page", node.id); // no "text/plain": el editor lo pegaría como texto
                        dnd.start(node.id);
                      }
                    : undefined
                }
                onDragOver={dnd ? (event) => dnd.over(event, node.id) : undefined}
                onDrop={
                  dnd
                    ? (event) => {
                        event.preventDefault();
                        dnd.release(node.id);
                      }
                    : undefined
                }
                onDragEnd={dnd?.end}
                className={`rounded-wiki flex min-w-0 flex-1 items-center gap-2 py-1 pr-2 pl-1 ${
                  active ? "bg-wiki-selected text-wiki-accent" : "hover:bg-wiki-hover"
                } ${dnd?.dragId === node.id ? "opacity-50" : ""} ${dropClass(dnd, node.id)}`}
              >
                {node.ownCollectionId ? (
                  <TableIcon size={14} className="text-wiki-accent shrink-0" />
                ) : node.kind === "folder" ? (
                  <FolderIcon size={14} className="text-wiki-accent shrink-0" />
                ) : (
                  <FileTextIcon size={14} className="text-wiki-muted shrink-0" />
                )}
                <span className="min-w-0 flex-1 truncate">{node.title}</span>
                {entries > 0 && (
                  <span
                    className="text-wiki-muted shrink-0 text-xs"
                    aria-label={es.collections.entryCount(entries)}
                  >
                    {entries}
                  </span>
                )}
                {/* Indicadores para el GM (DESIGN §4) */}
                {node.visibility === "gm" && (
                  <LockSimpleIcon
                    size={12}
                    className="shrink-0 text-[var(--vis-gm)]"
                    aria-label={es.pages.badgeGm}
                  />
                )}
                {node.visibility === "custom" && (
                  <EyeIcon
                    size={12}
                    className="shrink-0 text-[var(--vis-custom)]"
                    aria-label={es.pages.badgeCustom}
                  />
                )}
                {/* Para el jugador: el personaje activo no conoce esta página (R-02) */}
                {!node.knownByActive && (
                  <WarningIcon
                    size={12}
                    className="shrink-0 text-[var(--vis-unknown)]"
                    aria-label={es.pages.unknownBanner}
                  />
                )}
              </Link>
            </div>
            {open && (
              <TreeList
                nodes={children}
                worldSlug={worldSlug}
                pathname={pathname}
                depth={depth + 1}
                dnd={dnd}
                fold={fold}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}
