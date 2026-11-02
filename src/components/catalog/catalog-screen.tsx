"use client";

import { Package, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useCallback, useState, useTransition } from "react";
import {
  type ItemChange,
  toItemPatch,
  useItemSaver,
} from "@/components/character-sheet/inventory/item-changes";
import { ItemForm } from "@/components/character-sheet/inventory/item-form";
import { ItemPage } from "@/components/character-sheet/inventory/item-page";
import { ItemPanel } from "@/components/character-sheet/inventory/item-panel";
import { NewItemForm } from "@/components/character-sheet/inventory/items-table";
import { es } from "@/i18n/es";
import type { CatalogItem, panelState } from "@/lib/sheets/inventory";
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
  isGm,
  takeTarget,
  sheets,
  panel,
  itemPage,
}: {
  worldSlug: string;
  items: CatalogItem[];
  options: { types: string[]; rarities: string[]; slots: { key: string; label: string }[] };
  isGm: boolean;
  /** La ficha para la que se toma, "choose" para elegirla, o null si no se puede. */
  takeTarget: string | null;
  sheets: SheetChoice[];
  panel: ReturnType<typeof panelState<CatalogItem>>;
  itemPage: ReactNode;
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

  const run = (task: () => Promise<{ ok: true } | { ok: false; error: string }>, then?: () => void) => {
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
      <h1 className="font-display text-wiki-accent flex items-center gap-3 text-3xl font-bold">
        <Package size={28} aria-hidden /> {es.nav.catalog}
      </h1>
      {panel.kind === "gone" && (
        <p role="status" className="text-wiki-warning text-sm">
          {t.gone}{" "}
          <Link href={closeHref} scroll={false} className="text-wiki-link hover:underline">
            {t.back}
          </Link>
        </p>
      )}
      {error && (
        <p role="alert" className="text-wiki-danger text-sm">
          {error}
        </p>
      )}
      <CatalogList
        items={shown}
        options={options}
        linked
        toolbar={
          isGm ? (
            <NewItemForm create={(name) => createCatalogItem({ worldSlug, name })} />
          ) : null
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
      {open && (
        <ItemPanel
          key={open.id}
          title={open.name}
          closeHref={closeHref}
          data={
            <ItemForm
              item={open}
              options={options}
              slots={options.slots}
              canEdit={isGm}
              onChange={(patch) => change(open.id, patch)}
              errors={errors[open.id]}
            />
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
                  <Trash2 size={14} aria-hidden /> {es.inventory.form.delete}
                </button>
              )}
            </>
          }
        />
      )}
    </div>
  );
}
