"use client";

import { PackageIcon } from "@/components/icons/package";
import { TrashIcon } from "@/components/icons/trash";
import Link from "next/link";
import { useRouter } from "@/components/panels/panel-context";
import { type ReactNode, useCallback, useState, useTransition } from "react";
import {
  type ItemChange,
  toItemPatch,
  useItemSaver,
} from "@/components/character-sheet/inventory/item-changes";
import { ItemForm } from "@/components/character-sheet/inventory/item-form";
import { ItemPage } from "@/components/character-sheet/inventory/item-page";
import { ItemPanel } from "@/components/character-sheet/inventory/item-panel";
import { EffectLinesEditor } from "@/components/character-sheet/effects/effect-lines-editor";
import { NewItemForm } from "@/components/character-sheet/inventory/items-table";
import { es } from "@/i18n/es";
import type { EffectTarget } from "@/lib/sheets/effects";
import type { EffectRecipe } from "@/lib/sheets/effects-recipe";
import type { ItemOptionLists, CatalogItem, panelState } from "@/lib/sheets/inventory";
import { setEffectLines } from "@/server/actions/effects";
import {
  createCatalogItem,
  deleteCatalogItem,
  ensureCatalogPage,
  setCatalogItemPublic,
  updateCatalogItem,
} from "@/server/actions/inventory";
import { CatalogList, type SheetChoice, TakeForm } from "./catalog-list";

// El catálogo del mundo. El GM lo administra y decide qué ven los jugadores; cada copia que sale de
// acá es independiente, así que cambiar o borrar algo no toca lo que ya está en las fichas.

export function CatalogScreen({
  worldSlug,
  items,
  options,
  effectTargets,
  recipe,
  isGm,
  takeTarget,
  sheets,
  panel,
  itemPage,
  tab = "objetos",
  abilitiesView = null,
  minisView = null,
}: {
  worldSlug: string;
  items: CatalogItem[];
  options: ItemOptionLists & { slots: { key: string; label: string }[] };
  /** Los números que un efecto puede cambiar (los del molde predeterminado). */
  effectTargets: EffectTarget[];
  /** La receta de efectos del mundo. */
  recipe: EffectRecipe;
  isGm: boolean;
  /** La ficha para la que se toma, "choose" para elegirla, o null si no se puede. */
  takeTarget: string | null;
  sheets: SheetChoice[];
  panel: ReturnType<typeof panelState<CatalogItem>>;
  itemPage: ReactNode;
  /** Qué pestaña se muestra: los objetos o las habilidades del catálogo. */
  tab?: "objetos" | "habilidades" | "minifichas";
  /** La pestaña de habilidades, ya armada. */
  abilitiesView?: ReactNode;
  /** La pestaña de mini-fichas, ya armada. */
  minisView?: ReactNode;
}) {
  const t = es.inventory.catalog;
  const router = useRouter();
  const closeHref = `/w/${worldSlug}/catalogo`;
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const save = useCallback(
    (itemId: string, change: ItemChange) =>
      updateCatalogItem({ worldSlug, itemId, patch: toItemPatch(change) }),
    [worldSlug],
  );
  const { items: shown, change, errors } = useItemSaver(items, save);
  const open =
    panel.kind === "open" ? (shown.find((item) => item.id === panel.item.id) ?? panel.item) : null;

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
    <div className="mx-auto flex max-w-5xl flex-col gap-4">
      <h1 className="font-display text-wiki-title flex items-center gap-3 text-3xl font-bold">
        <PackageIcon size={28} aria-hidden /> {es.nav.catalog}
      </h1>
      <nav aria-label={es.nav.catalog} className="border-wiki-border flex gap-4 border-b text-sm">
        {(["objetos", "habilidades", "minifichas"] as const).map((one) => (
          <Link
            key={one}
            href={one === "objetos" ? closeHref : `${closeHref}?tab=${one}`}
            aria-current={tab === one ? "page" : undefined}
            className={`-mb-px border-b-2 px-1 py-1 ${
              tab === one
                ? "border-wiki-accent text-wiki-accent font-semibold"
                : "text-wiki-muted hover:text-wiki-text border-transparent"
            }`}
          >
            {one === "objetos"
              ? es.abilities.catalog.tabItems
              : one === "habilidades"
                ? es.abilities.catalog.tabAbilities
                : es.minis.catalog.tab}
          </Link>
        ))}
      </nav>
      {tab === "habilidades" && abilitiesView}
      {tab === "minifichas" && minisView}
      {tab === "objetos" && panel.kind === "gone" && (
        <p role="status" className="text-wiki-warning text-sm">
          {t.gone}{" "}
          <Link href={closeHref} scroll={false} className="text-wiki-link hover:underline">
            {t.back}
          </Link>
        </p>
      )}
      {tab === "objetos" && error && (
        <p role="alert" className="text-wiki-danger text-sm">
          {error}
        </p>
      )}
      {/* Con un objeto abierto, la lista queda escondida: al volver conserva lo buscado */}
      <div hidden={tab !== "objetos" || Boolean(open)} className="flex flex-col gap-4">
        <CatalogList
          items={shown}
          options={options}
          linked
          toolbar={
            isGm ? <NewItemForm create={(name) => createCatalogItem({ worldSlug, name })} /> : null
          }
          visibleToggle={
            isGm
              ? (item) => (
                  <input
                    type="checkbox"
                    aria-label={t.visibleOf(item.name)}
                    disabled={busy}
                    checked={item.isPublic}
                    onChange={(event) => {
                      const isPublic = event.target.checked;
                      run(() => setCatalogItemPublic({ worldSlug, itemId: item.id, isPublic }));
                    }}
                  />
                )
              : null
          }
          action={
            takeTarget
              ? (item) => (
                  <TakeForm worldSlug={worldSlug} item={item} target={takeTarget} sheets={sheets} />
                )
              : null
          }
        />
      </div>
      {tab === "objetos" && open && (
        <ItemPanel
          key={open.id}
          title={open.name}
          closeHref={closeHref}
          closable
          data={
            <>
              <ItemForm
                item={open}
                options={options}
                slots={options.slots}
                canEdit={isGm}
                onChange={(patch) => change(open.id, patch)}
                errors={errors[open.id]}
              />
              {(isGm || open.effects.length > 0) && (
                <section aria-label={es.effects.editor.title} className="flex flex-col gap-1">
                  <h3 className="text-wiki-muted text-xs font-semibold tracking-wide uppercase">
                    {es.effects.editor.title}
                  </h3>
                  <EffectLinesEditor
                    lines={open.effects}
                    targets={effectTargets}
                    recipe={recipe}
                    canHide={isGm}
                    readOnly={!isGm}
                    onSave={async (lines) => {
                      const outcome = await setEffectLines({
                        worldSlug,
                        sourceKind: "catalog",
                        sourceId: open.id,
                        lines,
                      });
                      if (outcome.ok) router.refresh();
                      return outcome;
                    }}
                  />
                </section>
              )}
            </>
          }
          page={
            <ItemPage
              pageId={open.pageId}
              ensure={isGm ? () => ensureCatalogPage({ worldSlug, itemId: open.id }) : null}
            >
              {itemPage}
            </ItemPage>
          }
          actions={
            <>
              {takeTarget && (
                <TakeForm worldSlug={worldSlug} item={open} target={takeTarget} sheets={sheets} />
              )}
              {isGm && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (!window.confirm(t.deleteConfirm(open.name))) return;
                    run(
                      () => deleteCatalogItem({ worldSlug, itemId: open.id }),
                      () => router.replace(closeHref, { scroll: false }),
                    );
                  }}
                  className="text-wiki-danger flex items-center gap-1 text-sm hover:underline disabled:opacity-50"
                >
                  <TrashIcon size={14} aria-hidden /> {es.inventory.form.delete}
                </button>
              )}
            </>
          }
        />
      )}
    </div>
  );
}
