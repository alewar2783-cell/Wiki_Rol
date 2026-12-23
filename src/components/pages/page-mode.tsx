"use client";

import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { SETTLE_AUTOSAVE_EVENT } from "@/components/editor/editor-events";
import { CheckIcon } from "@/components/icons/check";
import { CircleNotchIcon } from "@/components/icons/circle-notch";
import { PencilSimpleIcon } from "@/components/icons/pencil-simple";
import { useRouter } from "@/components/panels/panel-context";
import { es } from "@/i18n/es";

// Quien puede editar una página entra leyéndola. «Editar» muestra los editores; «Listo» espera a que se guarde todo,
// pide la página de nuevo al servidor y recién entonces vuelve a lectura (así no aparece el texto viejo).

/** Si el servidor no contesta, se vuelve a lectura igual: lo escrito ya quedó guardado. */
const REFRESH_TIMEOUT_MS = 10_000;

type Mode = { editing: boolean; leaving: boolean; edit: () => void; finish: () => void };

const PageModeContext = createContext<Mode | null>(null);

function useMode(): Mode {
  const mode = useContext(PageModeContext);
  if (!mode) throw new Error("Falta PageModeProvider");
  return mode;
}

export function PageModeProvider({
  initialEditing,
  stamp,
  children,
}: {
  initialEditing: boolean;
  /** Un valor nuevo por cada dibujo del servidor: avisa que llegó la página al día. */
  stamp: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(initialEditing);
  const [saving, setSaving] = useState(false);
  /** El `stamp` que había al pedir la página de nuevo, o null si no se está saliendo. */
  const [leftAt, setLeftAt] = useState<string | null>(null);

  if (leftAt !== null && leftAt !== stamp) {
    setLeftAt(null);
    setEditing(false);
  }

  useEffect(() => {
    if (leftAt === null) return;
    const timer = setTimeout(() => {
      setLeftAt(null);
      setEditing(false);
    }, REFRESH_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [leftAt]);

  const finish = async () => {
    setSaving(true);
    // Un campo del recuadro de datos se guarda al salir de él
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    const pending: Promise<unknown>[] = [];
    window.dispatchEvent(new CustomEvent(SETTLE_AUTOSAVE_EVENT, { detail: pending }));
    const results = await Promise.all(pending).catch(() => [false]);
    setSaving(false);
    // Algo no se pudo guardar: se sigue editando, con el aviso del editor a la vista
    if (results.includes(false)) return;
    setLeftAt(stamp);
    router.refresh();
  };

  return (
    <PageModeContext.Provider
      value={{
        editing,
        leaving: saving || leftAt !== null,
        edit: () => setEditing(true),
        finish: () => void finish(),
      }}
    >
      {children}
    </PageModeContext.Provider>
  );
}

/** Lo que se ve leyendo o lo que se ve editando. */
export function PageModeSwitch({ read, edit }: { read: ReactNode; edit: ReactNode }) {
  const { editing, leaving } = useMode();
  if (!editing) return read;
  return (
    <div className="contents" inert={leaving}>
      {edit}
    </div>
  );
}

export function PageModeButton() {
  const { editing, leaving, edit, finish } = useMode();
  const label = editing ? es.pageHeader.done : es.pageHeader.edit;
  const Icon = leaving ? CircleNotchIcon : editing ? CheckIcon : PencilSimpleIcon;
  return (
    <button
      type="button"
      data-page-mode={editing ? "editing" : "reading"}
      aria-label={label}
      aria-busy={leaving}
      disabled={leaving}
      onClick={editing ? finish : edit}
      className="btn btn-sm text-wiki-text gap-1.5 px-2.5 pointer-coarse:min-h-11 pointer-coarse:min-w-11"
    >
      <Icon size={16} aria-hidden className={leaving ? "animate-spin" : undefined} />
      <span className="hidden pane-sm:inline">{label}</span>
    </button>
  );
}
