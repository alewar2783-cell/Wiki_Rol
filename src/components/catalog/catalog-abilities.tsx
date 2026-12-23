"use client";

import { TrashIcon } from "@/components/icons/trash";
import Link from "next/link";
import { useRouter } from "@/components/panels/panel-context";
import { type ReactNode, useCallback, useState, useTransition } from "react";
import { AbilityEffects } from "@/components/character-sheet/abilities/ability-effects";
import { AbilityForm } from "@/components/character-sheet/abilities/ability-form";
import type { AbilityChange } from "@/components/character-sheet/abilities/ability-panel";
import { CombatForm } from "@/components/character-sheet/abilities/combat-form";
import { AbilityRules } from "@/components/character-sheet/abilities/ability-rules";
import { useItemSaver } from "@/components/character-sheet/inventory/item-changes";
import { ItemPage } from "@/components/character-sheet/inventory/item-page";
import { ItemPanel } from "@/components/character-sheet/inventory/item-panel";
import { es } from "@/i18n/es";
import {
  type CatalogAbility,
  groupAbilities,
  resourceFieldsFromTargets,
} from "@/lib/sheets/abilities";
import type { EffectTarget } from "@/lib/sheets/effects";
import type { EffectRecipe } from "@/lib/sheets/effects-recipe";
import {
  createCatalogAbility,
  deleteCatalogAbility,
  ensureCatalogAbilityPage,
  setAbilityCombat,
  setCatalogAbilityPublic,
  takeCatalogAbility,
  updateCatalogAbility,
  type CatalogAbilityPatch,
} from "@/server/actions/abilities";
import { addExampleAbilities } from "@/server/actions/combat";
import type { SheetChoice } from "./catalog-list";

// La pestaña «Habilidades» del catálogo del mundo. El GM la administra y decide qué ven los jugadores;
// cada copia que sale de acá es independiente de la original.

const input = "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-1.5 py-0.5 text-sm";

/** Tomar una habilidad: el jugador la recibe en su ficha; el GM elige a qué ficha va. */
function TakeAbility({
  worldSlug,
  ability,
  target,
  sheets,
}: {
  worldSlug: string;
  ability: Pick<CatalogAbility, "id" | "name">;
  /** La ficha que recibe, o «choose» para elegirla. */
  target: string;
  sheets: SheetChoice[];
}) {
  const t = es.abilities.catalog;
  const router = useRouter();
  const choosing = target === "choose";
  const [sheetId, setSheetId] = useState(sheets[0]?.sheetId ?? "");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, startTransition] = useTransition();
  if (choosing && sheets.length === 0) return null;
  return (
    <span className="flex flex-wrap items-center justify-end gap-1">
      {choosing && (
        <select
          aria-label={t.giveTo(ability.name)}
          value={sheetId}
          onChange={(event) => setSheetId(event.target.value)}
          className={`${input} max-w-40`}
        >
          {sheets.map((sheet) => (
            <option key={sheet.sheetId} value={sheet.sheetId}>
              {sheet.label}
            </option>
          ))}
        </select>
      )}
      <button
        type="button"
        aria-label={t.takeAbility(ability.name)}
        disabled={busy}
        onClick={() => {
          setError(null);
          setDone(false);
          startTransition(async () => {
            const outcome = await takeCatalogAbility({
              worldSlug,
              sheetId: choosing ? sheetId : target,
              abilityId: ability.id,
            });
            if (!outcome.ok) {
              setError(outcome.error);
              return;
            }
            setDone(true);
            router.refresh();
          });
        }}
        className="text-wiki-link text-sm hover:underline disabled:opacity-50"
      >
        {t.take}
      </button>
      {done && (
        <span role="status" className="text-wiki-muted text-xs">
          {t.done}
        </span>
      )}
      {error && (
        <span role="alert" className="text-wiki-danger text-xs">
          {error}
        </span>
      )}
    </span>
  );
}

function NewCatalogAbility({ worldSlug, listHref }: { worldSlug: string; listHref: string }) {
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
        className="text-wiki-link text-sm hover:underline"
      >
        {es.abilities.newAbility}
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
          const outcome = await createCatalogAbility({ worldSlug, name });
          if (!outcome.ok) {
            setError(outcome.error);
            return;
          }
          setName("");
          setOpen(false);
          // La nueva se abre para completarla
          router.push(`${listHref}&habilidad=${outcome.id}`, { scroll: false });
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

/** El botón del GM (mundo Rolleandou) que crea las habilidades de ejemplo del simulador. */
export function ExampleAbilities({ worldSlug }: { worldSlug: string }) {
  const t = es.abilities.catalog;
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={busy}
        onClick={() =>
          startTransition(async () => {
            setMessage(null);
            const result = await addExampleAbilities({ worldSlug });
            setMessage(
              result.ok
                ? { text: t.examplesAdded(result.added), error: false }
                : { text: result.error, error: true },
            );
            if (result.ok) router.refresh();
          })
        }
        className="border-wiki-border rounded-wiki border px-3 py-1 text-sm hover:underline disabled:opacity-50"
      >
        {busy ? t.examplesAdding : t.examples}
      </button>
      {message && (
        <p
          role={message.error ? "alert" : "status"}
          className={`text-xs ${message.error ? "text-wiki-danger" : "text-wiki-muted"}`}
        >
          {message.text}
        </p>
      )}
    </div>
  );
}

export function CatalogAbilities({
  worldSlug,
  abilities,
  categories,
  effectTargets,
  recipe,
  isGm,
  takeTarget,
  sheets,
  openId,
  page,
  initialQuery = "",
  initialCategory = "",
  combatEnabled = false,
}: {
  worldSlug: string;
  abilities: CatalogAbility[];
  /** Las categorías del molde predeterminado. */
  categories: string[];
  /** Los números que un efecto puede cambiar (los del molde predeterminado). */
  effectTargets: EffectTarget[];
  recipe: EffectRecipe;
  isGm: boolean;
  /** La ficha para la que se toma, «choose» para elegirla, o null si no se puede. */
  takeTarget: string | null;
  sheets: SheetChoice[];
  /** La habilidad abierta en el panel (?habilidad=<id>). */
  openId: string | null;
  /** Los bloques de la página de la habilidad abierta. */
  page: ReactNode;
  initialQuery?: string;
  initialCategory?: string;
  /** El mundo usa el sistema de combate Rolleandou: se ofrece la sección «En combate». */
  combatEnabled?: boolean;
}) {
  const t = es.abilities.catalog;
  const router = useRouter();
  const listHref = `/w/${worldSlug}/catalogo?tab=habilidades`;
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState(initialCategory);
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const save = useCallback(
    (id: string, patch: AbilityChange) =>
      updateCatalogAbility({ worldSlug, id, patch: patch as CatalogAbilityPatch }),
    [worldSlug],
  );
  const {
    items: shown,
    change,
    errors,
  } = useItemSaver<CatalogAbility, AbilityChange>(abilities, save);
  const open = openId ? (shown.find((ability) => ability.id === openId) ?? null) : null;
  const options = [
    ...new Set([...categories, ...shown.flatMap((a) => (a.category ? [a.category] : []))]),
  ];
  const filtered = category ? shown.filter((ability) => ability.category === category) : shown;
  const groups = groupAbilities(filtered, categories, query);
  const costContext = { fields: resourceFieldsFromTargets(effectTargets), items: [] };

  const run = (
    task: () => Promise<{ ok: true } | { ok: false; error: string }>,
    then?: () => void,
  ) => {
    setError(null);
    startTransition(async () => {
      const outcome = await task();
      if (!outcome.ok) {
        setError(outcome.error);
        return;
      }
      then?.();
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-wiki-muted text-sm">{t.hint}</p>
      {error && (
        <p role="alert" className="text-wiki-danger text-sm">
          {error}
        </p>
      )}
      {/* Con una habilidad abierta, la lista queda escondida: al volver conserva lo buscado */}
      <div hidden={open !== null} className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              aria-label={es.abilities.search}
              placeholder={es.abilities.search}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className={input}
            />
            <select
              aria-label={t.category}
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className={input}
            >
              <option value="">{t.allCategories}</option>
              {options.map((one) => (
                <option key={one} value={one}>
                  {one}
                </option>
              ))}
            </select>
          </span>
          {isGm && <NewCatalogAbility worldSlug={worldSlug} listHref={listHref} />}
        </div>
        {isGm && combatEnabled && <ExampleAbilities worldSlug={worldSlug} />}
        {groups.length === 0 && (
          <p className="text-wiki-muted text-sm">
            {shown.length === 0 ? t.empty : es.abilities.noResults}
          </p>
        )}
        {groups.map((group) => (
          <section key={group.category ?? "-"} className="flex flex-col gap-0.5">
            <h2 className="text-wiki-muted text-xs font-semibold tracking-wide uppercase">
              {group.category ?? es.abilities.noCategory}
            </h2>
            <ul className="flex flex-col">
              {group.abilities.map((ability) => (
                <li key={ability.id} className="flex items-center gap-2">
                  <Link
                    href={`${listHref}&habilidad=${ability.id}`}
                    scroll={false}
                    className="hover:bg-wiki-hover rounded-wiki flex min-w-0 flex-1 items-center justify-between gap-2 px-1 py-1 text-sm"
                  >
                    <span className="min-w-0 truncate font-medium">{ability.name}</span>
                    {ability.level !== null && (
                      <span className="text-wiki-muted text-xs">
                        {es.abilities.level(ability.level)}
                      </span>
                    )}
                  </Link>
                  {isGm && (
                    <input
                      type="checkbox"
                      aria-label={t.visibleOf(ability.name)}
                      disabled={busy}
                      checked={ability.isPublic}
                      onChange={(event) => {
                        const isPublic = event.target.checked;
                        run(() => setCatalogAbilityPublic({ worldSlug, id: ability.id, isPublic }));
                      }}
                    />
                  )}
                  {takeTarget && (
                    <TakeAbility
                      worldSlug={worldSlug}
                      ability={ability}
                      target={takeTarget}
                      sheets={sheets}
                    />
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {open && (
        <ItemPanel
          key={open.id}
          title={open.name}
          closeHref={listHref}
          closable
          data={
            <>
              <AbilityForm
                worldSlug={worldSlug}
                sheetId=""
                ability={open}
                categories={options}
                canEdit={isGm}
                allowNewCategory={false}
                onChange={(patch) => change(open.id, patch)}
                error={errors[open.id]}
              />
              <AbilityRules
                ability={open}
                costContext={costContext}
                canEdit={isGm}
                catalog
                change={(patch) => change(open.id, patch)}
              />
              <AbilityEffects
                worldSlug={worldSlug}
                ability={open}
                targets={effectTargets}
                recipe={recipe}
                canEdit={isGm}
                isGm={isGm}
                catalog
                change={(patch) => change(open.id, patch)}
              />
              {combatEnabled && open.combat !== undefined && (
                <CombatForm
                  key={open.id}
                  value={open.combat}
                  canEdit={isGm}
                  onSave={async (combat) => {
                    const outcome = await setAbilityCombat({
                      worldSlug,
                      source: "catalog",
                      id: open.id,
                      combat,
                    });
                    if (outcome.ok) router.refresh();
                    return outcome;
                  }}
                />
              )}
            </>
          }
          page={
            <ItemPage
              pageId={open.pageId}
              ensure={isGm ? () => ensureCatalogAbilityPage({ worldSlug, id: open.id }) : null}
            >
              {page}
            </ItemPage>
          }
          actions={
            <>
              {takeTarget && (
                <TakeAbility
                  worldSlug={worldSlug}
                  ability={open}
                  target={takeTarget}
                  sheets={sheets}
                />
              )}
              {isGm && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (!window.confirm(t.deleteConfirm(open.name))) return;
                    run(
                      () => deleteCatalogAbility({ worldSlug, id: open.id }),
                      () => router.replace(listHref, { scroll: false }),
                    );
                  }}
                  className="text-wiki-danger flex items-center gap-1 text-sm hover:underline disabled:opacity-50"
                >
                  <TrashIcon size={14} aria-hidden /> {es.abilities.form.delete}
                </button>
              )}
            </>
          }
        />
      )}
    </div>
  );
}
