import { InputRule, type JSONContent, Node } from "@tiptap/core";
import Document from "@tiptap/extension-document";
import StarterKit from "@tiptap/starter-kit";
import type { DOMOutputSpec } from "@tiptap/pm/model";
import { HIDDEN_LABEL } from "@/lib/hidden-label";
import { formatExtensions } from "./format-marks";
import { pageHref } from "@/lib/page-path";
import { galleryIconHref, parsePageIcon } from "@/lib/theme/page-icon";

// Texto enriquecido DENTRO de un bloque (ADR-001): un único párrafo con marcas inline
// (negrita, cursiva, subrayado, tachado, código, enlace, y color, resaltado y tamaño de format-marks.ts) y saltos de línea con Shift+Enter.
// Títulos, listas, citas y código son TIPOS DE BLOQUE, no nodos de TipTap.
// La misma configuración se usa en el editor del GM y en la vista estática del jugador.

const SingleParagraphDocument = Document.extend({ content: "paragraph" });

/** Lo que ve quien no puede ver la página mencionada (S-02). Vive en su propio archivo (lo usan los mapas). */
export { HIDDEN_LABEL };

/** Datos de una mención tal como llegan del servidor (get_page_blocks, F3.1). */
export type MentionAttrs = {
  page_id: string | null;
  /** Título e ícono actuales: los pone el servidor al leer; nunca se guardan. */
  title: string | null;
  icon: string | null;
  /** Quien lee no ve la página: llega sin id ni título y se muestra "???" (NAV-08). */
  hidden: boolean | null;
  /**
   * Con "???": una firma opaca que solo el servidor sabe traducir a su página (F6.2). Así el
   * "???" sigue ahí al guardar el bloque, sin que el navegador sepa nunca qué página es.
   */
  ref: string | null;
  /** Solo el GM: la página está en la papelera. */
  trashed: boolean | null;
  /** Si apunta a un bloque concreto (NAV-09): su id y su texto actual ("Trasfondo"). */
  block_id: string | null;
  block_label: string | null;
  /** El texto con que se lee el enlace en vez del título: [[Mímicos|Mímico]]. */
  alias: string | null;
};

/** El alias si tiene; si no, "Aldric" o "Aldric › Trasfondo". */
const mentionLabel = (attrs: MentionAttrs) => {
  if (attrs.alias) return attrs.alias;
  const title = attrs.title ?? HIDDEN_LABEL;
  return attrs.block_label ? `${title} › ${attrs.block_label}` : title;
};

/**
 * Lo que va dentro del enlace de una mención: «🏰 Título» con emoji, un dibujo chico y el título con un ícono de la
 * galería o de imagen (F7), o solo el título. La base solo manda el ícono de lo que quien lee puede ver.
 */
function mentionContent(
  icon: string | null,
  label: string,
  worldSlug: string,
): (string | DOMOutputSpec)[] {
  const parsed = parsePageIcon(icon);
  if (parsed.kind === "emoji") return [`${parsed.text} ${label}`];
  if (parsed.kind === "gallery") {
    return [
      [
        "http://www.w3.org/2000/svg svg",
        { class: "mention-icon", "aria-hidden": "true" },
        ["use", { href: galleryIconHref(parsed.key) }],
      ],
      ` ${label}`,
    ];
  }
  if (parsed.kind === "image") {
    return [
      [
        "img",
        {
          class: "mention-icon",
          src: `/w/${worldSlug}/imagen/${parsed.assetId}?t=thumb`,
          alt: "",
          width: "20",
          height: "20",
          loading: "lazy",
        },
      ],
      ` ${label}`,
    ];
  }
  return [label];
}

/** Un atributo que se lee del servidor pero no se escribe en el HTML. */
const quietAttribute = (parse: (element: HTMLElement) => unknown = () => null) => ({
  default: null,
  parseHTML: parse,
  renderHTML: () => ({}),
});

/**
 * Mención a otra página (NAV-01, NAV-02, NAV-08): un nodo inline que guarda SOLO `page_id`
 * (la base descarta lo demás al guardar). Se dibuja como enlace con el título actual, o como
 * "???" sin enlace si quien lee no ve la página.
 */
export const Mention = Node.create<{ worldSlug: string }>({
  name: "mention",
  group: "inline",
  inline: true,
  atom: true,

  addOptions() {
    return { worldSlug: "" };
  },

  addAttributes() {
    return {
      page_id: quietAttribute((element) => element.getAttribute("data-mention-id")),
      title: quietAttribute((element) => element.getAttribute("data-mention-title")),
      icon: quietAttribute(),
      hidden: quietAttribute((element) =>
        element.hasAttribute("data-mention-hidden") ? true : null,
      ),
      ref: quietAttribute((element) => element.getAttribute("data-mention-ref")),
      block_id: quietAttribute((element) => element.getAttribute("data-mention-block")),
      block_label: quietAttribute((element) => element.getAttribute("data-mention-block-label")),
      alias: quietAttribute((element) => element.getAttribute("data-mention-alias")),
      trashed: quietAttribute(),
    };
  },

  parseHTML() {
    return [{ tag: "a[data-mention-id]" }, { tag: "span[data-mention-hidden]" }];
  },

  renderHTML({ node }) {
    const attrs = node.attrs as MentionAttrs;
    if (attrs.hidden || !attrs.page_id) {
      return [
        "span",
        {
          class: "mention mention-hidden",
          "data-mention-hidden": "",
          // al copiar y pegar dentro del editor, la firma viaja con el "???"
          ...(attrs.ref ? { "data-mention-ref": attrs.ref } : {}),
        },
        HIDDEN_LABEL,
      ];
    }
    const title = attrs.title ?? HIDDEN_LABEL;
    const label = mentionLabel(attrs);
    return [
      "a",
      {
        class: attrs.trashed ? "mention mention-trashed" : "mention",
        // una mención a un bloque lleva a ese bloque dentro de la página (NAV-09)
        href: `${pageHref(this.options.worldSlug, attrs.page_id)}${
          attrs.block_id ? `#b-${attrs.block_id}` : ""
        }`,
        "data-mention-id": attrs.page_id,
        "data-mention-title": title,
        // con alias, el nombre real de la página se lee al pasar el ratón
        ...(attrs.alias ? { "data-mention-alias": attrs.alias, title } : {}),
        ...(attrs.block_id
          ? {
              "data-mention-block": attrs.block_id,
              "data-mention-block-label": attrs.block_label ?? "",
            }
          : {}),
      },
      ...mentionContent(attrs.icon, label, this.options.worldSlug),
    ];
  },

  renderText({ node }) {
    const attrs = node.attrs as MentionAttrs;
    return attrs.hidden ? HIDDEN_LABEL : `@${mentionLabel(attrs)}`;
  },
});

/** Datos de un botón de tirada (DICE-03). */
export type DiceButtonAttrs = { label: string; formula: string };

/** "[Ataque con espada: 1d20 + @fuerza]" escrito en el texto → botón de tirada. */
export const DICE_BUTTON_RULE = /\[([^[\]:]{1,60}):\s*([^[\]]{1,200})\]$/;

/**
 * Botón de tirada dentro del texto (DICE-03): `[Ataque con espada: 1d20 + @fuerza]`. Se dibuja
 * como un botón con su etiqueta; al pulsarlo tira (lo escucha el panel de dados de la página,
 * src/components/dice). Las variables se leen de la página donde está (SHEET-09).
 */
export const DiceButton = Node.create({
  name: "dice_button",
  group: "inline",
  inline: true,
  atom: true,

  addAttributes() {
    return {
      label: {
        default: "",
        parseHTML: (element) => element.getAttribute("data-dice-label") ?? "",
        renderHTML: () => ({}),
      },
      formula: {
        default: "",
        parseHTML: (element) => element.getAttribute("data-dice-formula") ?? "",
        renderHTML: () => ({}),
      },
    };
  },

  parseHTML() {
    return [{ tag: "button[data-dice-formula]" }];
  },

  renderHTML({ node }) {
    const { label, formula } = node.attrs as DiceButtonAttrs;
    return [
      "button",
      {
        type: "button",
        class: "dice-button",
        "data-dice-label": label,
        "data-dice-formula": formula,
        "aria-label": `${label}: ${formula}`,
        title: formula,
      },
      label,
    ];
  },

  renderText({ node }) {
    const { label, formula } = node.attrs as DiceButtonAttrs;
    return `[${label}: ${formula}]`;
  },

  addInputRules() {
    return [
      // (nodeInputRule solo cambiaría el primer grupo; aquí se cambia el [ … ] entero)
      new InputRule({
        find: DICE_BUTTON_RULE,
        handler: ({ state, range, match }) => {
          const label = match[1]?.trim();
          const formula = match[2]?.trim();
          if (!label || !formula) return null;
          state.tr.replaceWith(range.from, range.to, this.type.create({ label, formula }));
        },
      }),
    ];
  },
});

/** Las extensiones del texto de un bloque; las menciones enlazan dentro de ese mundo. */
export const richTextExtensions = (worldSlug: string) => [
  SingleParagraphDocument,
  Mention.configure({ worldSlug }),
  DiceButton,
  ...formatExtensions,
  StarterKit.configure({
    document: false,
    blockquote: false,
    bulletList: false,
    orderedList: false,
    listItem: false,
    listKeymap: false,
    codeBlock: false,
    heading: false,
    horizontalRule: false,
    dropcursor: false,
    gapcursor: false,
    trailingNode: false,
    undoRedo: false, // el historial es de la página entera (F2.3, src/lib/blocks/history.ts)
    link: { openOnClick: false, autolink: true, protocols: ["http", "https"] },
  }),
];

export const emptyDoc: JSONContent = { type: "doc", content: [{ type: "paragraph" }] };

/** El documento de un bloque de texto, o uno vacío si no tiene (o no es válido). */
export function docOf(content: Record<string, unknown>): JSONContent {
  const rich = content.rich as JSONContent | undefined;
  return rich?.type === "doc" ? rich : emptyDoc;
}

/** Texto plano de un documento (para saber si un bloque está vacío). Una mención cuenta como texto. */
export function plainText(doc: JSONContent): string {
  if (typeof doc.text === "string") return doc.text;
  if (doc.type === "dice_button") {
    const attrs = (doc.attrs ?? {}) as Partial<DiceButtonAttrs>;
    return `[${attrs.label ?? ""}: ${attrs.formula ?? ""}]`;
  }
  if (doc.type === "mention") {
    const attrs = (doc.attrs ?? {}) as Partial<MentionAttrs>;
    if (attrs.hidden) return HIDDEN_LABEL;
    if (attrs.alias) return attrs.alias;
    return `@${attrs.title ?? "…"}${attrs.block_label ? ` › ${attrs.block_label}` : ""}`;
  }
  return (doc.content ?? []).map(plainText).join("");
}
