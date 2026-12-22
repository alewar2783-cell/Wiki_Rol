"use client";

import { useState } from "react";
import { MagnifyingGlassIcon } from "@/components/icons/magnifying-glass";
import { settingsInput, SubSection } from "@/components/settings/parts";
import { TemplateFileTools } from "@/components/template-files/template-file-tools";
import { TemplatesList } from "@/components/templates/templates-list";
import { es } from "@/i18n/es";
import { TemplateList } from "./template-list";
import { matchesName } from "./template-use";

type Filter = "all" | "sheets" | "pages";

/**
 * Ajustes → Plantillas: el buscador, el filtro y las dos listas. Lo que el filtro deja afuera se oculta, no se desmonta:
 * una plantilla abierta con cambios sin guardar no se pierde por buscar otra.
 */
export function TemplatesScreen({
  pageTemplates,
  ...sheetProps
}: Omit<Parameters<typeof TemplateList>[0], "query"> & {
  pageTemplates: Parameters<typeof TemplatesList>[0]["templates"];
}) {
  const t = es.sheets.templates;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const pages = pageTemplates.filter((template) => matchesName(template.name, query));
  const filters: [Filter, string][] = [
    ["all", t.filterAll],
    ["sheets", t.filterSheets],
    ["pages", t.filterPages],
  ];

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative flex min-w-[min(12rem,100%)] flex-1 items-center">
          <MagnifyingGlassIcon
            size={15}
            aria-hidden
            className="text-wiki-muted pointer-events-none absolute left-2.5"
          />
          <input
            type="search"
            aria-label={t.searchLabel}
            placeholder={t.searchPlaceholder}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className={`${settingsInput} w-full pl-8!`}
          />
        </label>
        <div
          role="group"
          aria-label={t.filterLabel}
          className="border-wiki-glass-line rounded-wiki flex gap-0.5 border p-[3px] max-md:basis-full"
        >
          {filters.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
              className="text-wiki-muted hover:text-wiki-text aria-pressed:bg-wiki-selected aria-pressed:text-wiki-text min-h-7 flex-1 rounded-[calc(var(--wiki-radius)-2px)] px-3 text-[13px] font-semibold whitespace-nowrap"
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <TemplateFileTools
        worldSlug={sheetProps.worldSlug}
        sheets={sheetProps.templates}
        pages={pageTemplates}
      />
      <div hidden={filter === "pages"}>
        <SubSection title={t.title}>
          <TemplateList {...sheetProps} query={query} />
        </SubSection>
      </div>
      <div hidden={filter === "sheets"}>
        <SubSection title={es.templates.settingsTitle} hint={es.templates.settingsHint}>
          {pages.length === 0 && pageTemplates.length > 0 ? (
            <p className="text-wiki-muted text-sm">{t.noMatch}</p>
          ) : (
            <TemplatesList worldSlug={sheetProps.worldSlug} templates={pages} />
          )}
        </SubSection>
      </div>
    </>
  );
}
