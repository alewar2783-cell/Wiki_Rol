"use client";

import { PlusIcon } from "@/components/icons/plus";
import Link from "next/link";
import { useRouter } from "@/components/panels/panel-context";
import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import {
  abilityCategories,
  type AbilitySummary,
  type CatalogAbility,
  type CostContext,
  costSummary,
  groupAbilities,
  type SheetAbilities,
  type SheetAbility,
} from "@/lib/sheets/abilities";
import type { SheetModule } from "@/lib/sheets/variables";
import { createAbility, takeCatalogAbility } from "@/server/actions/abilities";
import { type ModuleContext, ModuleHeader } from "../sheet-module";
import { useSheetLayout } from "../use-sheet-layout";
import { DeletedAbilities } from "./deleted-abilities";
import { StarToggle } from "./favorite-abilities";
import type { AbilityUse } from "./use-ability";
import { UseButton } from "./use-button";

// La pestaña Habilidades: filas agrupadas por categoría. Tocar una abre su panel (?habilidad=<id>).

const input = "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-1.5 py-0.5 text-sm";

function isFull(ability: AbilitySummary | SheetAbility): ability is SheetAbility {
  return "costs" in ability;
}

function NewAbilityForm({
  worldSlug,
  sheetId,
  sheetHref,
}: {
  worldSlug: string;
  sheetId: string;
  sheetHref: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-wiki-link flex items-center gap-1 text-sm hover:underline"
      >
        <PlusIcon size={14} aria-hidden /> {es.abilities.newAbility}
      </button>
    );
  }
  return (
    <form
      className="flex flex-wrap items-center gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        startTransition(async () => {
          const outcome = await createAbility({ worldSlug, sheetId, name });
          if (!outcome.ok) {
            setError(outcome.error);
            return;
          }
          setName("");
          setOpen(false);
          // La habilidad nueva se abre para completarla
          router.push(`${sheetHref}?habilidad=${outcome.id}`, { scroll: false });
          router.refresh();
        });
      }}
    >
      <input
        autoFocus
        aria-label={es.abilities.newAbilityName}
        placeholder={es.abilities.newAbilityName}
        value={name}
        maxLength={120}
        onChange={(event) => setName(event.target.value)}
        className={input}
      />
      <button
        type="submit"
        disabled={busy || name.trim() === ""}
        className="text-wiki-link text-sm hover:underline disabled:opacity-50"
      >
        {es.abilities.create}
      </button>
      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}
    </form>
  );
}

/** «Del catálogo»: las habilidades que el mundo ofrece, para sumarlas a esta ficha como una copia propia. */
function CatalogPicker({
  worldSlug,
  sheetId,
  catalog,
}: {
  worldSlug: string;
  sheetId: string;
  catalog: CatalogAbility[];
}) {
  const t = es.abilities.catalog;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="text-wiki-link text-sm hover:underline"
      >
        {t.fromCatalog}
      </button>
      {open && (
        <div className="border-wiki-border bg-wiki-canvas rounded-wiki flex w-full max-w-sm flex-col gap-1 border p-2">
          <p className="text-wiki-muted text-xs">{catalog.length === 0 ? t.none : t.pick}</p>
          <ul className="flex flex-col gap-0.5">
            {catalog.map((ability) => (
              <li key={ability.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0 truncate">{ability.name}</span>
                <button
                  type="button"
                  aria-label={t.takeAbility(ability.name)}
                  disabled={busyId !== null}
                  onClick={() => {
                    setError(null);
                    setBusyId(ability.id);
                    startTransition(async () => {
                      const outcome = await takeCatalogAbility({
                        worldSlug,
                        sheetId,
                        abilityId: ability.id,
                      });
                      setBusyId(null);
                      if (!outcome.ok) {
                        setError(outcome.error);
                        return;
                      }
                      setOpen(false);
                      router.refresh();
                    });
                  }}
                  className="text-wiki-link text-xs hover:underline disabled:opacity-50"
                >
                  {t.take}
                </button>
              </li>
            ))}
          </ul>
          {error && (
            <p role="alert" className="text-wiki-danger text-xs">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function AbilityRow({
  ability,
  href,
  costContext,
  use,
  onStar,
  compact,
}: {
  compact: boolean;
  ability: AbilitySummary | SheetAbility;
  href: string;
  costContext: CostContext;
  /** Quien puede usar; nulo si no (un compañero, o «Ver como…»). */
  use: AbilityUse | null;
  /** Marca o quita de las favoritas; nulo si quien mira no puede. */
  onStar: ((id: string, starred: boolean) => void) | null;
}) {
  const full = isFull(ability) ? ability : null;
  const costs = full ? costSummary(full.costs, costContext) : "";
  return (
    <li className="flex items-center gap-1">
      {full && onStar && (
        <StarToggle
          name={full.name}
          starred={full.starred}
          disabled={false}
          onToggle={() => onStar(full.id, !full.starred)}
        />
      )}
      <Link
        href={href}
        scroll={false}
        className={`hover:bg-wiki-hover rounded-wiki flex min-w-0 flex-1 items-center justify-between gap-2 px-1 text-sm ${compact ? "py-0" : "py-1"}`}
      >
        <span className="min-w-0 truncate font-medium">{ability.name}</span>
        <span
          className={`text-wiki-muted shrink-0 items-center gap-2 text-xs ${compact ? "hidden pane-sm:flex" : "flex"}`}
        >
          {ability.level !== null && <span>{es.abilities.level(ability.level)}</span>}
          {costs && <span>{costs}</span>}
          {full && full.usesMax !== null && full.usesCurrent !== null && (
            <span className="tabular-nums">
              {es.abilities.uses(full.usesCurrent, full.usesMax)}
            </span>
          )}
        </span>
      </Link>
      {full && use && (
        <UseButton ability={full} pending={use.busy} onUse={() => use.use(full.id)} />
      )}
    </li>
  );
}

export function AbilitiesTab({
  worldSlug,
  sheetId,
  sheetHref,
  module,
  context,
  data,
  abilities,
  costContext,
  use,
  onStar = null,
  catalog = null,
  initialQuery = "",
}: {
  worldSlug: string;
  sheetId: string;
  sheetHref: string;
  module: SheetModule;
  context: ModuleContext;
  data: SheetAbilities;
  /** Las habilidades con lo que se está guardando. */
  abilities: (AbilitySummary | SheetAbility)[];
  errors?: Record<string, string>;
  costContext: CostContext;
  /** Usar y deshacer; nulo si quien mira no puede. */
  use: AbilityUse | null;
  /** Marca o quita de las favoritas; nulo si quien mira no puede. */
  onStar?: ((id: string, starred: boolean) => void) | null;
  /** Las habilidades del catálogo del mundo que esta ficha puede tomar; nulo si no hay catálogo a la vista. */
  catalog?: CatalogAbility[] | null;
  initialQuery?: string;
}) {
  const [query, setQuery] = useState(initialQuery);
  const layout = useSheetLayout(sheetId);
  const compact = layout.compact("abilities");
  const groups = groupAbilities(
    abilities,
    abilityCategories(data.categories, data.extraCategories),
    query,
  );
  return (
    <section aria-label={es.abilities.title} className="flex flex-col gap-3">
      <ModuleHeader module={module} context={context} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <input
          type="search"
          aria-label={es.abilities.search}
          placeholder={es.abilities.search}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className={input}
        />
        <span className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            aria-pressed={compact}
            onClick={() => layout.toggleCompact("abilities")}
            className="text-wiki-link text-sm hover:underline"
          >
            {compact ? es.abilities.comfortableRows : es.abilities.compactRows}
          </button>
          {use && (
            <button
              type="button"
              disabled={use.busy || !data.lastUse}
              onClick={use.undo}
              className="text-wiki-link text-sm hover:underline disabled:opacity-50"
            >
              {es.abilities.undo}
            </button>
          )}
          {context.canEdit && catalog && (
            <CatalogPicker worldSlug={worldSlug} sheetId={sheetId} catalog={catalog} />
          )}
          {context.canEdit && (
            <NewAbilityForm worldSlug={worldSlug} sheetId={sheetId} sheetHref={sheetHref} />
          )}
        </span>
      </div>
      {groups.length === 0 && (
        <p className="text-wiki-muted text-sm">
          {abilities.length === 0 ? es.abilities.empty : es.abilities.noResults}
        </p>
      )}
      {groups.map((group) => (
        <details
          key={group.category ?? "-"}
          open={!layout.folded(`abilities:${group.category ?? "-"}`)}
          onToggle={(event) => {
            const key = `abilities:${group.category ?? "-"}`;
            if (event.currentTarget.open === layout.folded(key)) layout.toggleFold(key);
          }}
          className="flex flex-col gap-0.5"
        >
          <summary className="text-wiki-muted cursor-pointer text-xs font-semibold tracking-wide uppercase">
            {group.category ?? es.abilities.noCategory}
          </summary>
          <ul className="mt-0.5 flex flex-col">
            {group.abilities.map((ability) => (
              <AbilityRow
                key={ability.id}
                ability={ability}
                href={`${sheetHref}?habilidad=${ability.id}`}
                costContext={costContext}
                use={use}
                onStar={onStar}
                compact={compact}
              />
            ))}
          </ul>
        </details>
      ))}
      <DeletedAbilities worldSlug={worldSlug} abilities={data.deleted} canEdit={context.canEdit} />
    </section>
  );
}
