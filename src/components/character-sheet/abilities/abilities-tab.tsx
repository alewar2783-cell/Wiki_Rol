"use client";

import type { ImageInfo } from "@/server/queries/assets";
import { CaretDownIcon } from "@/components/icons/caret-down";
import { FeatherIcon } from "@/components/icons/feather";
import { MagnifyingGlassIcon } from "@/components/icons/magnifying-glass";
import { PlusIcon } from "@/components/icons/plus";
import { RowsIcon } from "@/components/icons/rows";
import { SparkleIcon } from "@/components/icons/sparkle";
import { SquaresFourIcon } from "@/components/icons/squares-four";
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
import { matchesNoteAbility, type NoteAbility } from "@/lib/sheets/note-abilities";
import type { SheetModule } from "@/lib/sheets/variables";
import { createAbility, takeCatalogAbility } from "@/server/actions/abilities";
import { type ModuleContext, ModuleHeader } from "../sheet-module";
import { FoldSection, Segmented } from "../fold-section";
import { type AbilityNature, guessNature, natureOf } from "@/lib/sheets/ability-nature";
import { useSheetLayout } from "../use-sheet-layout";
import { DeletedAbilities } from "./deleted-abilities";
import { StarToggle } from "./favorite-abilities";
import type { AbilityUse } from "./use-ability";
import { UseButton } from "./use-button";

// La pestaña Habilidades: tarjetas (o lista) agrupadas por categoría, con búsqueda. Tocar una abre su
// panel (?habilidad=<id>). Las que llegaron como notas «Habilidad: X» también se ven como tarjetas.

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

const tag =
  "bg-wiki-panel text-wiki-muted inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11.5px] font-semibold whitespace-nowrap";

function AbilityCard({
  ability,
  href,
  costContext,
  use,
  onStar,
  list,
  image = null,
}: {
  list: boolean;
  ability: AbilitySummary | SheetAbility;
  /** Su imagen, si tiene (la que estaba bajo su título en lo importado). */
  image?: ImageInfo | null;
  href: string;
  costContext: CostContext;
  /** Quien puede usar; nulo si no (un compañero, o «Ver como…»). */
  use: AbilityUse | null;
  /** Marca o quita de las favoritas; nulo si quien mira no puede. */
  onStar: ((id: string, starred: boolean) => void) | null;
}) {
  const full = isFull(ability) ? ability : null;
  const costs = full ? costSummary(full.costs, costContext) : "";
  const nature = natureOf(full ?? ability);
  const summary = firstLine(ability.description);
  const tags =
    nature || ability.level !== null || costs || (full && full.usesMax !== null) ? (
      <span className="flex flex-wrap gap-1.5">
        {nature && <NatureTag nature={nature} />}
        {ability.level !== null && <span className={tag}>{es.abilities.level(ability.level)}</span>}
        {costs && <span className={tag}>{costs}</span>}
        {full && full.usesMax !== null && full.usesCurrent !== null && (
          <span className={`${tag} tabular-nums`}>
            {es.abilities.uses(full.usesCurrent, full.usesMax)}
          </span>
        )}
      </span>
    ) : null;
  return (
    <li className={list ? listItem : cardItem}>
      <div className="flex items-center gap-2.5">
        {image ? (
          // URL firmada que caduca en 1 h: next/image no la puede optimizar ni guardar en caché
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={image.thumbUrl}
            alt=""
            className={`shrink-0 object-cover ${list ? "size-6 rounded-md" : "size-12 rounded-lg"}`}
          />
        ) : (
          <span className={icoBox(list)}>
            <SparkleIcon size={list ? 14 : 18} aria-hidden />
          </span>
        )}
        <Link
          href={href}
          scroll={false}
          className={`min-w-0 flex-1 truncate hover:underline ${list ? "text-[15px] font-semibold" : "font-display text-[19px] leading-tight font-bold"}`}
        >
          {ability.name}
        </Link>
        {list && tags}
        {full && onStar && (
          <StarToggle
            name={full.name}
            starred={full.starred}
            disabled={false}
            onToggle={() => onStar(full.id, !full.starred)}
          />
        )}
        {full && use && (
          <UseButton ability={full} pending={use.busy} onUse={() => use.use(full.id)} />
        )}
      </div>
      {!list && summary && <p className="text-wiki-muted truncate text-[13px]">{summary}</p>}
      {!list && tags}
    </li>
  );
}

/** La primera línea con texto de una descripción. */
function firstLine(text: string): string {
  return (
    text
      .split("\n")
      .map((line) => line.trim())
      .find(Boolean) ?? ""
  );
}

function NatureTag({ nature }: { nature: AbilityNature }) {
  return (
    <span
      className={`rounded-full px-2 py-px text-[11.5px] font-semibold ${
        nature === "active"
          ? "bg-[color-mix(in_srgb,var(--wiki-accent)_18%,transparent)] text-wiki-accent"
          : "bg-[color-mix(in_srgb,var(--wiki-success)_16%,transparent)] text-wiki-success"
      }`}
    >
      {es.abilities.nature[nature]}
    </span>
  );
}

type KindFilter = "all" | "active" | "passive" | "cost";

function passesKind(filter: KindFilter, nature: AbilityNature | null, hasCost: boolean): boolean {
  if (filter === "all") return true;
  if (filter === "cost") return hasCost;
  return nature === filter;
}

const cardItem =
  "bg-wiki-canvas wiki-shadow flex flex-col gap-2 rounded-[var(--wiki-radius-panel)] px-3.5 py-3";
const listItem = "border-wiki-hover flex flex-col gap-1.5 border-b px-3 py-[7px] last:border-b-0";
const icoBox = (list: boolean) =>
  `bg-wiki-selected text-wiki-link grid shrink-0 place-items-center ${list ? "size-6 rounded-md" : "size-8 rounded-lg"}`;

const noteNature = (ability: NoteAbility) => guessNature(ability.lines.join(" "));

/** Una habilidad que llegó como nota «Habilidad: X»: se lee, se pliega y se busca. */
function NoteAbilityCard({
  ability,
  shut,
  onToggle,
  list,
}: {
  ability: NoteAbility;
  shut: boolean;
  onToggle: () => void;
  list: boolean;
}) {
  return (
    <li className={list ? listItem : cardItem} data-note-ability={ability.id}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={!shut}
        className="flex w-full items-center gap-2.5 text-left"
      >
        <span className={icoBox(list)}>
          <SparkleIcon size={list ? 14 : 18} aria-hidden />
        </span>
        <span
          className={`min-w-0 flex-1 ${list ? "text-[15px] font-semibold" : "font-display text-[19px] leading-tight font-bold"}`}
        >
          {ability.name}
        </span>
        {noteNature(ability) && <NatureTag nature={noteNature(ability)!} />}
        <CaretDownIcon
          size={16}
          aria-hidden
          className={`text-wiki-muted shrink-0 transition-transform ${shut ? "-rotate-90" : ""}`}
        />
      </button>
      {shut ? (
        !list && <p className="text-wiki-muted truncate text-[13.5px]">{ability.lines.join(" ")}</p>
      ) : (
        <div className="text-wiki-text flex flex-col gap-1 text-[15px] leading-normal opacity-90">
          {ability.lines.map((line, index) => (
            <p key={index}>{line}</p>
          ))}
        </div>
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
  noteAbilities = [],
  images = {},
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
  /** Las habilidades que llegaron como notas «Habilidad: X». */
  noteAbilities?: NoteAbility[];
  /** La imagen de cada habilidad que tiene una, por su id. */
  images?: Record<string, ImageInfo>;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [kind, setKind] = useState<KindFilter>("all");
  const layout = useSheetLayout(sheetId);
  const compact = layout.compact("abilities");
  const groups = groupAbilities(
    abilities.filter((ability) =>
      passesKind(
        kind,
        natureOf(ability),
        isFull(ability) && (ability.costs.length > 0 || ability.usesMax !== null),
      ),
    ),
    abilityCategories(data.categories, data.extraCategories),
    query,
  );
  const t = es.abilities.look;
  const list = compact;
  const notes = noteAbilities.filter(
    (ability) =>
      matchesNoteAbility(ability, query) &&
      passesKind(kind, noteNature(ability), /man[aá]|cuesta|usos/i.test(ability.lines.join(" "))),
  );
  // En lista arrancan cerradas y en tarjetas abiertas; lo guardado marca las que el jugador cambió
  const shut = (id: string) => layout.folded(`note-ability:${id}`) !== list;
  const anyOpen = notes.some((ability) => !shut(ability.id));
  const toggleAll = () => {
    for (const ability of notes) {
      if (shut(ability.id) !== anyOpen) layout.toggleFold(`note-ability:${ability.id}`);
    }
  };
  const grid = list
    ? "bg-wiki-canvas wiki-shadow flex flex-col overflow-hidden rounded-[var(--wiki-radius-panel)]"
    : "grid gap-3 pane-md:grid-cols-2";
  return (
    <section aria-label={es.abilities.title} className="flex flex-col gap-[22px]">
      <div className="flex flex-wrap items-center gap-2">
        <label className="bg-wiki-panel text-wiki-muted rounded-wiki flex h-[34px] max-w-[280px] min-w-[140px] flex-1 items-center gap-1.5 px-2.5">
          <MagnifyingGlassIcon size={16} aria-hidden />
          <input
            type="search"
            aria-label={es.abilities.search}
            placeholder={es.abilities.search}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="text-wiki-text min-w-0 flex-1 border-0 bg-transparent text-sm outline-none"
          />
        </label>
        <span role="group" aria-label={t.kindLabel} className="flex flex-wrap gap-1">
          {(["all", "active", "passive", "cost"] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={kind === value}
              onClick={() => setKind(value)}
              className="border-wiki-border text-wiki-muted aria-pressed:bg-wiki-selected aria-pressed:text-wiki-text aria-pressed:border-wiki-focus hover:text-wiki-text h-7 rounded-full border px-2.5 text-xs font-semibold"
            >
              {t.kinds[value]}
            </button>
          ))}
        </span>
        <span className="flex-1" />
        <Segmented
          label={t.view}
          value={list ? "list" : "cards"}
          options={[
            { value: "cards", label: t.cards, icon: <SquaresFourIcon size={16} aria-hidden /> },
            { value: "list", label: t.list, icon: <RowsIcon size={16} aria-hidden /> },
          ]}
          onChange={(value) => {
            if ((value === "list") !== list) layout.toggleCompact("abilities");
          }}
        />
        {notes.length > 0 && (
          <button
            type="button"
            onClick={toggleAll}
            className="bg-wiki-panel hover:bg-wiki-hover rounded-wiki h-7 px-2.5 text-xs font-semibold"
          >
            {anyOpen ? t.collapseAll : t.expandAll}
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ModuleHeader module={module} context={context} />
        <span className="flex flex-wrap items-center gap-3">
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
      {groups.length === 0 && notes.length === 0 && (
        <p className="text-wiki-muted text-sm">
          {abilities.length === 0 && noteAbilities.length === 0
            ? es.abilities.empty
            : es.abilities.noResults}
        </p>
      )}
      {groups.map((group) => (
        <FoldSection
          key={group.category ?? "-"}
          sheetId={sheetId}
          foldKey={`abilities:${group.category ?? "-"}`}
          title={group.category ?? es.abilities.noCategory}
          icon={<SparkleIcon size={20} aria-hidden />}
          count={group.abilities.length}
        >
          <ul className={grid}>
            {group.abilities.map((ability) => (
              <AbilityCard
                key={ability.id}
                ability={ability}
                href={`${sheetHref}?habilidad=${ability.id}`}
                costContext={costContext}
                use={use}
                onStar={onStar}
                list={list}
                image={images[ability.id] ?? null}
              />
            ))}
          </ul>
        </FoldSection>
      ))}
      {notes.length > 0 && (
        <FoldSection
          sheetId={sheetId}
          foldKey="abilities:notes"
          title={t.fromNotes}
          icon={<FeatherIcon size={20} aria-hidden />}
          count={notes.length}
        >
          <ul className={grid}>
            {notes.map((ability) => (
              <NoteAbilityCard
                key={ability.id}
                ability={ability}
                list={list}
                shut={shut(ability.id)}
                onToggle={() => layout.toggleFold(`note-ability:${ability.id}`)}
              />
            ))}
          </ul>
        </FoldSection>
      )}
      <DeletedAbilities worldSlug={worldSlug} abilities={data.deleted} canEdit={context.canEdit} />
    </section>
  );
}
