"use client";

import { useEffect, useRef } from "react";
import { XIcon } from "@/components/icons/x";
import { es } from "@/i18n/es";
import { moveTargets } from "@/lib/tree-move";
import type { TreeNode } from "@/server/queries/pages";
import { MovePageForm } from "./move-page-form";
import { RenamePageForm } from "./rename-page-form";
import { TrashPageButton } from "./trash-page-button";

export type TreeEdit = "rename" | "move" | "trash";

/** Lo que se eligió en los tres puntos de una fila, abierto justo debajo de ella. */
export function TreeRowEdit({
  edit,
  node,
  tree,
  worldId,
  worldSlug,
  stay,
  onClose,
}: {
  edit: TreeEdit;
  node: TreeNode;
  tree: TreeNode[];
  worldId: string;
  worldSlug: string;
  /** La página no es la que se está mirando. */
  stay: boolean;
  onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const field = box.current?.querySelector<HTMLElement>("input:not([type=hidden]), select");
    field?.focus();
    if (field instanceof HTMLInputElement) field.select();
  }, []);
  return (
    <div
      ref={box}
      role="group"
      aria-label={es.pages.editingPage(node.title)}
      onKeyDown={(event) => event.key === "Escape" && onClose()}
      className="border-wiki-line bg-wiki-bg/60 rounded-wiki my-1 flex items-start gap-1 border p-2"
    >
      <div className="min-w-0 flex-1">
        {edit === "rename" && (
          <RenamePageForm pageId={node.id} title={node.title} onDone={onClose} />
        )}
        {edit === "move" && (
          <MovePageForm
            worldId={worldId}
            pageId={node.id}
            currentParentId={node.parentId}
            targets={moveTargets(tree, node.id)}
            onDone={onClose}
          />
        )}
        {edit === "trash" && (
          // Acá no se sabe cuánto tiene escrito la página: siempre se pide el nombre
          <TrashPageButton
            pageId={node.id}
            worldSlug={worldSlug}
            title={node.title}
            protect
            stay={stay}
            onCancel={onClose}
          />
        )}
      </div>
      {edit !== "trash" && (
        <button
          type="button"
          aria-label={es.savePoints.cancel}
          onClick={onClose}
          className="text-wiki-muted hover:text-wiki-text rounded-wiki grid size-7 shrink-0 place-items-center"
        >
          <XIcon size={14} />
        </button>
      )}
    </div>
  );
}
