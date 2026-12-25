"use client";

import type { ImageInfo } from "@/server/queries/assets";
import { CaretDownIcon } from "@/components/icons/caret-down";
import { FeatherIcon } from "@/components/icons/feather";
import { MagnifyingGlassIcon } from "@/components/icons/magnifying-glass";
import { PlusIcon } from "@/components/icons/plus";
import { RowsIcon } from "@/components/icons/rows";
import { SparkleIcon } from "@/components/icons/sparkle";
import { SquaresFourIcon } from "@/components/icons/squares-four";
import { useRouter } from "@/components/panels/panel-context";
import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import { useOpenPart } from "../sheet-links";
import {
  abilityCategories,
  abilityFoldKey,
  type AbilityNode,
  abilityTree,
  type AbilitySummary,
  type CatalogAbility,
  type CostContext,
  type SheetAbilities,
  type SheetAbility,
} from "@/lib/sheets/abilities";
import { matchesNoteAbility, type NoteAbility } from "@/lib/sheets/note-abilities";
import type { SheetModule } from "@/lib/sheets/variables";
import { createAbility, takeCatalogAbility } from "@/server/actions/abilities";
import { abilitySorter, isArranging, type ModuleContext, PublicToggle } from "../sheet-module";
import { ResetOrder } from "../sortable";
import { filterChip, searchBox, sheetTile } from "../look";
import { FoldSection, Segmented } from "../fold-section";
import { NatureTag } from "../panel-parts";
import { type AbilityNature, guessNature, natureOf } from "@/lib/sheets/ability-nature";
import { QuickNotesCard, quickNotes } from "../quick-notes";
import { useSheetLayout } from "../use-sheet-layout";
import { DeletedAbilities } from "./deleted-abilities";
import { AbilityGroups } from "./ability-groups";
import type { AbilityUse } from "./use-ability";

// La pestaña Habilidades: tarjetas (o lista) agrupadas por categoría, con búsqueda. Tocar una abre su
// panel (/habilidad/<id>). Las que llegaron como notas «Habilidad: X» también se ven como tarjetas.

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
  const openPart = useOpenPart();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn btn-sm">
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
          openPart(`${sheetHref}/habilidad/${outcome.id}`);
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
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="btn btn-sm"
      >
        {t.fromCatalog}
      </button>
      {open && (
        <div className={`${sheetTile} flex w-full max-w-sm flex-col gap-1 p-2`}>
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

const matchingIds = <T extends AbilitySummary>(nodes: AbilityNode<T>[]): string[] =>
  nodes.flatMap((node) => [
    ...node.abilities.map((ability) => ability.id),
    ...matchingIds(node.children),
  ]);

type KindFilter = "all" | "active" | "passive" | "cost";

function passesKind(filter: KindFilter, nature: AbilityNature | null, hasCost: boolean): boolean {
  if (filter === "all") return true;
  if (filter === "cost") return hasCost;
  return nature === filter;
}

const cardItem = `${sheetTile} flex flex-col gap-2 px-3.5 py-3`;
const listItem =
  "border-wiki-line hover:bg-wiki-hover flex min-h-[38px] flex-col justify-center gap-1.5 border-b px-1.5 py-1 last:border-b-0 pointer-coarse:min-h-12";
const icoBox = (list: boolean) =>
  `bg-wiki-accent-tint text-wiki-accent grid shrink-0 place-items-center ${list ? "size-[22px] rounded-md" : "size-7 rounded-lg"}`;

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
          <SparkleIcon size={list ? 13 : 16} aria-hidden />
        </span>
        <span
          className={`text-[13.5px] font-bold ${list && shut ? "max-w-[55%] shrink-0 truncate" : "min-w-0 flex-1"}`}
        >
          {ability.name}
        </span>
        {list && shut && (
          <span className="text-wiki-muted min-w-0 flex-1 truncate text-xs">
            {ability.lines.join(" ")}
          </span>
        )}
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
        <div
          className={`text-wiki-soft flex flex-col gap-1 text-[13.5px] leading-normal ${list ? "pb-1.5 pl-8" : ""}`}
        >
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
  // La clave es otra que la vieja («abilities»): el defecto pasó de lista a tarjetas
  const list = layout.compact("abilities-list");
  const ofKind = abilities.filter((ability) =>
    passesKind(
      kind,
      natureOf(ability),
      isFull(ability) && (ability.costs.length > 0 || ability.usesMax !== null),
    ),
  );
  const categories = abilityCategories(data.categories, data.extraCategories);
  const groups = abilityTree(ofKind, categories, query);
  const shownIds = matchingIds(groups);
  const t = es.abilities.look;
  const notes = noteAbilities.filter(
    (ability) =>
      matchesNoteAbility(ability, query) &&
      passesKind(kind, noteNature(ability), /man[aá]|cuesta|usos/i.test(ability.lines.join(" "))),
  );
  // En lista arrancan cerradas y en tarjetas abiertas; lo guardado marca las que el jugador cambió
  const shut = (id: string) => layout.folded(`note-ability:${id}`) !== list;
  const keys = [
    ...shownIds.map((id) => abilityFoldKey(id, list)),
    ...notes.map((ability) => `note-ability:${ability.id}`),
  ];
  // Guardada quiere decir lo contrario del defecto: comprimida en tarjetas, abierta en lista
  const anyOpen = keys.some((key) => layout.folded(key) === list);
  const toggleAll = () => layout.setFolds(keys, anyOpen !== list);
  // Con la búsqueda o un filtro puesto se ve una parte: ahí no se ordena
  const onOrder = query === "" && kind === "all" ? abilitySorter(context) : null;
  const grid = list ? "flex flex-col" : "grid items-start gap-3 pane-lg:grid-cols-2";
  return (
    <section aria-label={es.abilities.title} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <label className={`${searchBox} w-full pane-sm:w-auto pane-sm:max-w-60 pane-sm:flex-1`}>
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
              className={filterChip}
            >
              {t.kinds[value]}
            </button>
          ))}
        </span>
      </div>
      <div className="-mt-2 flex flex-wrap items-center gap-1.5">
        {keys.length > 0 && (
          <button type="button" onClick={toggleAll} className="btn btn-sm">
            {anyOpen ? t.collapseAll : t.expandAll}
          </button>
        )}
        {context.canEdit && (
          <NewAbilityForm worldSlug={worldSlug} sheetId={sheetId} sheetHref={sheetHref} />
        )}
        {context.canEdit && catalog && (
          <CatalogPicker worldSlug={worldSlug} sheetId={sheetId} catalog={catalog} />
        )}
        {use && (
          <button
            type="button"
            disabled={use.busy || !data.lastUse}
            onClick={use.undo}
            className="btn btn-sm"
          >
            {es.abilities.undo}
          </button>
        )}
        {context.arrangement && isArranging(context) && (
          <ResetOrder
            area="abilities"
            arrangement={context.arrangement.data}
            change={context.arrangement.change}
          />
        )}
        <PublicToggle module={module} context={context} />
        <div className="ml-auto">
          <Segmented
            label={t.view}
            value={list ? "list" : "cards"}
            options={[
              { value: "cards", label: t.cards, icon: <SquaresFourIcon size={16} aria-hidden /> },
              { value: "list", label: t.list, icon: <RowsIcon size={16} aria-hidden /> },
            ]}
            onChange={(value) => {
              if ((value === "list") !== list) layout.toggleCompact("abilities-list");
            }}
          />
        </div>
      </div>
      {groups.length === 0 && notes.length === 0 && (
        <p className="text-wiki-muted text-sm">
          {abilities.length === 0 && noteAbilities.length === 0
            ? es.abilities.empty
            : es.abilities.noResults}
        </p>
      )}
      {query === "" && kind === "all" && (
        <QuickNotesCard
          sheetId={sheetId}
          foldKey="abilities:quick"
          notes={quickNotes(abilities, noteAbilities)}
          startShut
        />
      )}
      <AbilityGroups
        sheetId={sheetId}
        sheetHref={sheetHref}
        abilities={ofKind}
        categories={categories}
        query={query}
        list={list}
        costContext={costContext}
        use={use}
        onStar={onStar}
        images={images}
        order={context.arrangement?.data}
        onOrder={onOrder}
      />
      {notes.length > 0 && (
        <FoldSection
          small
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
