"use client";

import type { Editor } from "@tiptap/core";
import { type ReactNode, useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CodeIcon } from "@/components/icons/code";
import { EraserIcon } from "@/components/icons/eraser";
import { HighlighterIcon } from "@/components/icons/highlighter";
import { LinkIcon } from "@/components/icons/link";
import { PlusIcon } from "@/components/icons/plus";
import { TextAaIcon } from "@/components/icons/text-aa";
import { TextBIcon } from "@/components/icons/text-b";
import { TextItalicIcon } from "@/components/icons/text-italic";
import { TextStrikethroughIcon } from "@/components/icons/text-strikethrough";
import { TextUnderlineIcon } from "@/components/icons/text-underline";
import { es } from "@/i18n/es";
import { FORMAT_COLORS, FORMAT_SIZES } from "@/lib/blocks/format-marks";
import { normalizeLinkHref } from "@/lib/blocks/format-link";

// La barra de formato (como la de Notion): aparece sobre el texto seleccionado. En el móvil (pantalla
// táctil) se pega encima del teclado y se ve siempre que escribes, porque seleccionar con el dedo es incómodo.

type Panel = "color" | "highlight" | "size" | "link" | null;

const MARGIN = 8;

/** Pantalla táctil o estrecha: la barra va fija sobre el teclado en vez de flotar junto al texto. */
function useDocked() {
  const [docked, setDocked] = useState(false);
  useEffect(() => {
    const queries = [
      window.matchMedia("(pointer: coarse)"),
      window.matchMedia("(max-width: 767px)"),
    ];
    const update = () => setDocked(queries.some((query) => query.matches));
    update();
    for (const query of queries) query.addEventListener("change", update);
    return () => {
      for (const query of queries) query.removeEventListener("change", update);
    };
  }, []);
  return docked;
}

export function FormatBar({
  editor,
  onInsert,
}: {
  editor: Editor | null;
  /** Solo en la barra del móvil: añadir un bloque debajo (el «+» del margen no cabe con el dedo). */
  onInsert?: () => void;
}) {
  const docked = useDocked();
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const [panel, setPanel] = useState<Panel>(null);
  const [linkText, setLinkText] = useState("");
  const [linkError, setLinkError] = useState(false);
  const [style, setStyle] = useState<{ left?: number; top?: number; bottom?: number } | null>(null);
  const barRef = useRef<HTMLDivElement>(null);

  // Se redibuja con cada cambio de selección, de marcas o de foco (para marcar los botones activos)
  useEffect(() => {
    if (!editor) return;
    // al mover la selección o salir del bloque se cierra el panel abierto (el del enlace espera a salir de la barra)
    const onSelection = () => setPanel(null);
    const onBlur = () => {
      setPanel((current) => (current === "link" ? current : null));
      rerender();
    };
    editor.on("transaction", rerender);
    editor.on("focus", rerender);
    editor.on("blur", onBlur);
    editor.on("selectionUpdate", onSelection);
    return () => {
      editor.off("transaction", rerender);
      editor.off("focus", rerender);
      editor.off("blur", onBlur);
      editor.off("selectionUpdate", onSelection);
    };
  }, [editor]);

  const selection = editor?.state.selection;
  const hasRange = !!selection && !selection.empty;
  const focused = !!editor?.isFocused;
  // Con el panel de enlace abierto, el campo de texto le quita el foco al editor: la barra se queda
  const visible =
    !!editor && editor.isEditable && (focused || panel === "link") && (hasRange || docked);

  const from = selection?.from ?? 0;
  const to = selection?.to ?? 0;
  useLayoutEffect(() => {
    if (!visible || !editor) return;
    const place = () => {
      if (docked) {
        const viewport = window.visualViewport;
        // el teclado del móvil no achica la ventana, solo la parte visible: la barra sube con él
        const bottom = viewport ? window.innerHeight - viewport.height - viewport.offsetTop : 0;
        setStyle({ bottom: Math.max(0, bottom) });
        return;
      }
      const bar = barRef.current;
      if (!bar) return;
      const start = editor.view.coordsAtPos(from);
      const end = editor.view.coordsAtPos(to);
      const width = bar.offsetWidth;
      const height = bar.offsetHeight;
      const center = (start.left + end.right) / 2;
      const left = Math.min(
        Math.max(MARGIN, center - width / 2),
        window.innerWidth - width - MARGIN,
      );
      const above = Math.min(start.top, end.top) - height - MARGIN;
      const top = above >= MARGIN ? above : Math.max(end.bottom, start.bottom) + MARGIN;
      setStyle({ left, top });
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    window.visualViewport?.addEventListener("resize", place);
    window.visualViewport?.addEventListener("scroll", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("scroll", place);
    };
  }, [visible, docked, editor, from, to, panel]);

  if (!editor || !visible || typeof document === "undefined") return null;

  const run = (action: (chain: ReturnType<Editor["chain"]>) => ReturnType<Editor["chain"]>) =>
    action(editor.chain().focus()).run();
  const togglePanel = (next: Exclude<Panel, null>) => {
    if (next === "link") {
      setLinkText(String(editor.getAttributes("link").href ?? ""));
      setLinkError(false);
    }
    setPanel((current) => (current === next ? null : next));
  };

  const text = es.blocks.formatBar;
  const currentColor = editor.getAttributes("textColor").color as string | undefined;
  const currentHighlight = editor.getAttributes("highlight").color as string | undefined;
  const currentSize = editor.getAttributes("textSize").size as string | undefined;

  const applyLink = () => {
    const href = normalizeLinkHref(linkText);
    if (!href) {
      setLinkError(true);
      return;
    }
    setPanel(null);
    run((chain) => chain.extendMarkRange("link").setLink({ href }));
  };

  const bar = (
    <div
      ref={barRef}
      role="toolbar"
      aria-label={text.label}
      // mousedown: que pulsar la barra no le quite la selección al texto
      onMouseDown={(event) => {
        if (!(event.target instanceof HTMLInputElement)) event.preventDefault();
      }}
      style={{ position: "fixed", zIndex: 60, ...style }}
      className={
        docked
          ? "border-wiki-border bg-wiki-panel inset-x-0 border-t pb-[env(safe-area-inset-bottom)] shadow-lg"
          : "border-wiki-border bg-wiki-panel rounded-wiki max-w-[calc(100vw-1rem)] border shadow-lg"
      }
    >
      {panel && (
        <div className="border-wiki-border flex flex-wrap items-center gap-1 border-b p-1.5">
          {panel === "color" && (
            <>
              <Swatch
                label={text.none}
                active={!currentColor}
                onClick={() => run((chain) => chain.unsetMark("textColor"))}
              >
                <span className="text-wiki-text">A</span>
              </Swatch>
              {FORMAT_COLORS.map((color) => (
                <Swatch
                  key={color}
                  label={text.colors[color] ?? color}
                  active={currentColor === color}
                  onClick={() => run((chain) => chain.setMark("textColor", { color }))}
                >
                  <span className={`fmt-color-${color} font-bold`}>A</span>
                </Swatch>
              ))}
            </>
          )}
          {panel === "highlight" && (
            <>
              <Swatch
                label={text.none}
                active={!currentHighlight}
                onClick={() => run((chain) => chain.unsetMark("highlight"))}
              >
                <span className="text-wiki-text">A</span>
              </Swatch>
              {FORMAT_COLORS.map((color) => (
                <Swatch
                  key={color}
                  label={text.colors[color] ?? color}
                  active={currentHighlight === color}
                  onClick={() => run((chain) => chain.setMark("highlight", { color }))}
                >
                  <span className={`fmt-hl-${color} text-wiki-text px-1.5 font-bold`}>A</span>
                </Swatch>
              ))}
            </>
          )}
          {panel === "size" &&
            ["small", "normal", ...FORMAT_SIZES.filter((size) => size !== "small")].map((size) => (
              <button
                key={size}
                type="button"
                aria-pressed={(currentSize ?? "normal") === size}
                onClick={() =>
                  run((chain) =>
                    size === "normal"
                      ? chain.unsetMark("textSize")
                      : chain.setMark("textSize", { size }),
                  )
                }
                className={`rounded-wiki hover:bg-wiki-hover min-h-9 px-3 text-sm [@media(pointer:coarse)]:min-h-11 ${
                  (currentSize ?? "normal") === size
                    ? "bg-wiki-selected text-wiki-accent"
                    : "text-wiki-text"
                }`}
              >
                {text.sizes[size] ?? size}
              </button>
            ))}
          {panel === "link" && (
            <form
              className="flex w-full min-w-64 items-center gap-1"
              onSubmit={(event) => {
                event.preventDefault();
                applyLink();
              }}
            >
              <input
                value={linkText}
                onChange={(event) => {
                  setLinkText(event.target.value);
                  setLinkError(false);
                }}
                placeholder={text.linkPlaceholder}
                aria-label={text.link}
                aria-invalid={linkError}
                inputMode="url"
                autoFocus
                onBlur={(event) => {
                  // salir de la barra (no ir a un botón de ella) cierra el panel del enlace
                  if (!barRef.current?.contains(event.relatedTarget)) setPanel(null);
                }}
                className="border-wiki-border bg-wiki-bg rounded-wiki min-h-9 min-w-0 flex-1 border px-2 text-sm [@media(pointer:coarse)]:min-h-11"
              />
              <button
                type="submit"
                className="bg-wiki-accent text-wiki-bg rounded-wiki min-h-9 px-3 text-sm font-bold [@media(pointer:coarse)]:min-h-11"
              >
                {text.linkApply}
              </button>
              {editor.isActive("link") && (
                <button
                  type="button"
                  onClick={() => {
                    setPanel(null);
                    run((chain) => chain.extendMarkRange("link").unsetLink());
                  }}
                  className="hover:bg-wiki-hover rounded-wiki min-h-9 px-2 text-sm [@media(pointer:coarse)]:min-h-11"
                >
                  {text.linkRemove}
                </button>
              )}
              {linkError && (
                <p role="alert" className="text-wiki-danger basis-full text-xs">
                  {text.linkInvalid}
                </p>
              )}
            </form>
          )}
        </div>
      )}
      <div className="flex items-center gap-0.5 overflow-x-auto p-1">
        {docked && onInsert && (
          <>
            <Tool label={es.blocks.add} active={false} onClick={onInsert}>
              <PlusIcon size={18} />
            </Tool>
            <Divider />
          </>
        )}
        <Tool
          label={text.bold}
          active={editor.isActive("bold")}
          onClick={() => run((chain) => chain.toggleBold())}
        >
          <TextBIcon size={18} />
        </Tool>
        <Tool
          label={text.italic}
          active={editor.isActive("italic")}
          onClick={() => run((chain) => chain.toggleItalic())}
        >
          <TextItalicIcon size={18} />
        </Tool>
        <Tool
          label={text.underline}
          active={editor.isActive("underline")}
          onClick={() => run((chain) => chain.toggleUnderline())}
        >
          <TextUnderlineIcon size={18} />
        </Tool>
        <Tool
          label={text.strike}
          active={editor.isActive("strike")}
          onClick={() => run((chain) => chain.toggleStrike())}
        >
          <TextStrikethroughIcon size={18} />
        </Tool>
        <Tool
          label={text.code}
          active={editor.isActive("code")}
          onClick={() => run((chain) => chain.toggleCode())}
        >
          <CodeIcon size={18} />
        </Tool>
        <Divider />
        <Tool
          label={text.color}
          active={panel === "color" || !!currentColor}
          onClick={() => togglePanel("color")}
        >
          <TextAaIcon size={18} />
        </Tool>
        <Tool
          label={text.highlight}
          active={panel === "highlight" || !!currentHighlight}
          onClick={() => togglePanel("highlight")}
        >
          <HighlighterIcon size={18} />
        </Tool>
        <Tool
          label={text.size}
          active={panel === "size" || !!currentSize}
          onClick={() => togglePanel("size")}
        >
          <span className="text-sm leading-none font-bold">
            T<span className="text-[0.6rem]">T</span>
          </span>
        </Tool>
        <Tool
          label={text.link}
          active={panel === "link" || editor.isActive("link")}
          onClick={() => togglePanel("link")}
        >
          <LinkIcon size={18} />
        </Tool>
        <Divider />
        <Tool
          label={text.clear}
          active={false}
          onClick={() => run((chain) => chain.unsetAllMarks())}
        >
          <EraserIcon size={18} />
        </Tool>
      </div>
    </div>
  );
  return createPortal(bar, document.body);
}

function Tool({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-wiki hover:bg-wiki-hover flex h-9 w-9 shrink-0 items-center justify-center [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11 ${
        active ? "bg-wiki-selected text-wiki-accent" : "text-wiki-text"
      }`}
    >
      {children}
    </button>
  );
}

function Swatch({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-wiki hover:bg-wiki-hover flex h-9 min-w-9 items-center justify-center border text-base [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:min-w-11 ${
        active ? "border-wiki-accent" : "border-transparent"
      }`}
    >
      {children}
    </button>
  );
}

function Divider() {
  return <span aria-hidden className="bg-wiki-border mx-0.5 h-5 w-px shrink-0" />;
}
