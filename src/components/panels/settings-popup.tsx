"use client";

import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { CaretLeftIcon } from "@/components/icons/caret-left";
import { ClockCounterClockwiseIcon } from "@/components/icons/clock-counter-clockwise";
import { DownloadSimpleIcon } from "@/components/icons/download-simple";
import type { IconComponent } from "@/components/icons/icon";
import { InfoIcon } from "@/components/icons/info";
import { PaletteIcon } from "@/components/icons/palette";
import { PuzzlePieceIcon } from "@/components/icons/puzzle-piece";
import { ScrollIcon } from "@/components/icons/scroll";
import { StackIcon } from "@/components/icons/stack";
import { SwordIcon } from "@/components/icons/sword";
import { TrashIcon } from "@/components/icons/trash";
import { UsersThreeIcon } from "@/components/icons/users-three";
import { es } from "@/i18n/es";
import { useIsSidePanel } from "./panel-context";
import { useWorkspace } from "./workspace";

// Ajustes del mundo como popup (mockup v3: cuelga del nombre del mundo, arriba a la izquierda, y mide lo que su contenido).
// La pantalla sigue siendo la dirección /ajustes (así se abre desde la barra, un enlace o una pestaña), pero lo dibuja
// encima de todo con un portal: el panel donde vive queda vacío detrás. Índice a la izquierda; en el celular se muestra el
// índice o el contenido, de a uno.

const t = es.settings.popup;

export type SettingsGroup = {
  id: string;
  label: string;
  /** Una línea debajo del título: qué es esta parte. */
  intro?: string;
  content: ReactNode;
  /** El contenido ya trae su propio título (Tema: el título va junto a «Elegir / Editar»). */
  ownTitle?: boolean;
  /** Va al pie del índice, separado por una línea (Papelera). */
  bottom?: boolean;
  /** Direcciones de antes (`?s=`) que llevan a este grupo. */
  aliases?: string[];
  /** El formulario que guarda el botón «Guardar» del pie (si el grupo tiene uno). */
  formId?: string;
};

// El ícono de cada grupo del índice (el servidor no puede pasar componentes: se eligen acá por el id)
const GROUP_ICONS: Record<string, IconComponent> = {
  general: InfoIcon,
  campanas: SwordIcon,
  miembros: UsersThreeIcon,
  reglas: ScrollIcon,
  moldes: StackIcon,
  expansiones: PuzzlePieceIcon,
  aspecto: PaletteIcon,
  datos: DownloadSimpleIcon,
  auditoria: ClockCounterClockwiseIcon,
  papelera: TrashIcon,
};

const noSubscription = () => () => {};

// Para que el contenido de un grupo lleve a otro («Cambiar imagen» → Aspecto) sin recargar
// `view` es una vista dentro del grupo (Aspecto: «editar»), con un número que cambia en cada pedido para poder repetirlo
type GroupNav = {
  goTo: (id: string, view?: string) => void;
  view: { name: string; seq: number } | null;
};
const GoToGroup = createContext<GroupNav>({ goTo: () => {}, view: null });
export const useGoToGroup = () => useContext(GoToGroup).goTo;
export const useGroupView = () => useContext(GoToGroup).view;

export function SettingsPopup({
  worldName,
  groups,
  initial,
}: {
  worldName: string;
  groups: SettingsGroup[];
  /** El grupo que se abre primero (`?s=` en la dirección: así un enlace lleva directo a «Miembros»). */
  initial?: string | undefined;
}) {
  const start = groups.find(
    (group) => initial && (group.id === initial || group.aliases?.includes(initial)),
  )?.id;
  const { state, close } = useWorkspace();
  const inSide = useIsSidePanel();
  const [current, setCurrent] = useState(start ?? groups[0]?.id ?? "");
  // En el celular se ve el índice o el contenido: arranca en el índice, salvo que la dirección pida un grupo
  const [showIndex, setShowIndex] = useState(start === undefined);
  const [view, setView] = useState<GroupNav["view"]>(null);
  const dialog = useRef<HTMLDivElement>(null);
  // El portal necesita document: recién en el navegador
  const mounted = useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );

  const closeMe = () => {
    // El panel donde vive la pantalla: el principal (0) o el lateral que tenga esta dirección
    const side = inSide ? state.side.findIndex((href) => /\/ajustes(?:[?#]|$)/.test(href)) : -1;
    close(side >= 0 ? side + 1 : 0);
  };

  useEffect(() => {
    if (!mounted) return;
    dialog.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeMe();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // closeMe cambia en cada dibujo; el atajo solo necesita existir mientras el popup está abierto
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted]);

  if (!mounted) return null;
  const active = groups.find((group) => group.id === current) ?? groups[0];

  const goTo = (id: string, name?: string) => {
    setCurrent(id);
    setShowIndex(false);
    if (name) setView((before) => ({ name, seq: (before?.seq ?? 0) + 1 }));
  };

  return createPortal(
    <GoToGroup value={{ goTo, view }}>
      <div className="fixed inset-0 z-[60] flex items-start px-2 pt-[3.25rem] pb-2 md:pt-[2.875rem]">
        <button
          type="button"
          aria-label={t.close}
          tabIndex={-1}
          onClick={closeMe}
          className="absolute inset-0 cursor-default bg-black/25"
        />
        <div
          ref={dialog}
          role="dialog"
          aria-modal="true"
          aria-label={`${es.settings.title}: ${worldName}`}
          tabIndex={-1}
          data-settings-popup
          className="wiki-float wiki-surface bg-wiki-canvas! touch-form relative flex max-h-full w-full max-w-[50rem] overflow-hidden outline-none! max-md:flex-col"
        >
          <nav
            aria-label={t.index}
            className={`border-wiki-line shrink-0 flex-col gap-px overflow-y-auto p-2 md:flex md:w-[14.25rem] md:border-r ${
              showIndex ? "flex" : "max-md:hidden"
            }`}
          >
            {groups.map((group) => {
              const Icon = GROUP_ICONS[group.id];
              return (
                <div
                  key={group.id}
                  className={group.bottom ? "border-wiki-line mt-1.5 border-t pt-1.5" : undefined}
                >
                  <button
                    type="button"
                    aria-current={group.id === active?.id ? "true" : undefined}
                    onClick={() => goTo(group.id)}
                    className="hover:bg-wiki-hover md:aria-[current]:bg-wiki-selected aria-[current]:text-wiki-text text-wiki-soft rounded-wiki flex min-h-11 w-full items-center gap-2 px-2.5 text-left text-[14px] md:text-[13.5px] font-semibold md:min-h-9"
                  >
                    {Icon && <Icon size={17} className="shrink-0" />}
                    {group.label}
                  </button>
                </div>
              );
            })}
            <button type="button" onClick={closeMe} className="btn mt-2 md:hidden">
              {t.cancel}
            </button>
          </nav>
          <div
            className={`min-w-0 flex-1 flex-col ${showIndex ? "hidden md:flex" : "flex"} min-h-0`}
          >
            {groups.map((group) => (
              <section
                key={group.id}
                aria-label={group.label}
                hidden={group.id !== active?.id}
                className={`@container/panel min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-4 pt-3.5 pb-4 md:px-[1.125rem] ${
                  group.id === active?.id ? "flex" : ""
                }`}
              >
                <button
                  type="button"
                  onClick={() => setShowIndex(true)}
                  className="btn btn-sm shrink-0 self-start md:hidden"
                >
                  <CaretLeftIcon size={15} />
                  {t.back}
                </button>
                {!group.ownTitle && (
                  <div className="mb-1">
                    <h3 className="text-[18px] leading-tight font-bold">{group.label}</h3>
                    {group.intro && (
                      <p className="text-wiki-muted mt-0.5 text-[12.5px]">{group.intro}</p>
                    )}
                  </div>
                )}
                {group.content}
              </section>
            ))}
            <footer className="border-wiki-line flex shrink-0 items-center gap-2 border-t px-3.5 py-2.5">
              <span className="text-wiki-muted mr-auto min-w-0 truncate text-[12.5px]">
                {t.footer(worldName)}
              </span>
              <button type="button" onClick={closeMe} className="btn btn-sm">
                {t.cancel}
              </button>
              {active?.formId && (
                <button type="submit" form={active.formId} className="btn btn-sm btn-primary">
                  {t.save}
                </button>
              )}
            </footer>
          </div>
        </div>
      </div>
    </GoToGroup>,
    document.body,
  );
}
