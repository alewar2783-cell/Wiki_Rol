"use client";

import { BackpackIcon } from "@/components/icons/backpack";
import { MinusIcon } from "@/components/icons/minus";
import { PlusIcon } from "@/components/icons/plus";
import { EditToggle, PanelSection, panelTag } from "../panel-parts";
import { LinkedText } from "@/components/links/linked-text";
import { TrashIcon } from "@/components/icons/trash";
import { XIcon } from "@/components/icons/x";
import Link from "next/link";
import { useRouter } from "@/components/panels/panel-context";
import { type ReactNode, useEffect, useRef, useState, useTransition } from "react";
import { es } from "@/i18n/es";
import type { EffectLine, EffectTarget } from "@/lib/sheets/effects";
import type { EffectRecipe } from "@/lib/sheets/effects-recipe";
import {
  type ItemOptionLists,
  type SheetInventory,
  type SheetItem,
  typeLabels,
} from "@/lib/sheets/inventory";
import { setEffectLines } from "@/server/actions/effects";
import { deleteSheetItem, ensureItemPage, saveItemToCatalog } from "@/server/actions/inventory";
import { EffectLinesEditor } from "../effects/effect-lines-editor";
import { visibleLines } from "../effects/effect-lines-model";
import { GiveForm } from "./give-form";
import type { ItemChange } from "./item-changes";
import { ItemForm } from "./item-form";
import { SlotSelect } from "./slot-select";
import { ItemPage } from "./item-page";

// Un objeto abierto. El de una ficha va en su propio panel, al lado (/fichas/<id>/objeto/<id>); en el catálogo ocupa el
// lugar de la lista.

const stepButton =
  "text-wiki-muted hover:text-wiki-text hover:bg-wiki-hover rounded-wiki grid size-7 place-items-center disabled:opacity-40 pointer-coarse:size-11";

/** El armazón; también lo usan las habilidades y el catálogo. */
export function ItemPanel({
  title,
  closeHref,
  data,
  page,
  actions,
  icon,
  tags,
  closable = false,
}: {
  title: string;
  closeHref: string;
  /** Fuera de la ficha no hay pestaña con su X: la lleva acá. */
  closable?: boolean;
  /** El ícono y los datos cortos bajo el nombre. */
  icon?: ReactNode;
  tags?: ReactNode;
  data: ReactNode;
  page: ReactNode;
  actions: ReactNode;
}) {
  const router = useRouter();
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      // Si está detrás de otra pestaña, Escape no es para esto
      if (box.current?.closest("[hidden]")) return;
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
    <article ref={box} aria-label={title} className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <header className="flex items-start gap-3">
        {icon && (
          <span
            aria-hidden
            className="bg-wiki-accent-tint text-wiki-accent grid size-10 shrink-0 place-items-center rounded-lg"
          >
            {icon}
          </span>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h2 className="font-display text-wiki-title text-2xl leading-tight font-bold break-words">
            {title}
          </h2>
          {tags && <div className="flex flex-wrap gap-1 empty:hidden">{tags}</div>}
        </div>
        {closable && (
          <Link
            href={closeHref}
            scroll={false}
            aria-label={es.sheets.tabs.closeNamed(title)}
            className="text-wiki-muted hover:text-wiki-text hover:bg-wiki-hover rounded-wiki grid size-8 shrink-0 place-items-center pointer-coarse:size-11"
          >
            <XIcon size={18} aria-hidden />
          </Link>
        )}
      </header>
      {data}
      {page}
      {actions && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pointer-coarse:[&_button]:min-h-11">
          {actions}
        </div>
      )}
    </article>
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
  options: ItemOptionLists;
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
  const t = es.inventory;
  // Un objeto recién creado no tiene nada para leer: se abre para completarlo
  const [editing, setEditing] = useState(
    canEdit &&
      !item.description &&
      item.types.length === 0 &&
      !item.rarity &&
      !item.slotKey &&
      item.uses === null,
  );
  const slot = slots.find((one) => one.key === item.slotKey);
  const lines = effects ? visibleLines(effects.lines) : [];
  const editor = (readOnly: boolean) =>
    effects && (
      <EffectLinesEditor
        lines={effects.lines}
        targets={effects.targets}
        recipe={effects.recipe}
        canHide={isGm}
        readOnly={readOnly}
        onSave={async (next) => {
          const outcome = await setEffectLines({
            worldSlug,
            sourceKind: "item",
            sourceId: item.id,
            lines: next,
          });
          if (outcome.ok) router.refresh();
          return outcome;
        }}
      />
    );
  return (
    <ItemPanel
      title={item.name}
      closeHref={closeHref}
      icon={<BackpackIcon size={20} />}
      tags={
        <>
          {item.rarity && <span className={panelTag}>{item.rarity}</span>}
          {typeLabels(item, options.graded).map((type) => (
            <span key={type} className={panelTag}>
              {type}
            </span>
          ))}
        </>
      }
      data={
        <>
          {!editing && lines.length > 0 && (
            <section
              aria-label={es.effects.editor.title}
              className="bg-wiki-accent-tint rounded-[10px] px-3 py-2"
            >
              {editor(true)}
            </section>
          )}
          <div className="divide-wiki-line border-wiki-line flex flex-col divide-y border-y text-sm">
            <label className="flex min-h-10 items-center gap-2 pointer-coarse:min-h-11">
              <span className="text-wiki-muted mr-auto">{t.columns.equipped}</span>
              <input
                type="checkbox"
                aria-label={t.columns.equipped}
                disabled={!canEdit}
                checked={item.equipped}
                onChange={(event) => change(item.id, { equipped: event.target.checked })}
                className="size-4"
              />
            </label>
            {!editing && (slots.length > 0 || slot) && (
              <div className="flex min-h-10 items-center gap-2 pointer-coarse:min-h-11">
                <span className="text-wiki-muted mr-auto">{t.goesIn}</span>
                {canEdit ? (
                  <SlotSelect
                    item={item}
                    slots={slots}
                    onChange={(slotKey) => change(item.id, { slotKey })}
                  />
                ) : (
                  <span>{slot?.label ?? t.noSlot}</span>
                )}
              </div>
            )}
            {!editing && (
              <div className="flex min-h-10 items-center gap-1 pointer-coarse:min-h-11">
                <span className="text-wiki-muted mr-auto">{t.form.quantity}</span>
                {canEdit && (
                  <button
                    type="button"
                    aria-label={t.panel.less}
                    disabled={item.quantity <= 0}
                    onClick={() => change(item.id, { quantity: item.quantity - 1 })}
                    className={stepButton}
                  >
                    <MinusIcon size={14} aria-hidden />
                  </button>
                )}
                <span className="min-w-8 text-center font-bold tabular-nums">{item.quantity}</span>
                {canEdit && (
                  <button
                    type="button"
                    aria-label={t.panel.more}
                    onClick={() => change(item.id, { quantity: item.quantity + 1 })}
                    className={stepButton}
                  >
                    <PlusIcon size={14} aria-hidden />
                  </button>
                )}
              </div>
            )}
            {!editing && item.uses !== null && (
              <div className="flex min-h-10 items-center gap-2 pointer-coarse:min-h-11">
                <span className="text-wiki-muted mr-auto">{t.form.uses}</span>
                <span className="font-bold tabular-nums">{item.uses}</span>
                {canEdit && (
                  <button
                    type="button"
                    disabled={item.uses < 1}
                    onClick={() => change(item.id, { uses: (item.uses ?? 1) - 1 })}
                    className="btn btn-sm"
                  >
                    {t.panel.useOne}
                  </button>
                )}
              </div>
            )}
          </div>
          {!editing && item.description && (
            <p className="text-[15px] leading-relaxed break-words whitespace-pre-wrap">
              <LinkedText text={item.description} rolls={canEdit} />
            </p>
          )}
          {!editing && error && (
            <p role="alert" className="text-wiki-danger text-xs">
              {error}
            </p>
          )}
          {editing && (
            <>
              <ItemForm
                item={item}
                options={options}
                slots={slots}
                canEdit={canEdit}
                onChange={(patch) => change(item.id, patch)}
                errors={error}
              />
              {effects && (
                <PanelSection title={t.bonusTitle} open={lines.length > 0}>
                  <section aria-label={es.effects.editor.title}>{editor(false)}</section>
                </PanelSection>
              )}
            </>
          )}
        </>
      }
      page={
        showPage && (item.pageId || editing) ? (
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
            <EditToggle editing={editing} onToggle={() => setEditing(!editing)} />
            <GiveForm worldSlug={worldSlug} item={item} mates={mates} closeHref={closeHref} />
            {isGm && <SaveToCatalog worldSlug={worldSlug} itemId={item.id} />}
            <DeleteItem worldSlug={worldSlug} item={item} closeHref={closeHref} />
          </>
        ) : null
      }
    />
  );
}
