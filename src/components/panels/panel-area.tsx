"use client";

import {
  Fragment,
  type DragEvent,
  type ReactNode,
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AppWindowIcon } from "@/components/icons/app-window";
import { ArrowSquareOutIcon } from "@/components/icons/arrow-square-out";
import { ArrowsInSimpleIcon } from "@/components/icons/arrows-in-simple";
import { ArrowsOutSimpleIcon } from "@/components/icons/arrows-out-simple";
import { DotsThreeIcon } from "@/components/icons/dots-three";
import { GraphIcon } from "@/components/icons/graph";
import { ImageIcon } from "@/components/icons/image";
import { LightningIcon } from "@/components/icons/lightning";
import { XIcon } from "@/components/icons/x";
import {
  IconButton,
  Menu,
  menuIconTrigger,
  MenuOption,
  MenuSeparator,
} from "@/components/shell/ui";
import { es } from "@/i18n/es";
import { cardFromDrag, dragsCard } from "@/lib/panels/drag";
import { PANEL_REQUEST } from "@/lib/panels/request";
import { parsePanelHref, samePanel } from "@/lib/panels/routes";
import { resizePair } from "@/lib/panels/workspace";
import { sheetImportPath } from "@/lib/sheet-path";
import { SavedFirst } from "@/components/offline/saved-first";
import { loadPanel } from "@/server/actions/panels";
import { KIND_ICONS } from "./card-icon";
import { EmptyCenter, type EmptyCreate } from "./empty-center";
import { PanelBoundary } from "./panel-boundary";
import { SidePanelProvider } from "./panel-context";
import { PanelLinks } from "./panel-links";
import { useWorkspace } from "./workspace";

/** El centro de la pantalla: el panel principal (lo que dice la dirección) y los que se abren al lado. */
export function PanelArea({
  banner,
  create,
  children,
}: {
  banner?: ReactNode;
  create?: EmptyCreate | null;
  children: ReactNode;
}) {
  const { state, main, isHome, worldSlug } = useWorkspace();
  const side = isHome ? [] : state.side;
  const active = Math.min(state.active, side.length);
  const alone = side.length === 0;
  const mainKey = parsePanelHref(worldSlug, main)?.key ?? main;
  const showEmpty = isHome && state.empty;

  // Al cambiar de pantalla, el panel arranca desde arriba (con un ancla, la acomoda el navegador)
  const scroller = useRef<HTMLElement>(null);
  const lastKey = useRef(mainKey);
  useEffect(() => {
    if (lastKey.current === mainKey) return;
    lastKey.current = mainKey;
    if (!window.location.hash) scroller.current?.scrollTo(0, 0);
  }, [mainKey]);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col md:gap-2">
      <PanelLinks />
      {banner}
      <div className="flex min-h-0 flex-1 md:gap-2 md:overflow-x-auto">
        <Frame index={0} href={main} active={active === 0} alone={alone} bare={isHome}>
          <main
            ref={scroller}
            id="contenido"
            data-panel-scroll
            tabIndex={-1}
            className={`${body} ${isHome ? "md:pt-6" : ""}`}
          >
            {showEmpty ? <EmptyCenter create={create ?? null} /> : children}
          </main>
        </Frame>
        {side.map((href, i) => (
          <Fragment key={i}>
            <ResizeHandle index={i} count={side.length + 1} />
            <Frame index={i + 1} href={href} active={active === i + 1} alone={false}>
              <SidePanel
                key={parsePanelHref(worldSlug, href)?.key ?? href}
                href={href}
                index={i + 1}
              />
            </Frame>
          </Fragment>
        ))}
      </div>
    </div>
  );
}

// `panel` es el contenedor que miden los cortes `pane-sm:`, `pane-md:`… de las pantallas (globals.css)
// (scroll-pb: al llegar con el teclado, nada queda debajo de los botones flotantes)
const body =
  "@container/panel relative scroll-pb-24 min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-8 outline-none md:px-6 md:pt-1";

function Frame({
  index,
  href,
  active,
  alone,
  bare = false,
  children,
}: {
  index: number;
  href: string;
  active: boolean;
  alone: boolean;
  bare?: boolean;
  children: ReactNode;
}) {
  const { state, update, open, worldSlug, card } = useWorkspace();
  const [over, setOver] = useState(false);
  const kind = parsePanelHref(worldSlug, href)?.kind ?? "page";
  const title = card(href)?.title ?? es.panels.kinds[kind];
  const hidden = active ? "flex" : state.focus ? "hidden" : "hidden md:flex";

  const activate = () => {
    if (state.active !== index) update((before) => ({ ...before, active: index }));
  };
  const onDragOver = (event: DragEvent) => {
    if (!dragsCard(event)) return;
    // Un lienzo de adentro la recibe él: el panel no se ofrece
    if (event.defaultPrevented) {
      if (over) setOver(false);
      return;
    }
    event.preventDefault();
    if (!over) setOver(true);
  };

  return (
    <section
      data-panel={index}
      aria-label={title}
      onPointerDown={activate}
      onFocusCapture={activate}
      onDragOver={onDragOver}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(event) => {
        setOver(false);
        const dropped = cardFromDrag(event);
        if (!dropped || event.defaultPrevented) return;
        event.preventDefault();
        open(dropped, "beside");
      }}
      style={{ flexGrow: state.widths[index] ?? 1 }}
      className={`bg-wiki-glass md:border-wiki-glass-line min-w-0 flex-1 flex-col md:min-w-80 md:rounded-[var(--wiki-radius-panel)] md:border ${hidden} ${
        over ? "ring-wiki-accent ring-2 ring-inset" : ""
      }`}
    >
      {!bare && <Header index={index} href={href} active={active} alone={alone} />}
      {children}
    </section>
  );
}

/** El asa entre dos ventanas: arrastrarla (o las flechas) cambia cuánto ocupa cada una. Solo en PC. */
function ResizeHandle({ index, count }: { index: number; count: number }) {
  const { update } = useWorkspace();
  const last = useRef<number | null>(null);
  const move = (delta: number) =>
    update((before) => {
      const widths = resizePair(before.widths, index, delta, count);
      return widths === before.widths ? before : { ...before, widths };
    });
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={es.panels.resize}
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") move(-0.1);
        else if (event.key === "ArrowRight") move(0.1);
        else return;
        event.preventDefault();
      }}
      onPointerDown={(event) => {
        last.current = event.clientX;
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (last.current === null) return;
        const row = event.currentTarget.parentElement;
        const total = row ? row.clientWidth : 0;
        if (!total) return;
        // El ancho total son `count` partes: un arrastre de X píxeles mueve X / total * count
        move(((event.clientX - last.current) / total) * count);
        last.current = event.clientX;
      }}
      onPointerUp={() => {
        last.current = null;
      }}
      onPointerCancel={() => {
        last.current = null;
      }}
      className="hover:bg-wiki-accent/40 focus-visible:bg-wiki-accent/60 -mx-1 hidden w-2 shrink-0 cursor-col-resize touch-none rounded md:block"
    />
  );
}

function Header({
  index,
  href,
  active,
  alone,
}: {
  index: number;
  href: string;
  active: boolean;
  alone: boolean;
}) {
  const { state, update, close, pin, worldSlug } = useWorkspace();
  const kind = parsePanelHref(worldSlug, href)?.kind ?? "page";
  const Icon = KIND_ICONS[kind];
  const pinned = state.tabs.some(
    (tab) => parsePanelHref(worldSlug, tab.href)?.key === parsePanelHref(worldSlug, href)?.key,
  );
  return (
    <header
      className={`relative hidden h-9 shrink-0 items-center gap-0.5 pr-1 pl-4 text-[13.5px] md:flex ${
        active ? "text-wiki-text" : "text-wiki-muted"
      }`}
    >
      {active && !alone && !state.focus && (
        <span aria-hidden className="bg-wiki-accent absolute top-0 left-4 h-0.5 w-7" />
      )}
      <Icon size={16} className="text-wiki-muted mr-1.5 shrink-0" />
      <span className="min-w-0 flex-1 truncate">{es.panels.kinds[kind]}</span>
      <PanelMenu index={index} href={href} />
      {!pinned && (
        <IconButton icon={AppWindowIcon} label={es.panels.pin} small onClick={() => pin(href)} />
      )}
      {!alone && (
        <IconButton
          icon={state.focus ? ArrowsInSimpleIcon : ArrowsOutSimpleIcon}
          label={state.focus ? es.panels.showAll : es.panels.onlyThis}
          small
          onClick={() => update((before) => ({ ...before, active: index, focus: !before.focus }))}
        />
      )}
      <IconButton icon={XIcon} label={es.panels.close} small onClick={() => close(index)} />
    </header>
  );
}

/** Lo que se puede hacer con un panel. En el celular va en la fila de abajo. */
export function PanelMenu({ index, href, up }: { index: number; href: string; up?: boolean }) {
  const { open, close, pin, addShortcut, home, worldSlug, cards } = useWorkspace();
  const route = parsePanelHref(worldSlug, href);
  const sheetId = route?.kind === "sheet" ? route.id : null;
  const pageId =
    route?.kind === "page"
      ? (cards.find((card) => parsePanelHref(worldSlug, card.href)?.key === route.key)?.id ?? null)
      : null;
  return (
    <Menu
      label={es.panels.options}
      align="right"
      up={up ?? false}
      trigger={<DotsThreeIcon size={up ? 22 : 18} />}
      triggerClass={menuIconTrigger(!up)}
    >
      {pageId && (
        <MenuOption icon={GraphIcon} onClick={() => open(`${home}/grafo?foco=${pageId}`, "beside")}>
          {es.panels.seeInGraph}
        </MenuOption>
      )}
      {sheetId && (
        <MenuOption
          icon={ImageIcon}
          onClick={() => open(sheetImportPath(worldSlug, sheetId, true), "beside")}
        >
          {es.panels.bringImages}
        </MenuOption>
      )}
      <MenuOption icon={AppWindowIcon} onClick={() => pin(href)}>
        {es.panels.pin}
      </MenuOption>
      <MenuOption icon={LightningIcon} onClick={() => addShortcut(href)}>
        {es.panels.addShortcut}
      </MenuOption>
      <MenuOption icon={ArrowSquareOutIcon} onClick={() => window.open(href, "_blank", "noopener")}>
        {es.panels.newWindow}
      </MenuOption>
      <MenuSeparator />
      <MenuOption icon={XIcon} onClick={() => close(index)}>
        {es.panels.close}
      </MenuOption>
    </Menu>
  );
}

/** Una pantalla del mundo, pedida al servidor sin tocar la dirección: abrirla no reinicia lo que se estaba haciendo al lado. */
function SidePanel({ href, index }: { href: string; index: number }) {
  const { worldSlug, stamp, update, main, state, close } = useWorkspace();
  const [content, setContent] = useState<ReactNode>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [attempt, setAttempt] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let stale = false;
    loadPanel(PANEL_REQUEST, worldSlug, href).then(
      (next) => {
        if (stale) return;
        startTransition(() => {
          setContent(next);
          setStatus("ready");
        });
      },
      () => {
        if (!stale) setStatus("failed");
      },
    );
    return () => {
      stale = true;
    };
  }, [worldSlug, href, stamp, attempt]);

  // Un enlace a una parte de la página (#b-…)
  useEffect(() => {
    const hash = href.split("#")[1];
    if (status !== "ready" || !hash) return;
    const timer = window.setTimeout(() => {
      scroller.current
        ?.querySelector(`[id="${CSS.escape(decodeURIComponent(hash))}"]`)
        ?.scrollIntoView({ block: "start" });
    }, 100);
    return () => window.clearTimeout(timer);
  }, [href, status]);

  const panels = [main, ...state.side];
  const others = panels.filter((_, i) => i !== index).join("\n");
  const go = useCallback(
    (to: string) => {
      // Volver a algo que ya está abierto (de un objeto a su ficha) cierra este panel
      if (others.split("\n").some((one) => samePanel(worldSlug, one, to))) {
        close(index);
        return;
      }
      update((before) => ({
        ...before,
        side: before.side.map((one, i) => (i + 1 === index ? to : one)),
      }));
    },
    [close, index, others, update, worldSlug],
  );
  const panel = useMemo(() => ({ href, index, go }), [href, index, go]);
  const retry = () => {
    setStatus("loading");
    setAttempt((current) => current + 1);
  };

  return (
    <div ref={scroller} data-panel-scroll tabIndex={-1} className={body}>
      <SidePanelProvider value={panel}>
        {status === "failed" ? (
          <div className="text-wiki-muted flex flex-col items-start gap-3 py-6">
            <p role="alert">{es.panels.failed}</p>
            <button
              type="button"
              onClick={retry}
              className="bg-wiki-hover text-wiki-text rounded-wiki min-h-9 px-3 font-semibold"
            >
              {es.panels.retry}
            </button>
          </div>
        ) : status === "loading" ? (
          <SavedFirst href={href}>
            <p className="text-wiki-muted py-4">{es.panel.loading}</p>
          </SavedFirst>
        ) : (
          <PanelBoundary key={`${href}:${attempt}`} onRedirect={go} onRetry={retry}>
            {content}
          </PanelBoundary>
        )}
      </SidePanelProvider>
    </div>
  );
}
