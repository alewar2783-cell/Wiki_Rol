"use client";

import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { es } from "@/i18n/es";
import type { WorldSheetItem } from "@/server/queries/sheets";
import { ApplyTemplateDialog } from "./apply-template-dialog";

const t = es.sheets.templates;

type Props = {
  worldSlug: string;
  templateId: string;
  templateName: string;
  /** Las fichas que usan la plantilla. */
  sheets: WorldSheetItem[];
  /** Las partidas con una sesión abierta. */
  livePlaythroughs: string[];
  /** También cambiaron las listas que las fichas leen en vivo. */
  listsChanged: boolean;
  onApplied: () => void;
  onClose: () => void;
};

/** Lo de adentro del cartel (sin la ventana, para poder probarlo). */
export function AskApplyView({
  existing,
  onExisting,
  ...props
}: Props & { existing: boolean; onExisting: (existing: boolean) => void }) {
  const name = useId();
  const choice = (value: boolean, label: string, hint: string): ReactNode => (
    <label className="border-wiki-glass-line rounded-wiki has-checked:border-wiki-accent has-checked:bg-wiki-selected flex cursor-pointer items-start gap-2.5 border px-3 py-2.5">
      <input
        type="radio"
        name={name}
        checked={existing === value}
        onChange={() => onExisting(value)}
        className="mt-1 shrink-0"
      />
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{label}</span>
        <span className="text-wiki-muted block text-[12.5px]">{hint}</span>
      </span>
    </label>
  );
  return (
    <>
      <div role="radiogroup" aria-label={t.askTitle(props.templateName)} className="grid gap-2">
        {choice(false, t.askNew, t.askNewHint)}
        {choice(true, t.askExisting(props.sheets.length), t.askExistingHint)}
      </div>
      {props.listsChanged && <p className="text-wiki-warning text-[12.5px]">{t.askLists}</p>}
      {existing ? (
        <ApplyTemplateDialog
          bare
          worldSlug={props.worldSlug}
          templateId={props.templateId}
          templateName={props.templateName}
          sheets={props.sheets}
          livePlaythroughs={props.livePlaythroughs}
          onApplied={props.onApplied}
          onClose={props.onClose}
        />
      ) : (
        <div className="flex justify-end">
          <button type="button" onClick={props.onClose} className="btn btn-primary">
            {t.askAccept}
          </button>
        </div>
      )}
    </>
  );
}

/**
 * El cartel de después de guardar: «Cambiaste la plantilla X. ¿Dónde lo aplico?». La plantilla ya está guardada, así que
 * cerrarlo (Escape) es lo mismo que «Solo en las tarjetas nuevas».
 */
export function AskApplyDialog(props: Props) {
  const { onClose } = props;
  const [existing, setExisting] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (!node.open) node.showModal();
    // La ventana de Ajustes también se cierra con Escape: que esta tecla no le llegue
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") event.stopPropagation();
    };
    node.addEventListener("keydown", onKey);
    return () => {
      node.removeEventListener("keydown", onKey);
      node.close();
    };
  }, []);

  return createPortal(
    <dialog
      ref={dialog}
      aria-labelledby={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="wiki-float text-wiki-text bg-wiki-canvas touch-form m-auto max-h-[calc(100dvh-1.5rem)] w-[min(30rem,calc(100vw-1rem))] max-w-none overflow-y-auto p-4 backdrop:bg-black/50"
    >
      <div className="flex flex-col gap-3">
        <h2 id={title} className="text-[16px] leading-snug font-bold break-words">
          {t.askTitle(props.templateName)}
        </h2>
        <AskApplyView {...props} existing={existing} onExisting={setExisting} />
      </div>
    </dialog>,
    document.body,
  );
}
