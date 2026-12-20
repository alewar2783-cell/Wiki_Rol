"use client";

import { LockSimpleIcon } from "@/components/icons/lock-simple";
import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { es } from "@/i18n/es";
import { OBJECTS_MODULE } from "@/lib/sheets/definition";
import { openItemHref, type SheetItem } from "@/lib/sheets/inventory";
import {
  fieldDisplay,
  type SheetField,
  type SheetModule,
  type SheetView,
} from "@/lib/sheets/variables";
import type { ImageInfo } from "@/server/queries/assets";
import { ActiveEffectsZone } from "./effects/active-effects-zone";
import { UserCircleIcon } from "@/components/icons/user-circle";
import { SidebarSimpleIcon } from "@/components/icons/sidebar-simple";
import { FoldCard } from "./fold-card";
import { EquipmentEffects } from "./inventory/equipment-effects";
import { Reminders } from "./reminders";
import { Portrait } from "./portrait";
import { useSheetLayout } from "./use-sheet-layout";
import { type ModuleContext, SheetModuleView } from "./sheet-module";
import { showSheetTab } from "./sheet-tabs";

// Lo que siempre está a la vista: identidad, recursos, estados y stats principales. En el celular,
// al hacer scroll, queda una barra fija con los recursos.

const MAX_ACTIVE_GEAR = 8;

/** Lo que el personaje lleva puesto: tocar uno abre su panel. */
function ActiveGear({
  sheetId,
  items,
  bare = false,
}: {
  sheetId: string;
  items: SheetItem[];
  /** Sin título propio: lo pone la tarjeta que la contiene. */
  bare?: boolean;
}) {
  if (items.length === 0) return null;
  const hidden = items.length - MAX_ACTIVE_GEAR;
  const chip = "border-wiki-border hover:bg-wiki-hover rounded-full border px-2 py-0.5 text-xs";
  return (
    <section aria-label={es.inventory.activeGear} className="flex flex-col gap-1">
      {!bare && (
        <h3 className="text-wiki-muted border-wiki-border border-b pb-0.5 text-xs font-semibold tracking-wide uppercase">
          {es.inventory.activeGear}
        </h3>
      )}
      <ul className="flex flex-wrap gap-1">
        {items.slice(0, MAX_ACTIVE_GEAR).map((item) => (
          <li key={item.id}>
            <Link href={openItemHref(item.id)} scroll={false} className={`${chip} block`}>
              {item.name}
            </Link>
          </li>
        ))}
        {hidden > 0 && (
          <li>
            <button
              type="button"
              aria-label={es.inventory.moreGearLabel(hidden)}
              onClick={() => showSheetTab(sheetId, "inventario")}
              className={chip}
            >
              {es.inventory.moreGear(hidden)}
            </button>
          </li>
        )}
      </ul>
    </section>
  );
}

export function SheetHud({
  worldSlug,
  sheet,
  portrait,
  modules,
  fieldsOf,
  equipped,
  context,
  favorites,
  main,
}: {
  worldSlug: string;
  sheet: SheetView;
  portrait: ImageInfo | null;
  modules: SheetModule[];
  fieldsOf: (moduleId: string) => SheetField[];
  equipped: SheetItem[];
  context: ModuleContext;
  /** La zona «Habilidades favoritas» (nula si no hay módulo de habilidades). */
  favorites?: ReactNode;
  /** Lo que va al lado de la barra: las pestañas. */
  main: ReactNode;
}) {
  const layout = useSheetLayout(sheet.id);
  const fold = (key: string) => ({
    folded: layout.folded(key),
    onToggle: () => layout.toggleFold(key),
  });
  const end = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    if (!end.current) return;
    const observer = new IntersectionObserver(([entry]) =>
      setCompact(entry ? !entry.isIntersecting && entry.boundingClientRect.top < 0 : false),
    );
    observer.observe(end.current);
    return () => observer.disconnect();
  }, []);

  const inHud = modules.filter(
    (module) => (module.group === "hud" || module.hud) && module.key !== OBJECTS_MODULE,
  );
  const identity = inHud.find((module) => module.key === "identidad");
  const rest = inHud.filter((module) => module !== identity);
  const vitals = rest.filter((module) => module.group === "hud");
  const stats = rest.filter((module) => module.group !== "hud");
  const resources = vitals
    .flatMap((module) => fieldsOf(module.id))
    .filter((field) => field.kind === "resource");
  const moduleView = (module: SheetModule) => (
    <SheetModuleView
      key={module.id}
      module={module}
      fields={fieldsOf(module.id)}
      context={context}
      allowAdd={!fieldsOf(module.id).some((field) => field.kind === "slot")}
      foldIn={sheet.id}
    />
  );

  const sideToggle = (
    <button
      type="button"
      onClick={layout.toggleSide}
      aria-label={
        layout.sideCollapsed ? es.sheets.layout.expandSide : es.sheets.layout.collapseSide
      }
      title={layout.sideCollapsed ? es.sheets.layout.expandSide : es.sheets.layout.collapseSide}
      aria-expanded={!layout.sideCollapsed}
      className="text-wiki-muted hover:bg-wiki-hover hover:text-wiki-text rounded-wiki p-1.5"
    >
      <SidebarSimpleIcon size={16} aria-hidden />
    </button>
  );

  return (
    <>
      {compact && resources.length > 0 && (
        <div
          data-testid="sheet-compact-bar"
          className="border-wiki-border bg-wiki-canvas sticky top-0 z-30 flex flex-wrap gap-x-3 gap-y-0.5 border-b px-2 py-1 text-sm pane-md:hidden"
        >
          <span className="font-semibold">{sheet.character.name}</span>
          {resources.map((field) => {
            const display = fieldDisplay(field, context.variables);
            return (
              <span key={field.id} className="tabular-nums">
                {field.label}:{" "}
                {display.kind === "value" ? (
                  display.text
                ) : (
                  <LockSimpleIcon
                    size={12}
                    aria-label={es.sheets.locked}
                    className="inline align-[-1px]"
                  />
                )}
              </span>
            );
          })}
        </div>
      )}
      <header data-testid="sheet-hero" className="rounded-wiki overflow-hidden">
        <div
          aria-hidden
          className="from-wiki-accent/35 via-wiki-header/80 to-wiki-bg h-44 bg-gradient-to-b pane-md:h-72"
        />
        <div className="relative -mt-32 flex flex-col gap-4 px-1 pane-md:-mt-56 pane-md:flex-row pane-md:items-end pane-md:gap-6 pane-md:px-4">
          <Portrait
            worldId={sheet.worldId}
            worldSlug={worldSlug}
            target={
              sheet.kind === "character"
                ? { kind: "character", participationId: sheet.participationId ?? "" }
                : { kind: "mini", sheetId: sheet.id }
            }
            name={sheet.character.name}
            image={portrait}
            canEdit={
              context.canEdit && (sheet.kind !== "character" || sheet.participationId !== null)
            }
          />
          <div className="flex min-w-0 flex-1 flex-col gap-2 pb-1">
            <p className="text-wiki-muted flex items-center gap-2 text-sm">
              <UserCircleIcon size={16} aria-hidden />
              {sheet.kind === "character"
                ? es.sheets.hero.player
                : (sheet.mini?.templateName ?? es.sheets.hero.mini)}
            </p>
            <h1 className="font-display text-wiki-title text-4xl leading-none font-bold pane-md:text-5xl">
              {sheet.character.name}
            </h1>
            <div className="flex flex-wrap items-center gap-2">
              {sheet.kind === "character" && sheet.character.playerName && (
                <span className="border-wiki-border bg-wiki-canvas/70 rounded-wiki flex items-baseline gap-2 border px-2.5 py-1 text-sm">
                  <b className="text-wiki-muted text-[10.5px] font-bold tracking-wider uppercase">
                    {es.sheets.hero.playedBy}
                  </b>
                  {sheet.character.playerName}
                </span>
              )}
              {sheet.mini && (
                <span
                  data-testid="mini-subtitle"
                  className="border-wiki-border bg-wiki-canvas/70 rounded-wiki border px-2.5 py-1 text-sm"
                >
                  {[
                    sheet.kind === "model"
                      ? es.minis.hud.model
                      : sheet.mini.ownerCharacterName
                        ? es.minis.hud.of(sheet.mini.ownerCharacterName)
                        : es.minis.hud.loose,
                  ].join(" · ")}
                </span>
              )}
            </div>
            {identity && (
              <SheetModuleView
                module={identity}
                fields={fieldsOf(identity.id)}
                context={context}
                variant="chips"
              />
            )}
          </div>
        </div>
      </header>
      <div className="grid items-start gap-4 pane-lg:grid-cols-[auto_minmax(0,1fr)]">
        <aside
          data-testid="sheet-hud"
          aria-label={es.sheets.layout.now}
          className={`flex min-w-0 flex-col gap-3 ${layout.sideCollapsed ? "" : "pane-lg:w-72"}`}
        >
          <div ref={end} aria-hidden className="h-px" />
          {layout.sideCollapsed ? (
            <nav
              aria-label={es.sheets.layout.collapsedBar}
              className="border-wiki-border bg-wiki-canvas rounded-wiki flex flex-wrap items-center gap-2 border p-1.5 pane-lg:w-16 pane-lg:flex-col"
            >
              {sideToggle}
              {resources.map((field) => {
                const display = fieldDisplay(field, context.variables);
                return (
                  <button
                    key={field.id}
                    type="button"
                    onClick={layout.toggleSide}
                    title={field.label}
                    className="hover:bg-wiki-hover rounded-wiki flex flex-col items-center px-1.5 text-xs tabular-nums"
                  >
                    <span className="text-wiki-muted max-w-12 truncate">{field.label}</span>
                    {display.kind === "value" ? (
                      display.text
                    ) : (
                      <LockSimpleIcon size={12} aria-label={es.sheets.locked} />
                    )}
                  </button>
                );
              })}
            </nav>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <span className="text-wiki-muted text-xs font-semibold tracking-wide uppercase">
                  {es.sheets.layout.now}
                </span>
                {sideToggle}
              </div>
              {vitals.map(moduleView)}
              {stats.map(moduleView)}
              {equipped.length > 0 && (
                <FoldCard title={es.inventory.readyToFight} {...fold("side:gear")}>
                  <ActiveGear sheetId={sheet.id} items={equipped} bare />
                  <EquipmentEffects items={equipped} context={context} />
                </FoldCard>
              )}
              {sheet.kind === "character" && (
                <Reminders
                  worldSlug={worldSlug}
                  sheetId={sheet.id}
                  canEdit={context.canEdit}
                  {...fold("side:reminders")}
                />
              )}
              {favorites}
              <ActiveEffectsZone worldSlug={worldSlug} sheetId={sheet.id} context={context} />
            </>
          )}
        </aside>
        <div className="flex min-w-0 flex-col gap-2">{main}</div>
      </div>
    </>
  );
}
