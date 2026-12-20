"use client";

import { TrashIcon } from "@/components/icons/trash";
import { XIcon } from "@/components/icons/x";
import Link from "next/link";
import { useRouter } from "@/components/panels/panel-context";
import { type ReactNode, useEffect, useState, useTransition } from "react";
import { es } from "@/i18n/es";
import type { EffectLine, EffectTarget } from "@/lib/sheets/effects";
import type { EffectRecipe } from "@/lib/sheets/effects-recipe";
import type { SheetInventory, SheetItem } from "@/lib/sheets/inventory";
import { setEffectLines } from "@/server/actions/effects";
import { deleteSheetItem, ensureItemPage, saveItemToCatalog } from "@/server/actions/inventory";
import { EffectLinesEditor } from "../effects/effect-lines-editor";
import { visibleLines } from "../effects/effect-lines-model";
import { GiveForm } from "./give-form";
import type { ItemChange } from "./item-changes";
import { ItemForm } from "./item-form";
import { ItemPage } from "./item-page";

// El panel de un objeto, sin salir de la ficha: la dirección suma ?objeto=<id>, para poder recargar
// o compartir el enlace. En PC ocupa un costado; en el celular, toda la pantalla.

/** El armazón; también lo usa el catálogo. */
export function ItemPanel({
  title,
  closeHref,
  data,
  page,
  actions,
}: {
  title: string;
  closeHref: string;
  data: ReactNode;
  page: ReactNode;
  actions: ReactNode;
}) {
  const router = useRouter();
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      // Dentro de un campo, Escape es deshacer lo que se está escribiendo
      if (
        event.target instanceof Element &&
        event.target.closest("input, textarea, select, [contenteditable=true]")
      ) {
        return;
      }
      router.push(closeHref, { scroll: false });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeHref, router]);

  return (
    <aside
      aria-label={title}
      className="border-wiki-border bg-wiki-canvas fixed inset-0 z-50 flex flex-col gap-3 overflow-y-auto p-3 shadow-2xl md:top-14 md:left-auto md:z-40 md:w-full md:max-w-xl md:border-l"
    >
      <header className="flex items-start justify-between gap-2">
        <h2 className="font-display text-wiki-title min-w-0 text-xl font-bold break-words">
          {title}
        </h2>
        <Link
          href={closeHref}
          scroll={false}
          aria-label={es.inventory.form.close}
          className="text-wiki-muted hover:text-wiki-text hover:bg-wiki-hover rounded-wiki p-1"
        >
          <XIcon size={18} aria-hidden />
        </Link>
      </header>
      {data}
      {page}
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </aside>
  );
}

/** Borrar lleva el objeto a Objetos borrados: se puede restaurar. */
function DeleteItem({
  worldSlug,
  item,
  closeHref,
}: {
  worldSlug: string;
  item: SheetItem;
  closeHref: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          if (!window.confirm(es.inventory.form.deleteConfirm(item.name))) return;
          setError(null);
          startTransition(async () => {
            const outcome = await deleteSheetItem({ worldSlug, itemId: item.id });
            if (!outcome.ok) {
              setError(outcome.error);
              return;
            }
            router.replace(closeHref, { scroll: false });
            router.refresh();
          });
        }}
        className="text-wiki-danger flex items-center gap-1 text-sm hover:underline disabled:opacity-50"
      >
        <TrashIcon size={14} aria-hidden /> {es.inventory.form.delete}
      </button>
      {error && (
        <p role="alert" className="text-wiki-danger text-xs">
          {error}
        </p>
      )}
    </>
  );
}

/** Una copia independiente en el catálogo del mundo, para usarla en otras fichas. */
function SaveToCatalog({ worldSlug, itemId }: { worldSlug: string; itemId: string }) {
  const t = es.inventory.catalog;
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, startTransition] = useTransition();
  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setMessage(null);
          startTransition(async () => {
            const outcome = await saveItemToCatalog({ worldSlug, itemId });
            setMessage(
              outcome.ok ? { ok: true, text: t.saved } : { ok: false, text: outcome.error },
            );
          });
        }}
        className="text-wiki-link text-sm hover:underline disabled:opacity-50"
      >
        {t.saveTo}
      </button>
      {message && (
        <p
          role={message.ok ? "status" : "alert"}
          className={`text-xs ${message.ok ? "text-wiki-muted" : "text-wiki-danger"}`}
        >
          {message.text}
        </p>
      )}
    </>
  );
}

/** Un objeto de una ficha: sus datos y debajo su página. Un compañero ve solo los datos. */
export function SheetItemPanel({
  worldSlug,
  item,
  closeHref,
  canEdit,
  isGm,
  showPage,
  options,
  slots,
  mates,
  change,
  error,
  page,
  effects,
}: {
  worldSlug: string;
  item: SheetItem;
  closeHref: string;
  canEdit: boolean;
  isGm: boolean;
  showPage: boolean;
  options: { types: string[]; rarities: string[] };
  slots: { key: string; label: string }[];
  mates: SheetInventory["mates"];
  change: (id: string, patch: ItemChange) => void;
  error: string | undefined;
  /** Los bloques de la página, si ya tiene una. */
  page: ReactNode;
  /** Sus efectos: sus renglones, los números que pueden cambiar y la receta. Nulo si quien mira no los ve. */
  effects: { lines: EffectLine[]; targets: EffectTarget[]; recipe: EffectRecipe } | null;
}) {
  const router = useRouter();
  return (
    <ItemPanel
      title={item.name}
      closeHref={closeHref}
      data={
        <>
          <label className="flex items-center gap-1 text-sm">
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={item.equipped}
              onChange={(event) => change(item.id, { equipped: event.target.checked })}
            />
            {es.inventory.columns.equipped}
          </label>
          <ItemForm
            item={item}
            options={options}
            slots={slots}
            canEdit={canEdit}
            onChange={(patch) => change(item.id, patch)}
            errors={error}
          />
          {effects && (canEdit || visibleLines(effects.lines).length > 0) && (
            <details
              aria-label={es.effects.editor.title}
              open={visibleLines(effects.lines).length > 0}
              className="flex flex-col gap-1"
            >
              <summary className="text-wiki-muted cursor-pointer text-xs font-semibold tracking-wide uppercase">
                {es.inventory.bonusTitle}
              </summary>
              <EffectLinesEditor
                lines={effects.lines}
                targets={effects.targets}
                recipe={effects.recipe}
                canHide={isGm}
                readOnly={!canEdit}
                onSave={async (lines) => {
                  const outcome = await setEffectLines({
                    worldSlug,
                    sourceKind: "item",
                    sourceId: item.id,
                    lines,
                  });
                  if (outcome.ok) router.refresh();
                  return outcome;
                }}
              />
            </details>
          )}
        </>
      }
      page={
        showPage ? (
          <ItemPage
            pageId={item.pageId}
            ensure={canEdit ? () => ensureItemPage({ worldSlug, itemId: item.id }) : null}
          >
            {page}
          </ItemPage>
        ) : null
      }
      actions={
        canEdit ? (
          <>
            <GiveForm worldSlug={worldSlug} item={item} mates={mates} closeHref={closeHref} />
            {isGm && <SaveToCatalog worldSlug={worldSlug} itemId={item.id} />}
            <DeleteItem worldSlug={worldSlug} item={item} closeHref={closeHref} />
          </>
        ) : null
      }
    />
  );
}
