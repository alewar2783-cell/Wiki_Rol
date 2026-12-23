"use client";

import type { Editor, JSONContent, Range } from "@tiptap/core";
import { Placeholder } from "@tiptap/extension-placeholder";
import { EditorContent, useEditor } from "@tiptap/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { es } from "@/i18n/es";
import { docOf } from "@/lib/blocks/plain-text";
import { richTextExtensions } from "@/lib/blocks/rich-text";
import {
  mentionAlias,
  mentionItems,
  mentionQuery,
  type MentionItem,
  splitBlockQuery,
} from "@/lib/links/mentions";
import { useHydrated } from "@/lib/use-hydrated";
import {
  createPageFromMention,
  findBlocksForMention,
  findPagesForMention,
} from "@/server/actions/mentions";
import { type BlockKeyHandlers, BlockKeys, type MenuKey } from "./block-keys";
import { FormatBar } from "./format-bar";
import { MentionMenu } from "./mention-menu";
import { closeMentionMenu, type MentionMenuProps, MentionSuggestions } from "./mention-suggestion";

type Props = {
  id: string;
  content: Record<string, unknown>;
  /** Sube cuando el contenido cambia desde fuera (deshacer/rehacer): el editor lo recarga. */
  revision: number;
  placeholder: string;
  handlers: BlockKeyHandlers;
  onChange: (doc: JSONContent) => void;
  /** Avisa al lienzo cuando el editor de este bloque está listo (alive) o desaparece. */
  onReady: (id: string, editor: Editor, alive: boolean) => void;
  /** Para las menciones (F3.2): buscar páginas del mundo y crear una nueva junto a esta. */
  worldId: string;
  worldSlug: string;
  pageId: string;
  /** «+» de la barra del móvil: añadir un bloque debajo y abrir el menú de bloques. */
  onInsert?: () => void;
};

/** El nodo que se inserta al elegir una página (el servidor solo guarda page_id). */
const mentionNodes = (
  page: {
    id: string;
    title: string;
    icon?: string | null;
    blockId?: string;
    blockLabel?: string;
  },
  alias: string | null,
) => [
  {
    type: "mention",
    attrs: {
      page_id: page.id,
      title: page.title,
      icon: page.icon ?? null,
      // NAV-09: "@Aldric › Trasfondo"
      block_id: page.blockId ?? null,
      block_label: page.blockLabel ?? null,
      alias,
    },
  },
  { type: "text", text: " " },
];

// Un bloque de texto: un TipTap pequeño con un solo párrafo (ADR-001).
export function TextBlock({
  id,
  content,
  revision,
  placeholder,
  handlers,
  onChange,
  onReady,
  worldId,
  worldSlug,
  pageId,
  onInsert,
}: Props) {
  // Selector de menciones abierto ("@" o "[["), con la opción marcada
  const [menu, setMenu] = useState<MentionMenuProps | null>(null);
  const [selected, setSelected] = useState(0);
  const menuRef = useRef(menu);
  const selectedRef = useRef(selected);

  // Refs para que el editor (que se crea una sola vez) use siempre lo último
  const handlersRef = useRef<BlockKeyHandlers | null>(handlers);
  const onChangeRef = useRef(onChange);
  const contentRef = useRef(content);
  const placeRef = useRef({ worldId, pageId });
  useLayoutEffect(() => {
    handlersRef.current = handlers;
    onChangeRef.current = onChange;
    contentRef.current = content;
    placeRef.current = { worldId, pageId };
  });

  const showMenu = (next: MentionMenuProps | null) => {
    // Nueva búsqueda: vuelve a marcar la primera opción
    if (next?.query !== menuRef.current?.query) {
      selectedRef.current = 0;
      setSelected(0);
    }
    menuRef.current = next;
    setMenu(next);
  };

  const pick = async (editor: Editor, range: Range, item: MentionItem) => {
    // "[[Mímicos|Mímico": el enlace se lee «Mímico»
    const alias = mentionAlias(menuRef.current?.query ?? "");
    if (item.kind === "page") {
      editor.chain().focus().insertContentAt(range, mentionNodes(item, alias)).run();
      return;
    }
    if (item.kind === "block") {
      const node = {
        id: item.pageId,
        title: item.pageTitle,
        icon: item.pageIcon,
        blockId: item.blockId,
        blockLabel: item.label,
      };
      editor.chain().focus().insertContentAt(range, mentionNodes(node, alias)).run();
      return;
    }
    // Crear la página primero y enlazarla después: así el enlace nunca apunta a una que no existe
    editor.chain().focus().deleteRange(range).run();
    const created = await createPageFromMention(
      placeRef.current.worldId,
      placeRef.current.pageId,
      item.title,
    );
    if ("error" in created) {
      window.alert(`${es.mentions.createFailed} ${created.error}`);
      return;
    }
    editor.chain().focus().insertContent(mentionNodes(created, alias)).run();
  };

  /** Flechas, Enter y Escape mientras el selector está abierto. */
  const menuKey = (editor: Editor, key: MenuKey): boolean => {
    const open = menuRef.current;
    if (!open) return false;
    const count = open.items.length;
    if (key === "escape") {
      closeMentionMenu(editor);
    } else if (key === "up" || key === "down") {
      if (count === 0) return true;
      const next = (selectedRef.current + (key === "up" ? -1 : 1) + count) % count;
      selectedRef.current = next;
      setSelected(next);
    } else {
      const item = open.items[selectedRef.current];
      if (!item) {
        if (open.loading) return true; // aún buscando: Enter no parte el bloque
        closeMentionMenu(editor);
        return false;
      }
      open.command(item);
    }
    return true;
  };

  // Los bloques que aparecen después de cargar (Enter, "/", mover a otro contenedor) crean su
  // editor al instante: así no se pierde ninguna tecla mientras se monta
  const hydrated = useHydrated();
  const editor = useEditor(
    {
      extensions: [
        ...richTextExtensions(worldSlug),
        Placeholder.configure({ placeholder }),
        // eslint-disable-next-line react-hooks/refs -- solo se llama al pulsar una tecla, nunca al dibujar
        BlockKeys.configure({
          getHandlers: () => {
            const current = handlersRef.current;
            if (!current) return null;
            // El selector de menciones va primero: con él abierto, Enter elige y no parte el bloque
            return {
              ...current,
              menuKey: (key) =>
                (editorRef.current ? menuKey(editorRef.current, key) : false) ||
                current.menuKey(key),
            };
          },
        }),
        MentionSuggestions.configure({
          getCallbacks: () => ({
            search: async (raw) => {
              // "Aldric › Trasf": los bloques de esa página (F6.5, NAV-09)
              const split = splitBlockQuery(raw);
              if (split) {
                const blocks = await findBlocksForMention(
                  placeRef.current.worldId,
                  split.page,
                  split.block,
                );
                return blocks.map((block) => ({ kind: "block" as const, ...block }));
              }
              return mentionItems(
                await findPagesForMention(placeRef.current.worldId, mentionQuery(raw)),
                raw,
              );
            },
            show: showMenu,
            pick: (editor, range, item) => void pick(editor, range, item),
          }),
        }),
      ],
      content: docOf(content),
      immediatelyRender: hydrated,
      onUpdate: ({ editor }) => onChangeRef.current(editor.getJSON()),
      editorProps: {
        attributes: { class: "outline-none min-h-[1.5em]", "aria-label": es.blocks.textLabel },
        // En el móvil el teclado "compone" la palabra antes de entregarla: mientras tanto el
        // bloque parece vacío y el texto guía se dibujaría encima de lo que escribes
        handleDOMEvents: {
          compositionstart: (view) => {
            view.dom.setAttribute("data-composing", "");
            return false;
          },
          compositionend: (view) => {
            view.dom.removeAttribute("data-composing");
            return false;
          },
        },
      },
    },
    [],
  );
  const editorRef = useRef<Editor | null>(null);
  useLayoutEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  // useLayoutEffect: queda registrado antes de que el navegador procese la siguiente tecla
  useLayoutEffect(() => {
    if (!editor) return;
    onReady(id, editor, true);
    return () => onReady(id, editor, false);
  }, [editor, id, onReady]);

  // Deshacer/rehacer cambió el texto desde fuera: se recarga sin avisar de un cambio nuevo
  useEffect(() => {
    if (editor && revision > 0) {
      editor.commands.setContent(docOf(contentRef.current), { emitUpdate: false });
    }
  }, [editor, revision]);

  return (
    <>
      <EditorContent editor={editor} />
      <FormatBar editor={editor} {...(onInsert ? { onInsert } : {})} />
      {menu &&
        createPortal(
          <MentionMenu
            items={menu.items}
            query={mentionQuery(menu.query)}
            loading={menu.loading}
            selected={selected}
            onPick={(item) => menu.command(item)}
          />,
          menu.element,
        )}
    </>
  );
}
