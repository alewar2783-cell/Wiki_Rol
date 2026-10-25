"use client";

import type { Editor, JSONContent } from "@tiptap/core";
import { Placeholder } from "@tiptap/extension-placeholder";
import { EditorContent, useEditor } from "@tiptap/react";
import { useEffect, useLayoutEffect, useRef } from "react";
import { docOf, richTextExtensions } from "@/lib/blocks/rich-text";
import { type BlockKeyHandlers, BlockKeys } from "./block-keys";

type Props = {
  id: string;
  content: Record<string, unknown>;
  placeholder: string;
  handlers: BlockKeyHandlers;
  onChange: (doc: JSONContent) => void;
  /** Avisa al lienzo cuando el editor de este bloque está listo (o desaparece). */
  onReady: (id: string, editor: Editor | null) => void;
};

// Un bloque de texto: un TipTap pequeño con un solo párrafo (ADR-001).
export function TextBlock({ id, content, placeholder, handlers, onChange, onReady }: Props) {
  // Refs para que el editor (que se crea una sola vez) use siempre lo último
  const handlersRef = useRef<BlockKeyHandlers | null>(handlers);
  const onChangeRef = useRef(onChange);
  useLayoutEffect(() => {
    handlersRef.current = handlers;
    onChangeRef.current = onChange;
  });

  const editor = useEditor(
    {
      extensions: [
        ...richTextExtensions,
        Placeholder.configure({ placeholder }),
        // eslint-disable-next-line react-hooks/refs -- solo se llama al pulsar una tecla, nunca al dibujar
        BlockKeys.configure({ getHandlers: () => handlersRef.current }),
      ],
      content: docOf(content),
      immediatelyRender: false,
      onUpdate: ({ editor }) => onChangeRef.current(editor.getJSON()),
      editorProps: { attributes: { class: "outline-none min-h-[1.5em]" } },
    },
    [],
  );

  useEffect(() => {
    if (!editor) return;
    onReady(id, editor);
    return () => onReady(id, null);
  }, [editor, id, onReady]);

  return <EditorContent editor={editor} />;
}
