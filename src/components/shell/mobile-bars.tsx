"use client";

import { AppWindowIcon } from "@/components/icons/app-window";
import { ArrowLeftIcon } from "@/components/icons/arrow-left";
import { BackpackIcon } from "@/components/icons/backpack";
import { BookOpenTextIcon } from "@/components/icons/book-open-text";
import { DiceFiveIcon } from "@/components/icons/dice-five";
import type { IconComponent } from "@/components/icons/icon";
import { SquaresFourIcon } from "@/components/icons/squares-four";
import { useRouter } from "next/navigation";
import type { SheetTabKey } from "@/lib/sheets/tabs";
import { MagnifyingGlassIcon } from "@/components/icons/magnifying-glass";
import { XIcon } from "@/components/icons/x";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { PanelMenu } from "@/components/panels/panel-area";
import { useWorkspace } from "@/components/panels/workspace";
import { openSearch } from "@/components/search/search-dialog";
import { es } from "@/i18n/es";
import { parsePanelHref, samePanel } from "@/lib/panels/routes";
import { Avatar } from "./avatar";
import { Die } from "./die";
import { IconButton, MenuLabel, MenuSeparator } from "./ui";
import {
  ContextOptions,
  ProfileOptions,
  Count,
  sectionIcon,
  type WorldBarProps,
} from "./world-bar";

// El celular: un panel por vez. Arriba, dónde estás; abajo, al alcance del pulgar, lo abierto, los apartados y los dados.

export function MobileHeader({ context }: { context: string }) {
  const { worldName, worldSlug } = useWorkspace();
  return (
    <header className="border-wiki-border/60 bg-wiki-bg relative z-30 flex h-11 shrink-0 items-center gap-2 border-b pr-1 pl-4 md:hidden">
      <p className="min-w-0 flex-1 truncate">
        <span className="font-display text-[16px] font-bold">{worldName}</span>{" "}
        <span className="text-wiki-muted ml-1 text-[13px]">{context}</span>
      </p>
      <NotificationBell worldSlug={worldSlug} />
    </header>
  );
}

export function MobileNav({ worlds, switchers, admin, viewAs, profile }: WorldBarProps) {
  const ws = useWorkspace();
  const { worldSlug, main, isHome, state, update, sections, section, sheet, setSheet } = ws;
  const panels = isHome ? [] : [main, ...state.side];
  const active = panels[state.active] ?? main;
  // Con una ficha a la vista, la barra de abajo es la de la ficha
  const route = isHome ? null : parsePanelHref(worldSlug, active);
  const activeSheet = route?.kind === "sheet" ? route.id : null;
  const titleOf = (href: string) =>
    ws.card(href)?.title ?? es.panels.kinds[parsePanelHref(worldSlug, href)?.kind ?? "page"];
  const tabs = state.tabs.filter(
    (tab) => ws.card(tab.href) && !panels.some((href) => samePanel(worldSlug, href, tab.href)),
  );
  const doc =
    "font-display text-wiki-muted aria-pressed:border-wiki-accent aria-pressed:bg-wiki-canvas aria-pressed:text-wiki-text flex h-full max-w-44 shrink-0 items-center gap-1.5 border-t-2 border-transparent px-3 text-[15.5px] aria-pressed:font-bold";

  return (
    <div className="relative z-30 shrink-0 md:hidden">
      <button
        type="button"
        onClick={() => setSheet("dock")}
        aria-label={es.nav.dice}
        className="absolute right-4 bottom-[calc(100%+0.75rem+var(--music-bar,0px))] grid size-16 place-items-center rounded-full [filter:drop-shadow(0_4px_10px_rgb(0_0_0/0.55))]"
      >
        <Die sides={20} tone="solid" className="size-[62px]" />
      </button>

      <div className="bg-wiki-panel flex h-12 items-center">
        <IconButton
          icon={MagnifyingGlassIcon}
          label={es.shell.searchPlaceholder}
          onClick={openSearch}
        />
        <div className="flex h-full min-w-0 flex-1 overflow-x-auto [scrollbar-width:none]">
          {panels.length === 0 && (
            <button type="button" aria-pressed className={doc}>
              {es.panels.kinds.home}
            </button>
          )}
          {panels.map((href, index) => (
            <button
              key={index}
              type="button"
              aria-pressed={index === state.active}
              onClick={() => update((before) => ({ ...before, active: index }))}
              className={doc}
            >
              <span className="truncate">{titleOf(href)}</span>
            </button>
          ))}
          {tabs.map((tab) => (
            <button
              key={tab.href}
              type="button"
              aria-pressed={false}
              onClick={() => ws.openTab(tab.href)}
              className={doc}
            >
              <AppWindowIcon size={16} className="shrink-0" />
              <span className="truncate">{titleOf(tab.href)}</span>
            </button>
          ))}
        </div>
        {panels.length > 0 && <PanelMenu index={state.active} href={active} up />}
        <button
          type="button"
          aria-label={es.panels.mobileMenu}
          title={es.panels.mobileMenu}
          onClick={() => setSheet("more")}
          className="grid size-11 shrink-0 place-items-center"
        >
          <Avatar profile={profile} size={28} />
        </button>
      </div>

      {activeSheet ? (
        <SheetMobileNav sheetId={activeSheet} onDice={() => setSheet("dock")} />
      ) : (
        <nav
          aria-label={es.panels.sectionsLabel}
          className="bg-wiki-bg flex h-14 pb-[env(safe-area-inset-bottom)]"
        >
          {sections.map((one) => {
            const current = one.id === section && !isHome;
            const Icon = sectionIcon(one.id, current);
            return (
              <button
                key={one.id}
                type="button"
                aria-current={current ? "true" : undefined}
                onClick={() => ws.setSection(one.id)}
                className="text-wiki-muted aria-[current]:text-wiki-text aria-[current]:[&>svg]:text-wiki-accent relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[12px] aria-[current]:font-semibold"
              >
                <Icon size={22} />
                <span className="max-w-full truncate px-0.5">{one.title}</span>
                <span className="absolute top-1 left-[calc(50%+0.9rem)]">
                  <Count value={one.count} />
                </span>
              </button>
            );
          })}
        </nav>
      )}

      {sheet === "more" && (
        <>
          <div
            aria-hidden
            onClick={() => setSheet(null)}
            className="fixed inset-0 z-40 bg-black/60"
          />
          <div
            role="dialog"
            aria-label={es.panels.mobileMenu}
            data-mobile-sheet="more"
            tabIndex={-1}
            className="outline-none bg-wiki-glass-strong border-wiki-glass-line fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-y-auto rounded-t-2xl border-t p-3 pb-6"
          >
            <div className="flex items-center justify-between pl-2.5">
              <h2 className="font-display text-xl font-bold">{ws.worldName}</h2>
              <IconButton icon={XIcon} label={es.panels.close} onClick={() => setSheet(null)} />
            </div>
            <ContextOptions switchers={switchers} admin={admin} />
            {viewAs && <div className="flex flex-col gap-2.5 px-2.5 py-2">{viewAs}</div>}
            <MenuSeparator />
            <MenuLabel>{es.shell.account}</MenuLabel>
            <ProfileOptions worlds={worlds} profile={profile} />
          </div>
        </>
      )}
    </div>
  );
}

const sheetNavButton =
  "text-wiki-muted aria-[current]:text-wiki-text aria-[current]:[&>svg]:text-wiki-accent flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[12px]";

/** La barra de abajo con una ficha abierta: volver, sus pestañas más usadas y los dados. */
function SheetMobileNav({ sheetId, onDice }: { sheetId: string; onDice: () => void }) {
  const router = useRouter();
  const t = es.sheets.mobileNav;
  const tab = (key: SheetTabKey, label: string, Icon: IconComponent) => (
    <button
      key={key}
      type="button"
      onClick={() => {
        // Las pestañas de la ficha se bajan con la ficha, no con cada página (T8)
        void import("@/components/character-sheet/sheet-tabs").then((tabs) =>
          tabs.showSheetTab(sheetId, key),
        );
        document
          .querySelector("[data-sheet-tabs]")
          ?.scrollIntoView({ block: "start", behavior: "smooth" });
      }}
      className={sheetNavButton}
    >
      <Icon size={22} />
      <span className="max-w-full truncate px-0.5">{label}</span>
    </button>
  );
  return (
    <nav aria-label={t.label} className="bg-wiki-bg flex h-14 pb-[env(safe-area-inset-bottom)]">
      <button type="button" onClick={() => router.back()} className={sheetNavButton}>
        <ArrowLeftIcon size={22} />
        <span>{t.back}</span>
      </button>
      {tab("resumen", t.sheet, SquaresFourIcon)}
      {tab("inventario", es.sheets.tabs.names.inventario, BackpackIcon)}
      <button type="button" onClick={onDice} className={sheetNavButton}>
        <DiceFiveIcon size={22} />
        <span>{es.nav.dice}</span>
      </button>
      {tab("diario", es.sheets.tabs.names.diario, BookOpenTextIcon)}
    </nav>
  );
}
