import { type Editor, Extension, InputRule } from "@tiptap/core";
import type { BlockType } from "@/lib/blocks/schema";
import { markdownShortcuts } from "@/lib/blocks/text-blocks";

/** Lo que hace el lienzo cuando, dentro de un bloque, se pulsan teclas "de bloque". */
export type BlockKeyHandlers = {
  /** Enter: partir el bloque en dos (o salir de una lista vacía). */
  enter: (editor: Editor) => boolean;
  /** Backspace con el cursor al principio: quitar el formato o unir con el bloque de arriba. */
  backspaceAtStart: (editor: Editor) => boolean;
  /** Flechas en el borde del bloque: saltar al de arriba o al de abajo. */
  arrowUp: (editor: Editor) => boolean;
  arrowDown: (editor: Editor) => boolean;
  /** "# ", "- ", "[] "… al principio: convertir el bloque. */
  shortcut: (type: BlockType) => void;
};

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Extensión de TipTap que conecta las teclas con el lienzo. Pide los manejadores en el momento
// de cada tecla, así usa siempre los del último render sin recrear el editor.
export const BlockKeys = Extension.create<{ getHandlers: () => BlockKeyHandlers | null }>({
  name: "blockKeys",

  addOptions() {
    return { getHandlers: () => null };
  },

  addKeyboardShortcuts() {
    const handlers = () => this.options.getHandlers();
    return {
      Enter: ({ editor }) => handlers()?.enter(editor) ?? false,
      Backspace: ({ editor }) => {
        const { empty, from } = editor.state.selection;
        if (!empty || from !== 1) return false; // 1 = justo al principio del párrafo
        return handlers()?.backspaceAtStart(editor) ?? false;
      },
      ArrowUp: ({ editor }) =>
        editor.view.endOfTextblock("up") ? (handlers()?.arrowUp(editor) ?? false) : false,
      ArrowDown: ({ editor }) =>
        editor.view.endOfTextblock("down") ? (handlers()?.arrowDown(editor) ?? false) : false,
    };
  },

  addInputRules() {
    const handlers = () => this.options.getHandlers();
    return markdownShortcuts.map(
      ({ prefix, type }) =>
        new InputRule({
          find: new RegExp(`^${escapeRegExp(prefix)}\\s$`),
          handler: ({ range, commands }) => {
            commands.deleteRange(range);
            handlers()?.shortcut(type);
          },
        }),
    );
  },
});
