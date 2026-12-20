"use client";

import { PlusIcon } from "@/components/icons/plus";
import { TrashIcon } from "@/components/icons/trash";
import { XIcon } from "@/components/icons/x";
import { CaretDownIcon } from "@/components/icons/caret-down";
import { CaretUpIcon } from "@/components/icons/caret-up";
import { es } from "@/i18n/es";
import {
  addBlock,
  type CustomBlock,
  type CustomBlockType,
  type CustomTab,
  customBlockTypes,
  emptyBlock,
  moveBlock,
  removeBlock,
  removeTab,
  renameTab,
  updateBlock,
} from "@/lib/sheets/custom-tabs";
import { FoldCard } from "../fold-card";
import { useSheetLayout } from "../use-sheet-layout";

// Una pestaña propia: sus bloques, que el jugador agrega, ordena, pliega y quita. Es de él: no hay
// bloques fijos. Los bloques son de tres clases: texto libre, lista de tareas y contadores.

const box = "border-wiki-border bg-wiki-bg rounded-wiki border px-1.5 py-0.5 text-sm";
const iconButton =
  "text-wiki-muted hover:text-wiki-text hover:bg-wiki-hover rounded-wiki p-1 disabled:opacity-40";

type Edit = (change: (tabs: CustomTab[]) => CustomTab[]) => void;

function newId(): string {
  return crypto.randomUUID().slice(0, 8);
}

function BlockBody({
  block,
  canEdit,
  onChange,
}: {
  block: CustomBlock;
  canEdit: boolean;
  onChange: (block: CustomBlock) => void;
}) {
  const t = es.sheets.customTabs;
  if (block.type === "text") {
    return canEdit ? (
      <textarea
        aria-label={t.textOf(block.title)}
        value={block.text}
        rows={4}
        maxLength={5000}
        onChange={(event) => onChange({ ...block, text: event.target.value })}
        className={`${box} w-full`}
      />
    ) : (
      <p className="text-sm whitespace-pre-wrap">{block.text}</p>
    );
  }
  if (block.type === "checklist") {
    return (
      <div className="flex flex-col gap-1">
        {block.items.map((item) => (
          <div key={item.id} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              aria-label={item.text}
              disabled={!canEdit}
              checked={item.done}
              onChange={(event) =>
                onChange({
                  ...block,
                  items: block.items.map((one) =>
                    one.id === item.id ? { ...one, done: event.target.checked } : one,
                  ),
                })
              }
            />
            {canEdit ? (
              <input
                aria-label={t.rowText}
                value={item.text}
                maxLength={300}
                onChange={(event) =>
                  onChange({
                    ...block,
                    items: block.items.map((one) =>
                      one.id === item.id ? { ...one, text: event.target.value } : one,
                    ),
                  })
                }
                className={`${box} min-w-0 flex-1 ${item.done ? "line-through opacity-60" : ""}`}
              />
            ) : (
              <span className={item.done ? "line-through opacity-60" : ""}>{item.text}</span>
            )}
            {canEdit && (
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
            )}
          </div>
        ))}
        {canEdit && (
          <button
            type="button"
            onClick={() =>
              onChange({
                ...block,
                items: [...block.items, { id: newId(), text: "", done: false }],
              })
            }
            className="text-wiki-link flex items-center gap-1 self-start text-sm hover:underline"
          >
            <PlusIcon size={12} aria-hidden /> {t.addRow}
          </button>
        )}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1">
      {block.items.map((item) => {
        const set = (value: number) =>
          onChange({
            ...block,
            items: block.items.map((one) => (one.id === item.id ? { ...one, value } : one)),
          });
        return (
          <div key={item.id} className="flex items-center gap-2 text-sm">
            {canEdit ? (
              <input
                aria-label={t.counterName}
                value={item.label}
                maxLength={80}
                onChange={(event) =>
                  onChange({
                    ...block,
                    items: block.items.map((one) =>
                      one.id === item.id ? { ...one, label: event.target.value } : one,
                    ),
                  })
                }
                className={`${box} min-w-0 flex-1`}
              />
            ) : (
              <span className="min-w-0 flex-1">{item.label}</span>
            )}
            {canEdit ? (
              <>
                <button
                  type="button"
                  aria-label={t.less(item.label)}
                  onClick={() => set(item.value - 1)}
                  className={`${box} w-7`}
                >
                  −
                </button>
                <span className="w-10 text-center tabular-nums">{item.value}</span>
                <button
                  type="button"
                  aria-label={t.more(item.label)}
                  onClick={() => set(item.value + 1)}
                  className={`${box} w-7`}
                >
                  +
                </button>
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
              </>
            ) : (
              <span className="tabular-nums">{item.value}</span>
            )}
          </div>
        );
      })}
      {canEdit && (
        <button
          type="button"
          onClick={() =>
            onChange({
              ...block,
              items: [...block.items, { id: newId(), label: "", value: 0 }],
            })
          }
          className="text-wiki-link flex items-center gap-1 self-start text-sm hover:underline"
        >
          <PlusIcon size={12} aria-hidden /> {t.addCounter}
        </button>
      )}
    </div>
  );
}

export function CustomTabView({
  sheetId,
  tab,
  canEdit,
  edit,
  onRemoved,
}: {
  sheetId: string;
  tab: CustomTab;
  canEdit: boolean;
  edit: Edit;
  onRemoved: () => void;
}) {
  const t = es.sheets.customTabs;
  const layout = useSheetLayout(sheetId);
  return (
    <div className="flex flex-col gap-3">
      {canEdit && (
        <div className="flex flex-wrap items-center gap-2">
          <input
            aria-label={t.tabName}
            value={tab.name}
            maxLength={40}
            onChange={(event) => edit((tabs) => renameTab(tabs, tab.id, event.target.value))}
            className={`${box} min-w-0 flex-1 font-semibold`}
          />
          <select
            aria-label={t.addBlock}
            value=""
            onChange={(event) => {
              const type = event.target.value as CustomBlockType;
              if (type) edit((tabs) => addBlock(tabs, tab.id, emptyBlock(type, newId())));
            }}
            className={box}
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
            onClick={() => {
              edit((tabs) => removeTab(tabs, tab.id));
              onRemoved();
            }}
            className={`${iconButton} text-wiki-danger`}
          >
            <TrashIcon size={14} aria-hidden />
          </button>
        </div>
      )}
      {tab.blocks.length === 0 && <p className="text-wiki-muted text-sm">{t.emptyTab}</p>}
      {tab.blocks.map((block, index) => {
        const key = `block:${block.id}`;
        return (
          <FoldCard
            key={block.id}
            label={block.title || t.types[block.type]}
            title={
              canEdit ? (
                <span className="normal-case">{block.title || t.types[block.type]}</span>
              ) : (
                block.title || t.types[block.type]
              )
            }
            folded={layout.folded(key)}
            onToggle={() => layout.toggleFold(key)}
            actions={
              canEdit ? (
                <span className="flex items-center">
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
                    onClick={() => edit((tabs) => removeBlock(tabs, tab.id, block.id))}
                    className={iconButton}
                  >
                    <XIcon size={12} aria-hidden />
                  </button>
                </span>
              ) : null
            }
          >
            {canEdit && (
              <input
                aria-label={t.blockTitle}
                placeholder={t.blockTitle}
                value={block.title}
                maxLength={80}
                onChange={(event) =>
                  edit((tabs) => updateBlock(tabs, tab.id, { ...block, title: event.target.value }))
                }
                className={`${box} w-full`}
              />
            )}
            <BlockBody
              block={block}
              canEdit={canEdit}
              onChange={(next) => edit((tabs) => updateBlock(tabs, tab.id, next))}
            />
          </FoldCard>
        );
      })}
    </div>
  );
}
