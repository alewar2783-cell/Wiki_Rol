"use client";

import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { CaretLeftIcon } from "@/components/icons/caret-left";
import { DownloadSimpleIcon } from "@/components/icons/download-simple";
import { FlagIcon } from "@/components/icons/flag";
import { GearSixIcon } from "@/components/icons/gear-six";
import type { IconComponent } from "@/components/icons/icon";
import { PaletteIcon } from "@/components/icons/palette";
import { ScrollIcon } from "@/components/icons/scroll";
import { StackIcon } from "@/components/icons/stack";
import { UserIcon } from "@/components/icons/user";
import { UsersThreeIcon } from "@/components/icons/users-three";
import { WarningIcon } from "@/components/icons/warning";
import { XIcon } from "@/components/icons/x";
import { es } from "@/i18n/es";
import { useIsSidePanel } from "./panel-context";
import { useWorkspace } from "./workspace";

// Ajustes del mundo como popup (sistema v2, decisión del dueño: «nunca en el panel central»). La pantalla sigue siendo la
// dirección /ajustes (así se abre desde la barra, un enlace o una pestaña), pero lo dibuja encima de todo con un portal:
// el panel donde vive queda vacío detrás. Índice a la izquierda; en el celular ocupa la pantalla y muestra el índice o el
// contenido de a uno.

const t = es.settings.popup;

export type SettingsGroup = {
  id: string;
  label: string;
  content: ReactNode;
  danger?: boolean;
  /** El formulario que guarda el botón «Guardar» del pie (si el grupo tiene uno). */
  formId?: string;
};

// El ícono de cada grupo del índice (el servidor no puede pasar componentes: se eligen acá por el id)
const GROUP_ICONS: Record<string, IconComponent> = {
  general: GearSixIcon,
  campanas: FlagIcon,
  personajes: UserIcon,
  miembros: UsersThreeIcon,
  reglas: ScrollIcon,
  moldes: StackIcon,
  aspecto: PaletteIcon,
  datos: DownloadSimpleIcon,
  peligro: WarningIcon,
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
  title,
  groups,
  initial,
}: {
  title: string;
  groups: SettingsGroup[];
  /** El grupo que se abre primero (`?s=` en la dirección: así un enlace lleva directo a «Miembros»). */
  initial?: string | undefined;
}) {
  const start = groups.find((group) => group.id === initial)?.id;
  const { state, close } = useWorkspace();
  const inSide = useIsSidePanel();
  const [current, setCurrent] = useState(start ?? groups[0]?.id ?? "");
  // En el celular se ve el índice o el contenido: arranca en el índice, salvo que la dirección pida un grupo
  const [showIndex, setShowIndex] = useState(start === undefined);
  const [view, setView] = useState<GroupNav["view"]>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const titleId = useId();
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
      <div className="fixed inset-0 z-[60] flex items-start justify-center md:p-6 md:pt-16">
        <button
          type="button"
          aria-label={t.close}
          tabIndex={-1}
          onClick={closeMe}
          className="absolute inset-0 cursor-default bg-black/55"
        />
        <div
          ref={dialog}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          data-settings-popup
          className="wiki-float wiki-surface relative flex h-dvh w-full flex-col overflow-hidden outline-none max-md:rounded-none max-md:bg-wiki-glass-strong md:h-auto md:max-h-[calc(100dvh-6rem)] md:max-w-5xl"
        >
          <header className="border-wiki-line flex h-13 shrink-0 items-center gap-2 border-b px-3">
            {!showIndex && (
              <button
                type="button"
                onClick={() => setShowIndex(true)}
                className="btn btn-sm md:hidden"
              >
                <CaretLeftIcon size={15} />
                {t.back}
              </button>
            )}
            <h2 id={titleId} className="truncate text-[15px] font-bold">
              {title}
            </h2>
            <button
              type="button"
              onClick={closeMe}
              aria-label={t.close}
              title={t.close}
              className="text-wiki-muted hover:bg-wiki-hover hover:text-wiki-text rounded-wiki ml-auto grid size-11 place-items-center md:size-9"
            >
              <XIcon size={18} />
            </button>
          </header>
          <div className="flex min-h-0 flex-1">
            <nav
              aria-label={t.index}
              className={`border-wiki-line shrink-0 flex-col gap-0.5 overflow-y-auto p-2 max-md:w-full md:flex md:w-56 md:border-r ${
                showIndex ? "flex" : "max-md:hidden"
              }`}
            >
              {groups.map((group) => (
                <button
                  key={group.id}
                  type="button"
                  aria-current={group.id === active?.id ? "true" : undefined}
                  onClick={() => {
                    setCurrent(group.id);
                    setShowIndex(false);
                  }}
                  className={`hover:bg-wiki-hover aria-[current]:bg-wiki-selected aria-[current]:text-wiki-text rounded-wiki flex min-h-11 items-center gap-2.5 px-3 text-left text-[14px] font-semibold md:min-h-9 ${
                    group.danger ? "text-wiki-danger mt-auto" : "text-wiki-soft"
                  }`}
                >
                  {(() => {
                    const Icon = GROUP_ICONS[group.id];
                    return Icon && <Icon size={17} className="shrink-0" />;
                  })()}
                  {group.label}
                </button>
              ))}
            </nav>
            <div className={`min-w-0 flex-1 flex-col ${showIndex ? "hidden md:flex" : "flex"}`}>
              {groups.map((group) => (
                <section
                  key={group.id}
                  aria-label={group.label}
                  hidden={group.id !== active?.id}
                  className={`@container/panel min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 md:p-6 ${
                    group.id === active?.id ? "flex" : ""
                  }`}
                >
                  <h3 className="text-[19px] font-bold">{group.label}</h3>
                  {group.content}
                </section>
              ))}
              <footer className="border-wiki-line flex shrink-0 justify-end gap-2 border-t px-4 py-3">
                <button type="button" onClick={closeMe} className="btn">
                  {t.cancel}
                </button>
                {active?.formId && (
                  <button type="submit" form={active.formId} className="btn btn-primary">
                    {t.save}
                  </button>
                )}
              </footer>
            </div>
          </div>
        </div>
      </div>
    </GoToGroup>,
    document.body,
  );
}
