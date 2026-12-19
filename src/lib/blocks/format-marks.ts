import { Mark, mergeAttributes } from "@tiptap/core";

// Formatos extra del texto de un bloque: color de letra, resaltado y tamaño.
// Lo que se GUARDA es un nombre («danger», «large»), nunca un color ni una medida: el aspecto sale de
// las variables CSS del tema (globals.css, clases `fmt-*`). Así el tema de cada mundo los cambia
// y un texto viejo no queda con un color que ya no combina.

/** Nombres de color: cada uno es una variable del tema (--wiki-accent, --wiki-danger…). */
export const FORMAT_COLORS = ["accent", "link", "success", "warning", "danger", "muted"] as const;
export type FormatColor = (typeof FORMAT_COLORS)[number];

export const FORMAT_SIZES = ["small", "large", "huge"] as const;
export type FormatSize = (typeof FORMAT_SIZES)[number];

const isColor = (value: unknown): value is FormatColor =>
  typeof value === "string" && (FORMAT_COLORS as readonly string[]).includes(value);
const isSize = (value: unknown): value is FormatSize =>
  typeof value === "string" && (FORMAT_SIZES as readonly string[]).includes(value);

/** Una marca con un solo atributo de lista cerrada: lo desconocido no se dibuja (queda texto normal). */
function namedMark<T extends string>(config: {
  name: string;
  attr: string;
  dataAttr: string;
  prefix: string;
  valid: (value: unknown) => value is T;
}) {
  return Mark.create({
    name: config.name,
    addAttributes() {
      return {
        [config.attr]: {
          default: null,
          parseHTML: (element: HTMLElement) => {
            const value = element.getAttribute(config.dataAttr);
            return config.valid(value) ? value : null;
          },
          renderHTML: () => ({}),
        },
      };
    },
    parseHTML() {
      return [{ tag: `span[${config.dataAttr}]` }];
    },
    renderHTML({ mark, HTMLAttributes }) {
      const value = mark.attrs[config.attr];
      if (!config.valid(value)) return ["span", HTMLAttributes, 0];
      return [
        "span",
        mergeAttributes(HTMLAttributes, {
          class: `${config.prefix}-${value}`,
          [config.dataAttr]: value,
        }),
        0,
      ];
    },
  });
}

export const TextColor = namedMark({
  name: "textColor",
  attr: "color",
  dataAttr: "data-text-color",
  prefix: "fmt-color",
  valid: isColor,
});

export const Highlight = namedMark({
  name: "highlight",
  attr: "color",
  dataAttr: "data-highlight",
  prefix: "fmt-hl",
  valid: isColor,
});

export const TextSize = namedMark({
  name: "textSize",
  attr: "size",
  dataAttr: "data-text-size",
  prefix: "fmt-size",
  valid: isSize,
});

export const formatExtensions = [TextColor, Highlight, TextSize];
