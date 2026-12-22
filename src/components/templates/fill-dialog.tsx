"use client";

import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { es } from "@/i18n/es";
import type { FillPreview } from "@/lib/templates/fill";

const t = es.pageTemplates.fill;

type Props = {
  templateName: string;
  /** Las páginas que salieron de la plantilla y los datos que le faltan a cada una. */
  pages: FillPreview[];
  pending: boolean;
  error: string | null;
  /** Guardar la plantilla; con ids, además agrega lo que falta en esas páginas. */
  onSave: (pageIds: string[]) => void;
  onClose: () => void;
};

/** Lo de adentro del cartel (sin la ventana, para poder probarlo). */
export function FillView({
  existing,
  onExisting,
  chosen,
  onChosen,
  ...props
}: Omit<Props, "onSave"> & {
  existing: boolean;
  onExisting: (existing: boolean) => void;
  chosen: ReadonlySet<string>;
  onChosen: (chosen: Set<string>) => void;
}) {
  const group = useId();
  const missing = props.pages.filter((page) => page.missing.length > 0);
  const upToDate = props.pages.length - missing.length;
  const choice = (value: boolean, label: string, hint: string): ReactNode => (
    <label className="border-wiki-glass-line rounded-wiki has-checked:border-wiki-accent has-checked:bg-wiki-selected flex cursor-pointer items-start gap-2.5 border px-3 py-2.5">
      <input
        type="radio"
        name={group}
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
  const toggle = (id: string) => {
    const next = new Set(chosen);
    if (!next.delete(id)) next.add(id);
    onChosen(next);
  };
  return (
    <>
      <div role="radiogroup" aria-label={t.title(props.templateName)} className="grid gap-2">
        {choice(false, t.onlyNew, t.onlyNewHint)}
        {choice(true, t.existing(missing.length), t.existingHint)}
      </div>
      {existing && (
        <fieldset className="flex min-w-0 flex-col gap-1.5">
          <legend className="text-wiki-muted mb-1 text-[12.5px] font-semibold">{t.preview}</legend>
          <ul className="border-wiki-line flex max-h-64 flex-col overflow-y-auto border-y py-1">
            {missing.map((page) => (
              <li key={page.id}>
                <label className="flex cursor-pointer items-start gap-2.5 py-1.5 text-sm max-md:min-h-11">
                  <input
                    type="checkbox"
                    checked={chosen.has(page.id)}
                    onChange={() => toggle(page.id)}
                    className="mt-1 shrink-0"
                  />
                  <span className="min-w-0">
                    <span className="block break-words">{page.title}</span>
                    <span className="text-wiki-muted block text-[12.5px] break-words">
                      {page.missing.map((label) => `+ ${label}`).join(", ")}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {upToDate > 0 && <p className="text-wiki-muted text-[12.5px]">{t.upToDate(upToDate)}</p>}
        </fieldset>
      )}
      {props.error && (
        <p role="alert" className="text-wiki-danger text-sm">
          {props.error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={props.onClose} className="btn">
          {es.pageTemplates.cancel}
        </button>
        <button
          type="submit"
          disabled={props.pending || (existing && chosen.size === 0)}
          className="btn btn-primary"
        >
          {props.pending
            ? es.pageTemplates.saving
            : existing
              ? t.saveAndAdd(chosen.size)
              : es.pageTemplates.saveTemplate}
        </button>
      </div>
    </>
  );
}

/** «¿Dónde lo aplico?», antes de guardar una plantilla que ya usan páginas. Cerrarlo no guarda nada. */
export function FillDialog(props: Props) {
  const { onClose, onSave } = props;
  const [existing, setExisting] = useState(false);
  const [chosen, setChosen] = useState<Set<string>>(
    () => new Set(props.pages.filter((page) => page.missing.length > 0).map((page) => page.id)),
  );
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (!node.open) node.showModal();
    // Lo de atrás (un cajón, la ventana de Ajustes) también se cierra con Escape: que esta tecla no le llegue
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
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          // El portal no corta los eventos de React: que no se envíe también el formulario de afuera
          event.stopPropagation();
          onSave(existing ? [...chosen] : []);
        }}
      >
        <h2 id={title} className="text-[16px] leading-snug font-bold break-words">
          {t.title(props.templateName)}
        </h2>
        <FillView
          {...props}
          existing={existing}
          onExisting={setExisting}
          chosen={chosen}
          onChosen={setChosen}
        />
      </form>
    </dialog>,
    document.body,
  );
}
