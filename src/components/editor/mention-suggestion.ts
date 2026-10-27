import { type Editor, Extension, type Range } from "@tiptap/core";
import { PluginKey } from "@tiptap/pm/state";
import { exitSuggestion, Suggestion, type SuggestionProps } from "@tiptap/suggestion";
import type { MentionItem } from "@/lib/links/mentions";

/** Lo que el bloque necesita saber para dibujar el selector de menciones. */
export type MentionMenuProps = SuggestionProps<MentionItem, MentionItem> & {
  /** Elemento flotante (pegado al cursor por TipTap) donde se dibuja el selector. */
  element: HTMLElement;
};

/** Lo que hace el bloque de texto con el selector (lo pide en cada momento, como BlockKeys). */
export type MentionCallbacks = {
  search: (query: string) => Promise<MentionItem[]>;
  show: (props: MentionMenuProps | null) => void;
  pick: (editor: Editor, range: Range, item: MentionItem) => void;
};

// Dos formas de abrir el selector (NAV-01): "@" (después de un espacio o al principio, para no
// saltar con un email) y "[[" en cualquier sitio, que admite espacios ("[[Puerto Niebla").
const triggers = [
  { char: "@", key: new PluginKey("mention-at"), allowSpaces: false, allowedPrefixes: [" "] },
  { char: "[[", key: new PluginKey("mention-brackets"), allowSpaces: true, allowedPrefixes: null },
];

// Extensión de TipTap que abre el selector de páginas al escribir "@" o "[[". Las búsquedas y
// el dibujo los hace el bloque (text-block.tsx); aquí solo se conectan.
export const MentionSuggestions = Extension.create<{
  getCallbacks: () => MentionCallbacks | null;
}>({
  name: "mentionSuggestions",

  addOptions() {
    return { getCallbacks: () => null };
  },

  addProseMirrorPlugins() {
    const callbacks = () => this.options.getCallbacks();
    return triggers.map(({ char, key, allowSpaces, allowedPrefixes }) =>
      Suggestion<MentionItem, MentionItem>({
        editor: this.editor,
        char,
        pluginKey: key,
        allowSpaces,
        allowedPrefixes,
        debounce: 120,
        items: ({ query }) => callbacks()?.search(query) ?? [],
        command: ({ editor, range, props }) => callbacks()?.pick(editor, range, props),
        render: () => {
          let element: HTMLElement | null = null;
          let unmount: (() => void) | null = null;
          return {
            onStart: (props) => {
              element = document.createElement("div");
              element.className = "z-50";
              unmount = props.mount(element);
              callbacks()?.show({ ...props, element });
            },
            onUpdate: (props) => {
              if (element) callbacks()?.show({ ...props, element });
            },
            onExit: () => {
              callbacks()?.show(null);
              unmount?.();
              unmount = null;
              element = null;
            },
          };
        },
      }),
    );
  },
});

/** Cierra el selector (Escape). */
export function closeMentionMenu(editor: Editor) {
  for (const { key } of triggers) exitSuggestion(editor.view, key);
}
