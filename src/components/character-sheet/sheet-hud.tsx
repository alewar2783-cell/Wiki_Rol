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
import { Portrait } from "./portrait";
import { type ModuleContext, SheetModuleView } from "./sheet-module";
import { showSheetTab } from "./sheet-tabs";

// Lo que siempre está a la vista: identidad, recursos, estados y stats principales. En el celular,
// al hacer scroll, queda una barra fija con los recursos.

const MAX_ACTIVE_GEAR = 8;

/** Lo que el personaje lleva puesto: tocar uno abre su panel. */
function ActiveGear({ sheetId, items }: { sheetId: string; items: SheetItem[] }) {
  if (items.length === 0) return null;
  const hidden = items.length - MAX_ACTIVE_GEAR;
  const chip = "border-wiki-border hover:bg-wiki-hover rounded-full border px-2 py-0.5 text-xs";
  return (
    <section aria-label={es.inventory.activeGear} className="flex flex-col gap-1">
      <h3 className="text-wiki-muted border-wiki-border border-b pb-0.5 text-xs font-semibold tracking-wide uppercase">
        {es.inventory.activeGear}
      </h3>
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
}) {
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
    />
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
      <div
        data-testid="sheet-hud"
        className="border-wiki-border bg-wiki-canvas rounded-wiki flex flex-col gap-3 border p-3"
      >
        <div className="flex flex-wrap items-start gap-3">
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
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-wiki-title text-2xl font-bold">
              {sheet.character.name}
            </h1>
            {sheet.kind === "character" && sheet.character.playerName && (
              <p className="text-wiki-muted text-sm">
                {es.sheets.playedBy(sheet.character.playerName)}
              </p>
            )}
            {sheet.mini && (
              <p data-testid="mini-subtitle" className="text-wiki-muted text-sm">
                {[
                  sheet.mini.templateName,
                  sheet.kind === "model"
                    ? es.minis.hud.model
                    : sheet.mini.ownerCharacterName
                      ? es.minis.hud.of(sheet.mini.ownerCharacterName)
                      : es.minis.hud.loose,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
          </div>
          {identity && (
            <div className="w-full pane-sm:w-72">
              <SheetModuleView module={identity} fields={fieldsOf(identity.id)} context={context} />
            </div>
          )}
        </div>
        <div className="grid gap-3 pane-md:grid-cols-2">{vitals.map(moduleView)}</div>
        <div ref={end} aria-hidden className="h-px" />
        <div className="grid gap-3 pane-md:grid-cols-2">{stats.map(moduleView)}</div>
        <div className="flex flex-wrap gap-x-6 gap-y-3">
          <ActiveGear sheetId={sheet.id} items={equipped} />
          {favorites}
          <ActiveEffectsZone worldSlug={worldSlug} sheetId={sheet.id} context={context} />
        </div>
      </div>
    </>
  );
}
