"use client";

import { type ReactNode, useState } from "react";
import { CaretDownIcon } from "@/components/icons/caret-down";
import { CaretUpIcon } from "@/components/icons/caret-up";
import { PlusIcon } from "@/components/icons/plus";
import { TrashIcon } from "@/components/icons/trash";
import { XIcon } from "@/components/icons/x";
import { LinkedText } from "@/components/links/linked-text";
import { useRouter } from "@/components/panels/panel-context";
import { es } from "@/i18n/es";
import { SortHandle, SortItem, SortList } from "../sortable";
import {
  addBlock,
  type CustomBlock,
  type CustomBlockType,
  type CustomTab,
  customBlockTypes,
  emptyBlock,
  moveBlock,
  orderBlocks,
  pageIdsOf,
  removeBlock,
  removeTab,
  renameTab,
  updateBlock,
} from "@/lib/sheets/custom-tabs";
import { StagesBody } from "./stages-body";
import type { CustomTabsApi } from "./use-custom-tabs";

// Una pestaña propia: sus bloques, que el jugador agrega, ordena y quita. Sin «Editar pestaña» se lee
// limpia (las páginas se escriben directo y las tareas y contadores se usan); con él aparecen el
// nombre, los títulos, el orden y lo que se agrega o se saca.

const box = "border-wiki-border bg-wiki-bg rounded-wiki border px-1.5 py-0.5 text-sm";
const control = `${box} h-8 pointer-coarse:h-11`;
const iconButton =
  "text-wiki-muted hover:text-wiki-text hover:bg-wiki-hover rounded-wiki grid size-8 shrink-0 place-items-center disabled:opacity-40 pointer-coarse:size-11";
const addLink =
  "text-wiki-link flex items-center gap-1 self-start text-sm hover:underline pointer-coarse:min-h-11";

/** Lo que se puede elegir en los bloques que muestran algo de la ficha. */
export type BlockOptions = {
  categories: { path: string; label: string }[];
  itemTypes: string[];
  modules: { id: string; label: string }[];
};

function newId(): string {
  return crypto.randomUUID().slice(0, 8);
}

type BodyProps = {
  block: CustomBlock;
  canEdit: boolean;
  editing: boolean;
  onChange: (block: CustomBlock) => void;
};

function TextBody({ block, editing, onChange }: BodyProps) {
  if (block.type !== "text") return null;
  return editing ? (
    <textarea
      aria-label={es.sheets.customTabs.textOf(block.title)}
      value={block.text}
      rows={6}
      maxLength={5000}
      onChange={(event) => onChange({ ...block, text: event.target.value })}
      className={`${box} w-full text-[15px]`}
    />
  ) : (
    <p className="text-[15px] leading-relaxed break-words whitespace-pre-wrap">
      <LinkedText text={block.text} />
    </p>
  );
}

function ChecklistBody({ block, canEdit, editing, onChange }: BodyProps) {
  const t = es.sheets.customTabs;
  if (block.type !== "checklist") return null;
  const set = (id: string, patch: { text?: string; done?: boolean }) =>
    onChange({
      ...block,
      items: block.items.map((one) => (one.id === id ? { ...one, ...patch } : one)),
    });
  return (
    <div className="flex flex-col gap-1">
      {block.items.map((item) => (
        <div key={item.id} className="flex items-center gap-2 text-sm pointer-coarse:min-h-11">
          <input
            type="checkbox"
            aria-label={item.text}
            disabled={!canEdit}
            checked={item.done}
            onChange={(event) => set(item.id, { done: event.target.checked })}
            className="size-4"
          />
          {editing ? (
            <>
              <input
                aria-label={t.rowText}
                value={item.text}
                maxLength={300}
                onChange={(event) => set(item.id, { text: event.target.value })}
                className={`${control} min-w-0 flex-1`}
              />
              <button
                type="button"
                aria-label={t.removeRow(item.text)}
                onClick={() =>
                  onChange({ ...block, items: block.items.filter((one) => one.id !== item.id) })
                }
                className={iconButton}
              >
                <XIcon size={12} aria-hidden />
              </button>
            </>
          ) : (
            <span className={item.done ? "line-through opacity-60" : ""}>
              <LinkedText text={item.text} />
            </span>
          )}
        </div>
      ))}
      {editing && (
        <button
          type="button"
          onClick={() =>
            onChange({ ...block, items: [...block.items, { id: newId(), text: "", done: false }] })
          }
          className={addLink}
        >
          <PlusIcon size={12} aria-hidden /> {t.addRow}
        </button>
      )}
    </div>
  );
}

function CountersBody({ block, canEdit, editing, onChange }: BodyProps) {
  const t = es.sheets.customTabs;
  if (block.type !== "counters") return null;
  const set = (id: string, patch: { label?: string; value?: number }) =>
    onChange({
      ...block,
      items: block.items.map((one) => (one.id === id ? { ...one, ...patch } : one)),
    });
  const step = `${control} w-8 pointer-coarse:w-11`;
  return (
    <div className="flex max-w-md flex-col gap-1">
      {block.items.map((item) => (
        <div key={item.id} className="flex items-center gap-2 text-sm">
          {editing ? (
            <input
              aria-label={t.counterName}
              value={item.label}
              maxLength={80}
              onChange={(event) => set(item.id, { label: event.target.value })}
              className={`${control} min-w-0 flex-1`}
            />
          ) : (
            <span className="min-w-0 flex-1">{item.label}</span>
          )}
          {canEdit && (
            <button
              type="button"
              aria-label={t.less(item.label)}
              onClick={() => set(item.id, { value: item.value - 1 })}
              className={step}
            >
              −
            </button>
          )}
          <span className="w-10 text-center font-bold tabular-nums">{item.value}</span>
          {canEdit && (
            <button
              type="button"
              aria-label={t.more(item.label)}
              onClick={() => set(item.id, { value: item.value + 1 })}
              className={step}
            >
              +
            </button>
          )}
          {editing && (
            <button
              type="button"
              aria-label={t.removeRow(item.label)}
              onClick={() =>
                onChange({ ...block, items: block.items.filter((one) => one.id !== item.id) })
              }
              className={iconButton}
            >
              <XIcon size={12} aria-hidden />
            </button>
          )}
        </div>
      ))}
      {editing && (
        <button
          type="button"
          onClick={() =>
            onChange({ ...block, items: [...block.items, { id: newId(), label: "", value: 0 }] })
          }
          className={addLink}
        >
          <PlusIcon size={12} aria-hidden /> {t.addCounter}
        </button>
      )}
    </div>
  );
}

/** El desplegable de un bloque que muestra algo de la ficha: qué categoría, tipo o parte. */
function SourcePicker({
  block,
  options,
  onChange,
}: {
  block: CustomBlock;
  options: BlockOptions;
  onChange: (block: CustomBlock) => void;
}) {
  const t = es.sheets.customTabs;
  if (block.type === "abilities") {
    return (
      <select
        aria-label={t.category}
        value={block.category ?? ""}
        onChange={(event) => onChange({ ...block, category: event.target.value || null })}
        className={control}
      >
        <option value="">{t.allCategories}</option>
        {options.categories.map((one) => (
          <option key={one.path} value={one.path}>
            {one.label}
          </option>
        ))}
      </select>
    );
  }
  if (block.type === "objects") {
    return (
      <select
        aria-label={t.itemType}
        value={block.itemType ?? ""}
        onChange={(event) => onChange({ ...block, itemType: event.target.value || null })}
        className={control}
      >
        <option value="">{t.allTypes}</option>
        {options.itemTypes.map((one) => (
          <option key={one} value={one}>
            {one}
          </option>
        ))}
      </select>
    );
  }
  if (block.type === "module") {
    return (
      <select
        aria-label={t.module}
        value={block.moduleId ?? ""}
        onChange={(event) => onChange({ ...block, moduleId: event.target.value || null })}
        className={control}
      >
        <option value="">{t.pickModule}</option>
        {options.modules.map((one) => (
          <option key={one.id} value={one.id}>
            {one.label}
          </option>
        ))}
      </select>
    );
  }
  return null;
}

export function CustomTabView({
  tab,
  canEdit,
  custom,
  pages,
  renderBlock,
  options,
  onRemoved,
}: {
  tab: CustomTab;
  canEdit: boolean;
  custom: CustomTabsApi;
  /** El editor o la lectura de cada página, por id; lo que quien mira no puede leer no está. */
  pages: Record<string, ReactNode>;
  /** Habilidades, objetos y partes de la ficha, con los datos de la pantalla. */
  renderBlock: (block: CustomBlock) => ReactNode;
  options: BlockOptions;
  onRemoved: () => void;
}) {
  const t = es.sheets.customTabs;
  const router = useRouter();
  const [wantsEditing, setEditing] = useState(false);
  const editing = canEdit && wantsEditing;
  const edit = custom.change;

  /** Quita un bloque o la pestaña; si sus páginas tienen algo escrito, antes pregunta. */
  const remove = async (blocks: CustomBlock[], question: string, apply: () => void) => {
    const pageIds = pageIdsOf(blocks);
    if ((await custom.hasContent(pageIds)) && !window.confirm(question)) return;
    apply();
    await custom.trashPages(pageIds);
  };

  const body = (block: CustomBlock) => {
    const props: BodyProps = {
      block,
      canEdit,
      editing,
      onChange: (next) => edit((tabs) => updateBlock(tabs, tab.id, next)),
    };
    if (block.type === "text") return <TextBody {...props} />;
    if (block.type === "checklist") return <ChecklistBody {...props} />;
    if (block.type === "counters") return <CountersBody {...props} />;
    if (block.type === "stages") return <StagesBody {...props} block={block} />;
    if (block.type !== "page") return renderBlock(block);
    const page = block.pageId ? pages[block.pageId] : null;
    if (page) return <div data-tab-page={block.pageId}>{page}</div>;
    if (!canEdit) return null;
    return (
      <button
        type="button"
        disabled={custom.creating.includes(block.id)}
        onClick={() => void custom.createPage(tab.id, block.id)}
        className="border-wiki-border text-wiki-muted hover:bg-wiki-hover rounded-wiki min-h-24 w-full border border-dashed p-2 text-left text-sm disabled:opacity-60"
      >
        {t.writePage}
      </button>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      {canEdit && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {editing && (
            <>
              <input
                aria-label={t.tabName}
                value={tab.name}
                maxLength={40}
                onChange={(event) => edit((tabs) => renameTab(tabs, tab.id, event.target.value))}
                className={`${control} min-w-0 flex-1 font-semibold`}
              />
              <select
                aria-label={t.addBlock}
                value=""
                onChange={(event) => {
                  const type = event.target.value as CustomBlockType;
                  if (!type) return;
                  const block = emptyBlock(type, newId());
                  edit((tabs) => addBlock(tabs, tab.id, block));
                  if (type === "page") void custom.createPage(tab.id, block.id);
                }}
                className={control}
              >
                <option value="">{t.addBlock}</option>
                {customBlockTypes.map((type) => (
                  <option key={type} value={type}>
                    {t.types[type]}
                  </option>
                ))}
              </select>
              <button
                type="button"
                aria-label={t.removeTab(tab.name)}
                onClick={() =>
                  void remove(tab.blocks, t.removeTabConfirm(tab.name), () => {
                    edit((tabs) => removeTab(tabs, tab.id));
                    onRemoved();
                  })
                }
                className={`${iconButton} text-wiki-danger`}
              >
                <TrashIcon size={14} aria-hidden />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => {
              setEditing(!editing);
              // Al terminar se vuelve a pedir la ficha: así los [[enlaces]] nuevos ya llevan a su página
              if (editing) void custom.flush().then(() => router.refresh());
            }}
            className="btn btn-sm pointer-coarse:min-h-11"
          >
            {editing ? t.done : t.edit}
          </button>
        </div>
      )}
      {tab.blocks.length === 0 && <p className="text-wiki-muted text-sm">{t.emptyTab}</p>}
      <SortList
        kind="block"
        ids={tab.blocks.map((block) => block.id)}
        onOrder={editing ? (ids) => edit((tabs) => orderBlocks(tabs, tab.id, ids)) : null}
        className="flex flex-col gap-4 empty:hidden"
      >
        {tab.blocks.map((block, index) => (
          <SortItem
            as="section"
            key={block.id}
            id={block.id}
            aria-label={block.title || t.types[block.type]}
            className={`flex flex-col gap-2 ${editing ? "border-wiki-line border-t pt-3" : ""}`}
          >
            {editing ? (
              <div className="flex flex-wrap items-center gap-2">
                <SortHandle kind="block" id={block.id} label={block.title || t.types[block.type]} />
                <span className="text-wiki-muted text-xs font-bold uppercase">
                  {t.types[block.type]}
                </span>
                <input
                  aria-label={t.blockTitle}
                  placeholder={t.blockTitle}
                  value={block.title}
                  maxLength={80}
                  onChange={(event) =>
                    edit((tabs) =>
                      updateBlock(tabs, tab.id, { ...block, title: event.target.value }),
                    )
                  }
                  className={`${control} min-w-0 flex-1`}
                />
                <SourcePicker
                  block={block}
                  options={options}
                  onChange={(next) => edit((tabs) => updateBlock(tabs, tab.id, next))}
                />
                <button
                  type="button"
                  aria-label={t.moveUp(block.title)}
                  disabled={index === 0}
                  onClick={() => edit((tabs) => moveBlock(tabs, tab.id, block.id, -1))}
                  className={iconButton}
                >
                  <CaretUpIcon size={12} aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label={t.moveDown(block.title)}
                  disabled={index === tab.blocks.length - 1}
                  onClick={() => edit((tabs) => moveBlock(tabs, tab.id, block.id, 1))}
                  className={iconButton}
                >
                  <CaretDownIcon size={12} aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label={t.removeBlock(block.title)}
                  onClick={() =>
                    void remove([block], t.removeBlockConfirm, () =>
                      edit((tabs) => removeBlock(tabs, tab.id, block.id)),
                    )
                  }
                  className={iconButton}
                >
                  <XIcon size={12} aria-hidden />
                </button>
              </div>
            ) : (
              block.title && (
                <h3 className="font-display text-wiki-title text-lg font-bold">{block.title}</h3>
              )
            )}
            {body(block)}
          </SortItem>
        ))}
      </SortList>
    </div>
  );
}
