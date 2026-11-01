"use client";

import { useEffect, useRef, useState } from "react";
import { es } from "@/i18n/es";
import {
  fieldDisplay,
  type SheetField,
  type SheetModule,
  type SheetView,
} from "@/lib/sheets/variables";
import type { ImageInfo } from "@/server/queries/assets";
import { Portrait } from "./portrait";
import { type ModuleContext, SheetModuleView } from "./sheet-module";

// Lo que siempre está a la vista: identidad, recursos, estados y stats principales. En el celular,
// al hacer scroll, queda una barra fija con los recursos.

export function SheetHud({
  worldSlug,
  sheet,
  portrait,
  modules,
  fieldsOf,
  context,
}: {
  worldSlug: string;
  sheet: SheetView;
  portrait: ImageInfo | null;
  modules: SheetModule[];
  fieldsOf: (moduleId: string) => SheetField[];
  context: ModuleContext;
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

  const inHud = modules.filter((module) => module.group === "hud" || module.hud);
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
    />
  );

  return (
    <>
      {compact && resources.length > 0 && (
        <div
          data-testid="sheet-compact-bar"
          className="border-wiki-border bg-wiki-canvas sticky top-14 z-30 flex flex-wrap gap-x-3 gap-y-0.5 border-b px-2 py-1 text-sm md:hidden"
        >
          <span className="font-semibold">{sheet.character.name}</span>
          {resources.map((field) => {
            const display = fieldDisplay(field, context.variables);
            return (
              <span key={field.id} className="tabular-nums">
                {field.label}: {display.kind === "value" ? display.text : "🔒"}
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
            participationId={sheet.participationId}
            name={sheet.character.name}
            image={portrait}
            canEdit={context.canEdit}
          />
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-wiki-accent text-2xl font-bold">
              {sheet.character.name}
            </h1>
            {sheet.character.playerName && (
              <p className="text-wiki-muted text-sm">
                {es.sheets.playedBy(sheet.character.playerName)}
              </p>
            )}
          </div>
          {identity && (
            <div className="w-full sm:w-72">
              <SheetModuleView module={identity} fields={fieldsOf(identity.id)} context={context} />
            </div>
          )}
        </div>
        <div className="grid gap-3 md:grid-cols-2">{vitals.map(moduleView)}</div>
        <div ref={end} aria-hidden className="h-px" />
        <div className="grid gap-3 md:grid-cols-2">{stats.map(moduleView)}</div>
      </div>
    </>
  );
}
