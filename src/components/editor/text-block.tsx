"use client";

import type { Editor, JSONContent } from "@tiptap/core";
import { Placeholder } from "@tiptap/extension-placeholder";
import { EditorContent, useEditor } from "@tiptap/react";
import { useEffect, useLayoutEffect, useRef } from "react";
import { docOf, richTextExtensions } from "@/lib/blocks/rich-text";
import { useHydrated } from "@/lib/use-hydrated";
import { type BlockKeyHandlers, BlockKeys } from "./block-keys";
import { BLOCK_DRAG_TYPE } from "./editor-events";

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
};

// Un bloque de texto: un TipTap pequeño con un solo párrafo (ADR-001).
export function TextBlock({
  id,
  content,
  revision,
  placeholder,
  handlers,
  onChange,
  onReady,
}: Props) {
  // Refs para que el editor (que se crea una sola vez) use siempre lo último
  const handlersRef = useRef<BlockKeyHandlers | null>(handlers);
  const onChangeRef = useRef(onChange);
  const contentRef = useRef(content);
  useLayoutEffect(() => {
    handlersRef.current = handlers;
    onChangeRef.current = onChange;
    contentRef.current = content;
  });

  // Los bloques que aparecen después de cargar (Enter, "/", mover a otro contenedor) crean su
  // editor al instante: así no se pierde ninguna tecla mientras se monta
  const hydrated = useHydrated();
  const editor = useEditor(
    {
      extensions: [
        ...richTextExtensions,
        Placeholder.configure({ placeholder }),
        // eslint-disable-next-line react-hooks/refs -- solo se llama al pulsar una tecla, nunca al dibujar
        BlockKeys.configure({ getHandlers: () => handlersRef.current }),
      ],
      content: docOf(content),
      immediatelyRender: hydrated,
      onUpdate: ({ editor }) => onChangeRef.current(editor.getJSON()),
      editorProps: {
        attributes: { class: "outline-none min-h-[1.5em]" },
        // Un bloque arrastrado no es texto para pegar: lo mueve el lienzo (block-editor)
        handleDrop: (_view, event) => event.dataTransfer?.types.includes(BLOCK_DRAG_TYPE) ?? false,
      },
    },
    [],
  );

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

  return <EditorContent editor={editor} />;
}
