"use client";

import { CaretDownIcon } from "@/components/icons/caret-down";
import { CaretRightIcon } from "@/components/icons/caret-right";
import { EyeIcon } from "@/components/icons/eye";
import { ColumnsPlusRightIcon } from "@/components/icons/columns-plus-right";
import { DotsThreeIcon } from "@/components/icons/dots-three";
import { FileTextIcon } from "@/components/icons/file-text";
import { LinkIcon } from "@/components/icons/link";
import { PencilSimpleIcon } from "@/components/icons/pencil-simple";
import { TrashIcon } from "@/components/icons/trash";
import { Menu, MenuOption, MenuSeparator, menuIconTrigger } from "@/components/shell/ui";
import { hasPageIcon } from "@/lib/theme/page-icon";
import { LooseFolder } from "./loose-folder";
import { TreeRowEdit, type TreeEdit } from "./tree-row-edit";
import { FolderIcon } from "@/components/icons/folder";
import { FolderOpenIcon } from "@/components/icons/folder-open";
import { LockSimpleIcon } from "@/components/icons/lock-simple";
import { WarningIcon } from "@/components/icons/warning";
import Link from "next/link";
import {
  type DragEvent,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import { CardThumb } from "@/components/panels/card-icon";
import { es } from "@/i18n/es";
import { startCardDrag } from "@/lib/panels/drag";
import { type LooseExtras, type LooseKind, moveOut } from "@/lib/panels/loose";
import { computeMove, type DropZone, zoneAt } from "@/lib/tree-move";
import { movePage } from "@/server/actions/pages";
import type { TreeNode } from "@/server/queries/pages";
import { wikiSections } from "@/lib/wiki/sections";
import { isPagePath, pageHref } from "@/lib/page-path";

type Props = {
  nodes: TreeNode[];
  loose: LooseExtras;
  worldSlug: string;
  /** Con él, el GM renombra, mueve y elimina desde los tres puntos. */
  worldId?: string | undefined;
  isGm: boolean;
  /** Las direcciones abiertas: la del panel activo primero. */
  open: string[];
  /** Con otro orden que el hecho a mano no se puede mover nada de lugar. */
  sorted?: boolean;
  onOpenBeside?: ((href: string) => void) | undefined;
};

/** La fila que se está cambiando desde sus tres puntos (solo el GM). */
type EditApi = {
  worldId: string;
  tree: TreeNode[];
  row: { id: string; edit: TreeEdit } | null;
  set: (row: { id: string; edit: TreeEdit } | null) => void;
};

/** «Sin agrupar» no es una página: se pliega y recibe lo soltado con este id. */
const LOOSE_ID = "sin-agrupar";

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
export function PageTree({
  nodes,
  loose,
  worldSlug,
  worldId,
  isGm,
  open,
  sorted = false,
  onOpenBeside,
}: Props) {
  const current = open[0] ?? "";
  const [dragId, setDragId] = useState<string | null>(null);
  const [drop, setDrop] = useState<Drop | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [kind, setKind] = useState<LooseKind | null>(null);
  const [row, setRow] = useState<EditApi["row"]>(null);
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
    const path = ancestorsOf(nodes, (id) => isPagePath(current, worldSlug, id));
    const root = nodes.find(
      (node) => node.id === path[0] || isPagePath(current, worldSlug, node.id),
    );
    if (root && root.kind !== "folder") path.push(LOOSE_ID);
    if (path.some((id) => saved.has(id))) {
      path.forEach((id) => saved.delete(id));
      writeCollapsed(worldSlug, saved);
    }
  }, [nodes, worldSlug, current]);

  if (nodes.length === 0 && loose.boards.length === 0) {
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

  const dnd: DragApi | null =
    isGm && !sorted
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
              move =
                id === LOOSE_ID ? moveOut(nodes, pageId) : computeMove(nodes, pageId, id, zone);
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

  // Las carpetas primero; lo suelto va junto en «Sin agrupar» (una carpeta no se suelta ahí: ya agrupa)
  const { sections, loose: pages } = wikiSections(nodes);
  const draggingPage = dragId !== null && !sections.some((one) => one.id === dragId);
  const rows = {
    worldSlug,
    open,
    dnd,
    fold,
    editing: isGm && worldId ? { worldId, tree: nodes, row, set: setRow } : null,
    onOpenBeside,
  };

  return (
    <div className={pending ? "opacity-60" : undefined}>
      <TreeList nodes={sections} top {...rows} />
      {(pages.length > 0 || loose.boards.length > 0 || draggingPage) && (
        <LooseFolder
          extras={loose}
          pages={pages}
          kind={kind}
          onKind={setKind}
          current={current}
          open={!fold.collapsed.has(LOOSE_ID)}
          onToggle={() => fold.toggle(LOOSE_ID)}
          dropping={drop?.id === LOOSE_ID}
          {...(dnd && draggingPage
            ? {
                onDragOver: (event: DragEvent<HTMLElement>) => dnd.over(event, LOOSE_ID),
                onDrop: () => dnd.release(LOOSE_ID),
              }
            : {})}
        >
          {(shown) => <TreeList nodes={shown} {...rows} />}
        </LooseFolder>
      )}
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
  open: openPaths,
  top = false,
  dnd,
  fold,
  editing,
  onOpenBeside,
}: {
  nodes: TreeNode[];
  worldSlug: string;
  open: string[];
  top?: boolean;
  dnd: DragApi | null;
  fold: FoldApi;
  editing: EditApi | null;
  onOpenBeside: ((href: string) => void) | undefined;
}) {
  return (
    <ul className={top ? "" : "border-wiki-border/60 ml-2 border-l pl-1"}>
      {nodes.map((node) => {
        const href = pageHref(worldSlug, node.id, node.title);
        const index = openPaths.findIndex((path) => isPagePath(path, worldSlug, node.id));
        // Las entradas de una colección no se listan una por una: se ven en su tabla (F4)
        const children = node.ownCollectionId
          ? node.children.filter((child) => child.collectionId !== node.ownCollectionId)
          : node.children;
        const entries = node.children.length - children.length;
        const hasChildren = children.length > 0;
        const open = hasChildren && !fold.collapsed.has(node.id);
        return (
          <li key={node.id}>
            <div
              className={`rounded-wiki group relative flex items-center ${
                index === 0
                  ? "bg-wiki-selected"
                  : index > 0
                    ? "bg-wiki-panel"
                    : "hover:bg-wiki-hover"
              } ${dnd?.dragId === node.id ? "opacity-50" : ""} ${dropClass(dnd, node.id)}`}
            >
              <Link
                href={href}
                aria-current={index === 0 ? "page" : undefined}
                draggable
                onDragStart={(event) => {
                  startCardDrag(event, href);
                  if (!dnd) return;
                  event.dataTransfer.setData("application/x-wiki-page", node.id); // no "text/plain": el editor lo pegaría como texto
                  dnd.start(node.id);
                }}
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
                className={`rounded-wiki flex min-h-12 min-w-0 flex-1 items-center gap-2.5 py-0.5 pr-1 pl-1 pane-md:min-h-[34px] ${
                  node.kind === "folder" ? "text-wiki-text/85 font-semibold" : ""
                }`}
              >
                {node.kind === "folder" && !node.ownCollectionId && !hasPageIcon(node.icon) ? (
                  <span className="text-wiki-muted grid size-7 shrink-0 place-items-center">
                    {open ? <FolderOpenIcon size={18} /> : <FolderIcon size={18} />}
                  </span>
                ) : (
                  <CardThumb
                    card={{ kind: node.ownCollectionId ? "collection" : "page", icon: node.icon }}
                    worldSlug={worldSlug}
                  />
                )}
                <span className="min-w-0 flex-1 truncate" title={node.title}>
                  {node.title}
                </span>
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
                    size={14}
                    className="shrink-0 text-[var(--vis-gm)]"
                    aria-label={es.pages.badgeGm}
                  />
                )}
                {node.visibility === "custom" && (
                  <EyeIcon
                    size={14}
                    className="shrink-0 text-[var(--vis-custom)]"
                    aria-label={es.pages.badgeCustom}
                  />
                )}
                {/* Para el jugador: el personaje activo no conoce esta página (R-02) */}
                {!node.knownByActive && (
                  <WarningIcon
                    size={14}
                    className="shrink-0 text-[var(--vis-unknown)]"
                    aria-label={es.pages.unknownBanner}
                  />
                )}
              </Link>
              {onOpenBeside && (
                <span className="hidden shrink-0 md:group-hover:block md:group-focus-within:block md:has-[[aria-expanded=true]]:block">
                  <Menu
                    label={es.pages.moreOptions(node.title)}
                    align="right"
                    trigger={<DotsThreeIcon size={18} />}
                    triggerClass={menuIconTrigger(true)}
                  >
                    <MenuOption icon={FileTextIcon} href={href}>
                      {es.pages.open}
                    </MenuOption>
                    <MenuOption icon={ColumnsPlusRightIcon} onClick={() => onOpenBeside(href)}>
                      {es.panels.beside}
                    </MenuOption>
                    <MenuOption
                      icon={LinkIcon}
                      onClick={() =>
                        void navigator.clipboard?.writeText(new URL(href, location.href).href)
                      }
                    >
                      {es.pages.copyLink}
                    </MenuOption>
                    {editing && (
                      <>
                        <MenuSeparator />
                        <MenuOption
                          icon={PencilSimpleIcon}
                          onClick={() => editing.set({ id: node.id, edit: "rename" })}
                        >
                          {es.pages.rename}
                        </MenuOption>
                        <MenuOption
                          icon={FolderIcon}
                          onClick={() => editing.set({ id: node.id, edit: "move" })}
                        >
                          {es.pages.moveTo}
                        </MenuOption>
                        <MenuOption
                          icon={TrashIcon}
                          onClick={() => editing.set({ id: node.id, edit: "trash" })}
                        >
                          {es.pages.trash}
                        </MenuOption>
                      </>
                    )}
                  </Menu>
                </span>
              )}
              {hasChildren && (
                <button
                  type="button"
                  onClick={() => fold.toggle(node.id)}
                  aria-expanded={open}
                  aria-label={open ? es.pages.collapse(node.title) : es.pages.expand(node.title)}
                  className="text-wiki-muted hover:text-wiki-text rounded-wiki grid h-12 w-11 shrink-0 place-items-center pane-md:h-[34px] pane-md:w-7"
                >
                  {open ? <CaretDownIcon size={14} /> : <CaretRightIcon size={14} />}
                </button>
              )}
            </div>
            {editing?.row?.id === node.id && (
              <TreeRowEdit
                key={editing.row.edit}
                edit={editing.row.edit}
                node={node}
                tree={editing.tree}
                worldId={editing.worldId}
                worldSlug={worldSlug}
                stay={index !== 0}
                onClose={() => editing.set(null)}
              />
            )}
            {open && (
              <TreeList
                nodes={children}
                worldSlug={worldSlug}
                open={openPaths}
                dnd={dnd}
                fold={fold}
                editing={editing}
                onOpenBeside={onOpenBeside}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** «Abrir al lado»: aparece al pasar el mouse o con el teclado; en el celular no va, porque hay un panel por vez. */
export const besideButton =
  "text-wiki-muted hover:text-wiki-text rounded-wiki hidden size-7 shrink-0 place-items-center md:group-hover:grid md:group-focus-within:grid";
