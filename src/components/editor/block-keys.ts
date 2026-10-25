import { type Editor, Extension, InputRule } from "@tiptap/core";
import type { BlockType } from "@/lib/blocks/schema";
import { markdownShortcuts } from "@/lib/blocks/text-blocks";

export type MenuKey = "up" | "down" | "enter" | "escape";

/** Lo que hace el lienzo cuando, dentro de un bloque, se pulsan teclas "de bloque". */
export type BlockKeyHandlers = {
  /** Si el menú "/" está abierto, se queda con las flechas, Enter y Escape. */
  menuKey: (key: MenuKey) => boolean;
  /** Enter: partir el bloque en dos (o salir de una lista vacía). */
  enter: (editor: Editor) => boolean;
  /** Backspace con el cursor al principio: quitar el formato o unir con el bloque de arriba. */
  backspaceAtStart: (editor: Editor) => boolean;
  /** Flechas en el borde del bloque: saltar al de arriba o al de abajo. */
  arrowUp: (editor: Editor) => boolean;
  arrowDown: (editor: Editor) => boolean;
  /** "# ", "- ", "[] "… al principio: convertir el bloque. */
  shortcut: (type: BlockType) => void;
  /** Ctrl+Z / Ctrl+Shift+Z: el historial es de la página entera (ED-11). */
  undo: () => boolean;
  redo: () => boolean;
  /** Ctrl+Shift+↑/↓: mover el bloque sin ratón (ED-02). */
  moveUp: () => boolean;
  moveDown: () => boolean;
};

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Extensión de TipTap que conecta las teclas con el lienzo. Pide los manejadores en el momento
// de cada tecla, así usa siempre los del último render sin recrear el editor.
export const BlockKeys = Extension.create<{ getHandlers: () => BlockKeyHandlers | null }>({
  name: "blockKeys",
  priority: 1000, // antes que los atajos de TipTap

  addOptions() {
    return { getHandlers: () => null };
  },

  addKeyboardShortcuts() {
    const handlers = () => this.options.getHandlers();
    const menu = (key: MenuKey) => handlers()?.menuKey(key) ?? false;
    return {
      Enter: ({ editor }) => menu("enter") || (handlers()?.enter(editor) ?? false),
      Escape: () => menu("escape"),
      Backspace: ({ editor }) => {
        const { empty, from } = editor.state.selection;
        if (!empty || from !== 1) return false; // 1 = justo al principio del párrafo
        return handlers()?.backspaceAtStart(editor) ?? false;
      },
      ArrowUp: ({ editor }) =>
        menu("up") ||
        (editor.view.endOfTextblock("up") ? (handlers()?.arrowUp(editor) ?? false) : false),
      ArrowDown: ({ editor }) =>
        menu("down") ||
        (editor.view.endOfTextblock("down") ? (handlers()?.arrowDown(editor) ?? false) : false),
      "Mod-z": () => handlers()?.undo() ?? false,
      "Mod-Shift-z": () => handlers()?.redo() ?? false,
      "Mod-y": () => handlers()?.redo() ?? false,
      "Mod-Shift-ArrowUp": () => handlers()?.moveUp() ?? false,
      "Mod-Shift-ArrowDown": () => handlers()?.moveDown() ?? false,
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
