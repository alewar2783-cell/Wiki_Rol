"use client";

import type { Editor } from "@tiptap/core";
import { useEffect, useRef, useState } from "react";
import { LinkIcon } from "@/components/icons/link";
import { XIcon } from "@/components/icons/x";
import { es } from "@/i18n/es";
import { type LinkSuggestion, type LinkTarget, locate, suggestLinks } from "@/lib/links/suggest";
import { listLinkTargets } from "@/server/actions/mentions";

const t = es.linkHelper;

type State =
  | { step: "closed" | "searching" | "failed" }
  | { step: "asking"; found: LinkSuggestion[]; at: number; linked: number };

/**
 * «Linkear páginas»: al terminar de escribir, busca en el texto nombres de otras tarjetas y pregunta una por una cuáles
 * enlazar. Así el grafo se conecta sin tener que escribir «@» en el momento.
 */
export function LinkHelper({
  worldId,
  pageId,
  editorsInOrder,
}: {
  worldId: string;
  pageId: string;
  /** Los bloques de texto de la página, en orden de lectura, con su editor. */
  editorsInOrder: () => { id: string; editor: Editor }[];
}) {
  const [state, setState] = useState<State>({ step: "closed" });
  const panel = useRef<HTMLElement>(null);
  const asking = state.step === "asking" ? state : null;
  const current = asking?.found[asking.at];
  const currentBlock = current?.blockId;

  // El párrafo por el que se pregunta queda a la vista y marcado
  useEffect(() => {
    if (!currentBlock) return;
    const row = document.getElementById(`b-${currentBlock}`);
    row?.scrollIntoView({ block: "center" });
    row?.setAttribute("data-linking", "");
    return () => row?.removeAttribute("data-linking");
  }, [currentBlock]);

  const start = async () => {
    setState({ step: "searching" });
    try {
      const targets = await listLinkTargets(worldId);
      if (!targets) return setState({ step: "failed" });
      const blocks = editorsInOrder().map(({ id, editor }) => ({ id, doc: editor.getJSON() }));
      setState({
        step: "asking",
        found: suggestLinks(blocks, targets, pageId),
        at: 0,
        linked: 0,
      });
      panel.current?.focus();
    } catch {
      setState({ step: "failed" });
    }
  };

  const next = (linked: number) =>
    asking && setState({ ...asking, at: asking.at + 1, linked: asking.linked + linked });

  const link = (target: LinkTarget) => {
    if (!current) return;
    const editor = editorsInOrder().find((one) => one.id === current.blockId)?.editor;
    // Se busca de nuevo: enlazar corre las posiciones, y se pudo seguir escribiendo
    const range = editor && locate(editor.getJSON(), current.text);
    if (!editor || !range) return next(0);
    editor
      .chain()
      .insertContentAt(range, {
        type: "mention",
        attrs: {
          page_id: target.id,
          title: target.title,
          icon: target.icon,
          // El texto queda como se escribió
          alias: current.text === target.title ? null : current.text,
        },
      })
      .run();
    next(1);
  };

  return (
    <>
      <button
        type="button"
        title={t.hint}
        disabled={state.step === "searching"}
        onClick={() => void start()}
        className="btn btn-sm h-7 max-md:h-11"
      >
        <LinkIcon size={12} /> {state.step === "searching" ? t.searching : t.button}
      </button>
      {(asking || state.step === "failed") && (
        <section
          ref={panel}
          tabIndex={-1}
          aria-label={t.button}
          onKeyDown={(event) => {
            if (event.key === "Escape") setState({ step: "closed" });
          }}
          className="border-wiki-border bg-wiki-panel rounded-wiki sticky top-2 z-30 flex w-full flex-col gap-3 border p-3 text-sm shadow-lg outline-none"
        >
          <header className="flex items-center gap-2">
            <h2 className="t-label flex-1">
              {asking && current ? t.progress(asking.at + 1, asking.found.length) : t.button}
            </h2>
            <button
              type="button"
              aria-label={t.close}
              title={t.close}
              onClick={() => setState({ step: "closed" })}
              className="hover:bg-wiki-hover rounded-wiki grid size-7 place-items-center max-md:size-11"
            >
              <XIcon size={14} />
            </button>
          </header>
          {current ? (
            <>
              <p className="text-wiki-soft break-words">
                …{current.before}
                <mark className="bg-wiki-selected text-wiki-text rounded px-1 font-bold">
                  {current.text}
                </mark>
                {current.after}…
              </p>
              {current.targets.some((target) => target.restricted) && (
                <p className="text-wiki-warning text-xs">{t.restricted}</p>
              )}
              <div className="flex flex-wrap gap-2">
                {current.targets.map((target) => (
                  <button
                    key={target.id}
                    type="button"
                    onClick={() => link(target)}
                    className="btn btn-sm btn-primary max-md:h-11"
                  >
                    {t.link(target.title)}
                    {current.targets.length > 1 && target.folder && ` (${target.folder})`}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => next(0)}
                  className="btn btn-sm btn-quiet max-md:h-11"
                >
                  {t.skip}
                </button>
              </div>
            </>
          ) : (
            <p role="status">
              {!asking
                ? t.failed
                : asking.found.length === 0
                  ? t.nothing
                  : t.finished(asking.linked)}
            </p>
          )}
        </section>
      )}
    </>
  );
}
