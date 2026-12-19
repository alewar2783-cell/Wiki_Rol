"use client";

import { CheckIcon } from "@/components/icons/check";
import { CircleNotchIcon } from "@/components/icons/circle-notch";
import { FloppyDiskIcon } from "@/components/icons/floppy-disk";
import { useEffect, useRef, useState } from "react";
import { es } from "@/i18n/es";

type Props = {
  /** Hay ediciones desde el último punto de guardado. */
  unsaved: boolean;
  /** Guarda un punto con ese nombre (puede ir vacío); devuelve el error, si lo hubo. */
  onSave: (label: string) => Promise<string | null>;
  /** Se incrementa cuando el editor pide guardar con Ctrl+S (sin nombre). */
  shortcutSignal: number;
};

// Botón "Guardar" (ED-13b): abre una ventanita para ponerle nombre al punto (opcional).
// Ctrl+S guarda directamente, sin preguntar el nombre.
export function SaveButton({ unsaved, onSave, shortcutSignal }: Props) {
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);

  const save = async (name: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const failure = await onSave(name);
    setBusy(false);
    if (failure) {
      setError(failure);
      return;
    }
    setOpen(false);
    setLabel("");
    setJustSaved(true);
  };
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });

  // Ctrl+S
  useEffect(() => {
    if (shortcutSignal > 0) void saveRef.current("");
  }, [shortcutSignal]);

  // El "✓ Punto guardado" se va solo a los pocos segundos
  useEffect(() => {
    if (!justSaved) return;
    const timer = setTimeout(() => setJustSaved(false), 2500);
    return () => clearTimeout(timer);
  }, [justSaved]);

  // Al abrir, el cursor va al nombre; clic fuera o Escape cierran
  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const close = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  return (
    <div ref={box} className="relative flex items-center gap-2">
      <span aria-live="polite" className="text-xs">
        {busy ? (
          <span className="text-wiki-muted flex items-center gap-1">
            <CircleNotchIcon size={12} className="animate-spin" /> {es.savePoints.saving}
          </span>
        ) : justSaved ? (
          <span className="text-wiki-success flex items-center gap-1">
            <CheckIcon size={12} /> {es.savePoints.savedOk}
          </span>
        ) : unsaved ? (
          <span className="text-wiki-accent flex items-center gap-1">
            <span className="bg-wiki-accent h-2 w-2 rounded-full" /> {es.savePoints.unsaved}
          </span>
        ) : null}
      </span>
      <button
        type="button"
        title={es.savePoints.saveHint}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={`rounded-wiki flex h-6 items-center gap-1 border px-2 text-xs font-bold ${
          unsaved
            ? "border-wiki-accent bg-wiki-accent text-wiki-bg"
            : "border-wiki-border text-wiki-muted hover:text-wiki-text"
        }`}
      >
        <FloppyDiskIcon size={12} /> {es.savePoints.save}
      </button>
      {open && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void save(label);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") setOpen(false);
          }}
          className="border-wiki-border bg-wiki-panel rounded-wiki absolute top-8 right-0 z-30 flex w-72 flex-col gap-2 border p-3 shadow-lg"
        >
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-wiki-muted">{es.savePoints.nameLabel}</span>
            <input
              ref={input}
              value={label}
              maxLength={100}
              onChange={(event) => setLabel(event.target.value)}
              placeholder={es.savePoints.namePlaceholder}
              className="border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1 text-sm"
            />
          </label>
          {error && <p className="text-wiki-danger text-xs">{error}</p>}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-wiki-muted hover:text-wiki-text text-xs"
            >
              {es.savePoints.cancel}
            </button>
            <button
              type="submit"
              disabled={busy}
              className="bg-wiki-accent text-wiki-bg rounded-wiki px-3 py-1 text-xs font-bold disabled:opacity-50"
            >
              {es.savePoints.confirm}
            </button>
          </div>
        </form>
      )}
      {!open && error && <span className="text-wiki-danger text-xs">{error}</span>}
    </div>
  );
}
